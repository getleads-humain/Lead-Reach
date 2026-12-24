/**
 * IFM K2-Horizon Provider — LeadReach AI
 *
 * OpenAI-compatible chat-completions client for the IFM inference platform
 * (https://api.ifm.ai/v1) hosting K2-Horizon-375B-A23B, a 375B-parameter
 * sparse-MoE reasoning model (A23B = ~23B active parameters per token).
 *
 * ROLE ON THE PLATFORM (added 2026-12-24):
 *   PRIMARY text provider for callLLM(). The Z.AI flash tier enforces
 *   concurrency = 1 and roughly one request per minute per key, which
 *   repeatedly stalled the MNEMOSYNE knowledge steward ("LLM enrichment
 *   unavailable") and every other LLM-dependent pipeline. This IFM key is
 *   dedicated to the platform and answers in <100 ms without a per-key
 *   concurrency gate, so it is tried FIRST; the GLM flash models remain
 *   automatic fallbacks, and glm-4.6v-flash stays the vision model.
 *
 * CONFIGURATION (environment):
 *   IFM_API_KEY    required — bearer key of the form "IFM-v1_..."
 *   IFM_BASE_URL   optional — default https://api.ifm.ai/v1
 *   IFM_MODEL      optional — default IFM/K2-Horizon-375B-A23B
 *
 * MODEL NOTES:
 *   - Reasoning model: chain-of-thought is returned in `message.reasoning`
 *     (streaming: `delta.reasoning`) while the clean answer is in
 *     `message.content`. Reasoning tokens count toward completion_tokens,
 *     so max_tokens must budget for reasoning + answer (callers should pass
 *     at least ~2048; this module enforces a floor).
 *   - Recommended sampling per IFM docs: temperature 1.0, top_p 0.95.
 *     Verified working for structured JSON extraction at temperature 0.2
 *     as well, so the caller's temperature is passed through unchanged.
 *
 * AUTH: plain Bearer token (no JWT dance, unlike Z.AI). The key is read
 * from the environment at call time — never hardcode it.
 */

import { fetchIPv4, markHostRateLimited, isInRateLimitCooldown, getRateLimitCooldownRemaining, exponentialBackoff } from './network-helpers';

// ============================================================
// Concurrency gate
// ============================================================

/**
 * IFM's per-key limiter behaves as "~2 requests admitted per rolling
 * second" (verified empirically: 3 truly-parallel requests 429 the third;
 * requests spaced 600ms apart all succeed). Two admission controls:
 *
 *   1. Concurrency semaphore (max 2 in-flight) with slot hand-off —
 *      releaseIFMSlot() transfers the slot directly to the next queued
 *      waiter (no count change); the count only drops when nobody waits.
 *      This keeps the bound exact under racing.
 *   2. Admission pacing (min 600ms between request STARTS, verified safe)
 *      so serial back-to-back calls don't trip the window limiter.
 *
 * Rare 429s that still slip through are handled by the retry loop —
 * pacing exists to keep those rare, not to make them impossible.
 */
const MAX_IN_FLIGHT = 2;
const MIN_ADMIT_INTERVAL_MS = 600;
let ifmInFlight = 0;
let ifmLastAdmitAt = 0;
const ifmWaitQueue: Array<() => void> = [];

async function acquireIFMSlot(): Promise<void> {
  if (ifmInFlight >= MAX_IN_FLIGHT) {
    await new Promise<void>(resolve => ifmWaitQueue.push(resolve));
    // slot was handed over by releaseIFMSlot() — count already accounted
  } else {
    ifmInFlight++;
  }

  // Admission pacing: space request starts (runs while holding the slot —
  // the wait is at most ~600ms and keeps admitted requests under the
  // ~2 req/s window limit).
  const sinceLast = Date.now() - ifmLastAdmitAt;
  if (sinceLast < MIN_ADMIT_INTERVAL_MS) {
    await new Promise(r => setTimeout(r, MIN_ADMIT_INTERVAL_MS - sinceLast));
  }
  ifmLastAdmitAt = Date.now();
}

function releaseIFMSlot(): void {
  const next = ifmWaitQueue.shift();
  if (next) {
    next(); // hand the slot directly to the waiter — count unchanged
  } else {
    ifmInFlight = Math.max(0, ifmInFlight - 1);
  }
}

// ============================================================
// Configuration
// ============================================================

export const IFM_DEFAULT_BASE_URL = 'https://api.ifm.ai/v1';
export const IFM_DEFAULT_MODEL = 'IFM/K2-Horizon-375B-A23B';

/** True when an IFM API key is present in the environment. */
export function isIFMConfigured(): boolean {
  return Boolean(getIFMApiKey());
}

/** The IFM bearer key from env (IFM_API_KEY). Empty string when absent. */
function getIFMApiKey(): string {
  return (process.env.IFM_API_KEY || '').trim();
}

/** Base URL for the IFM API (env override supported). */
export function getIFMBaseURL(): string {
  return (process.env.IFM_BASE_URL || IFM_DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
}

/** Model identifier for IFM calls (env override supported). */
export function getIFMModel(): string {
  return (process.env.IFM_MODEL || IFM_DEFAULT_MODEL).trim();
}

// ============================================================
// Types
// ============================================================

export interface IFMMessage {
  role: string;
  content: string;
}

export interface IFMChatParams {
  messages: IFMMessage[];
  /** 0-1. Passed through to the API; default left to the API. */
  temperature?: number;
  /** Top-p nucleus sampling; IFM recommends 0.95 for K2-Horizon. */
  top_p?: number;
  /**
   * Completion token ceiling. K2-Horizon counts reasoning tokens against
   * this budget, so this module enforces a 2048 floor.
   */
  max_tokens?: number;
  /** Retries per request on transient failures (429/5xx), default 2. */
  retries?: number;
}

interface IFMCompletion {
  choices?: Array<{
    finish_reason?: string;
    index?: number;
    message?: { content?: string; reasoning?: string; role?: string };
  }>;
  created?: number;
  id?: string;
  model?: string;
  object?: string;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    completion_tokens_details?: { reasoning_tokens?: number };
  };
}

export interface IFMStreamEvent {
  type: 'text_delta' | 'thinking_delta' | 'usage' | 'error';
  text?: string;
  thinking?: string;
  inputTokens?: number;
  outputTokens?: number;
  model?: string;
  error?: string;
}

// ============================================================
// Non-streaming completion
// ============================================================

/**
 * Run a chat completion against the IFM K2-Horizon endpoint.
 *
 * Retries transient failures (429 / 5xx / connection drops) with
 * exponential backoff and marks the IFM host for cooldown on 429 so
 * parallel callers back off together. Returns null when the provider is
 * unconfigured or the request ultimately fails — callers fall back to
 * their next provider (never throw for expected unavailability).
 */
export async function ifmChatCompletion(params: IFMChatParams): Promise<IFMCompletion | null> {
  const apiKey = getIFMApiKey();
  if (!apiKey) return null;

  const model = getIFMModel();
  const maxRetries = params.retries ?? 2;
  const maxTokens = Math.max(params.max_tokens ?? 4096, 2048);

  const body = JSON.stringify({
    model,
    messages: params.messages,
    ...(params.temperature !== undefined ? { temperature: params.temperature } : {}),
    top_p: params.top_p ?? 0.95,
    max_tokens: maxTokens,
  });

  // Respect an existing host-level cooldown before burning a retry cycle.
  if (isInRateLimitCooldown('api.ifm.ai')) {
    const waitMs = getRateLimitCooldownRemaining('api.ifm.ai');
    console.log(`[ifm] host in cooldown — waiting ${Math.round(waitMs / 1000)}s`);
    await new Promise(r => setTimeout(r, waitMs));
  }

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    await acquireIFMSlot();
    let retryAfterRelease: Error | null = null;
    try {
      const response = await fetchIPv4(`${getIFMBaseURL()}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body,
        timeoutMs: 120_000,
      });

      if (response.status === 429) {
        const cooldown = 5_000 + attempt * 5_000;
        markHostRateLimited('api.ifm.ai', cooldown);
        throw new Error(`IFM 429 rate limited (cooling down ${cooldown / 1000}s)`);
      }

      if (response.status === 401 || response.status === 403) {
        // Bad/revoked key — not retryable, fall through to other providers.
        const errorText = await response.text().catch(() => '');
        console.error(`[ifm] auth rejected (${response.status}) — check IFM_API_KEY: ${errorText.slice(0, 120)}`);
        return null;
      }

      if (response.status >= 500) {
        throw new Error(`IFM server error ${response.status}`);
      }

      if (!response.ok) {
        const errorText = await response.text().catch(() => 'Unknown error');
        throw new Error(`IFM request failed ${response.status}: ${errorText.slice(0, 160)}`);
      }

      const completion = (await response.json()) as IFMCompletion;
      if (!completion || !Array.isArray(completion.choices) || completion.choices.length === 0) {
        throw new Error('IFM returned no choices');
      }
      return completion;
    } catch (error) {
      // Defer backoff until finally has released the concurrency slot —
      // a 429'd request must NOT hold a slot while it sleeps.
      retryAfterRelease = error instanceof Error ? error : new Error(String(error));
    } finally {
      releaseIFMSlot();
    }

    // Slot released — now back off before the next attempt.
    // (Every try path returns or throws, so reaching here implies a caught
    // error; the optional chain just satisfies strict null checks.)
    const isLast = attempt >= maxRetries;
    const msg = retryAfterRelease?.message ?? 'unknown error';
    if (isLast) {
      console.warn(`[ifm] ${model} failed after ${attempt + 1} attempts: ${msg.slice(0, 160)}`);
      return null;
    }
    const backoffMs = exponentialBackoff(attempt, 800, 15_000);
    console.warn(`[ifm] attempt ${attempt + 1} failed (${msg.slice(0, 120)}) — retrying in ${Math.round(backoffMs)}ms`);
    await new Promise(r => setTimeout(r, backoffMs));
  }
  return null;
}

// ============================================================
// Streaming completion
// ============================================================

/**
 * Stream a chat completion from IFM as typed events.
 *
 * The IFM SSE wire format is OpenAI-compatible with one K2-Horizon
 * addition: reasoning deltas arrive as `delta.reasoning` (instead of
 * Z.AI's `delta.reasoning_content`) and are surfaced as
 * `thinking_delta` events; answer deltas arrive as `delta.content`.
 */
export async function* ifmStreamChatCompletion(
  params: IFMChatParams,
): AsyncGenerator<IFMStreamEvent> {
  const apiKey = getIFMApiKey();
  if (!apiKey) {
    yield { type: 'error', error: 'IFM API key not configured' };
    return;
  }

  const model = getIFMModel();
  const maxTokens = Math.max(params.max_tokens ?? 4096, 2048);

  const body = JSON.stringify({
    model,
    messages: params.messages,
    ...(params.temperature !== undefined ? { temperature: params.temperature } : {}),
    top_p: params.top_p ?? 0.95,
    max_tokens: maxTokens,
    stream: true,
  });

  let response: Response;
  try {
    // Admission-gate only: the concurrency slot covers the connection setup
    // (headers arriving is the admission decision point). Once headers are
    // back the slot is released so long-lived streams cannot starve short
    // callLLM() tasks — a 429 here is caught before any body is read.
    await acquireIFMSlot();
    try {
      response = await fetchIPv4(`${getIFMBaseURL()}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
          'Accept': 'text/event-stream',
        },
        body,
        timeoutMs: 120_000,
      });
    } finally {
      releaseIFMSlot();
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    yield { type: 'error', error: `IFM connection failed: ${msg.slice(0, 160)}` };
    return;
  }

  if (response.status === 429) {
    markHostRateLimited('api.ifm.ai', 10_000);
    yield { type: 'error', error: 'IFM 429 rate limited' };
    return;
  }

  if (!response.ok) {
    const errorText = await response.text().catch(() => 'Unknown error');
    yield { type: 'error', error: `IFM request failed ${response.status}: ${errorText.slice(0, 160)}` };
    return;
  }

  const reader = response.body?.getReader();
  if (!reader) {
    yield { type: 'error', error: 'IFM stream has no body' };
    return;
  }

  const decoder = new TextDecoder();
  let buffer = '';
  let totalInputTokens = 0;
  let totalOutputTokens = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith(':')) continue;

        if (trimmed === 'data: [DONE]') {
          yield {
            type: 'usage',
            inputTokens: totalInputTokens,
            outputTokens: totalOutputTokens,
            model,
          };
          return;
        }

        if (trimmed.startsWith('data: ')) {
          try {
            const event = JSON.parse(trimmed.slice(6)) as {
              choices?: Array<{
                delta?: { content?: string; reasoning?: string; reasoning_content?: string };
                finish_reason?: string;
              }>;
              usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
            };

            if (event.choices) {
              for (const choice of event.choices) {
                const reasoning = choice.delta?.reasoning || choice.delta?.reasoning_content;
                if (reasoning) {
                  yield { type: 'thinking_delta', thinking: reasoning };
                }
                if (choice.delta?.content) {
                  yield { type: 'text_delta', text: choice.delta.content };
                }
              }
            }

            if (event.usage) {
              totalInputTokens += event.usage.prompt_tokens || 0;
              totalOutputTokens += event.usage.completion_tokens || 0;
            }
          } catch {
            // Skip malformed SSE JSON lines — the next chunk usually recovers.
          }
        }
      }
    }
    // Stream ended without [DONE] — still report usage.
    yield {
      type: 'usage',
      inputTokens: totalInputTokens,
      outputTokens: totalOutputTokens,
      model,
    };
  } finally {
    reader.releaseLock();
  }
}

// ============================================================
// Health check
// ============================================================

/**
 * Probe the IFM endpoint with a minimal prompt.
 * Mirrors checkLLMHealth()'s contract so it can stand in for it.
 */
export async function checkIFMHealth(): Promise<{
  ok: boolean;
  model: string;
  latencyMs: number;
  error?: string;
}> {
  const start = Date.now();
  const model = getIFMModel();

  if (!isIFMConfigured()) {
    return {
      ok: false,
      model,
      latencyMs: 0,
      error: 'IFM API key not configured (IFM_API_KEY env var missing)',
    };
  }

  try {
    const completion = await ifmChatCompletion({
      messages: [
        { role: 'system', content: 'You are a health check endpoint. Reply with exactly the word OK and nothing else.' },
        { role: 'user', content: 'Health check' },
      ],
      temperature: 0,
      max_tokens: 2048,
      retries: 0,
    });
    const content = completion?.choices?.[0]?.message?.content || '';
    return {
      ok: content.trim().length > 0,
      model,
      latencyMs: Date.now() - start,
      ...(content.trim().length === 0 ? { error: 'IFM returned empty content' } : {}),
    };
  } catch (error) {
    return {
      ok: false,
      model,
      latencyMs: Date.now() - start,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

// ============================================================
// Content extraction
// ============================================================

/**
 * Extract the clean answer from an IFM completion: prefer `message.content`
 * (the final answer) and fall back to `message.reasoning` (the raw
 * chain-of-thought) so callers never receive an empty string when the
 * model spends its whole budget reasoning.
 */
export function extractIFMContent(completion: IFMCompletion | null): string {
  const msg = completion?.choices?.[0]?.message;
  if (!msg) return '';
  return msg.content?.trim() || msg.reasoning?.trim() || '';
}
