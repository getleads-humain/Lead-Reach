/**
 * AgenticMail — typed REST client
 * =================================
 * Thin, dependency-free client for the self-hosted AgenticMail API server
 * (vendored at vendor/agenticmail). Route contract:
 * packages/api/REFERENCE.md + packages/api/src/routes/{mail,sms,phone,accounts}.ts.
 *
 * Auth model (upstream middleware/auth.ts):
 *   - Master key (`mk_...`): health, account minting, directory.
 *   - Agent key (`ak_...`): per-agent mail/SMS/phone operations
 *     (requireAgent — master alone is NOT sufficient).
 * Per-agent keys are provisioned + sealed by credentials.ts.
 *
 * Every request is bounded by an AbortController timeout and errors are
 * normalized to AgenticMailError — upstream error bodies never echo
 * credentials back into our logs.
 */

import { AGENTICMAIL_API_PATH, DEFAULT_TIMEOUT_MS } from './constants';
import { resolveAgenticMailEnv } from './config';
import type {
  AgenticMailAccount,
  AgenticMailAccountsResult,
  CreateAccountInput,
  HealthResult,
  InboxResult,
  PhoneCapabilitiesResult,
  PhoneMission,
  PhoneMissionListResult,
  SendEmailInput,
  SendEmailResult,
  SendSmsInput,
  SendSmsResult,
  SmsConfigResult,
  SmsMessagesResult,
  StartCallInput,
  StartCallResult,
} from './types';

export interface AgenticMailRequestOptions {
  /** Per-request timeout override (ms). */
  timeoutMs?: number;
  /** Query-string parameters (undefined values are dropped). */
  query?: Record<string, string | number | undefined>;
}

export class AgenticMailError extends Error {
  readonly status?: number;
  readonly path: string;

  constructor(message: string, options: { status?: number; path?: string } = {}) {
    super(message);
    this.name = 'AgenticMailError';
    this.status = options.status;
    this.path = options.path ?? '';
  }
}

/** Extract a server-provided error message without ever echoing credentials. */
function errorFromPayload(payload: unknown, fallback: string): string {
  if (payload && typeof payload === 'object' && 'error' in payload) {
    const error = (payload as { error?: unknown }).error;
    if (typeof error === 'string' && error.length > 0) return error.slice(0, 300);
  }
  return fallback;
}

export class AgenticMailClient {
  private readonly baseUrl: string;
  private readonly apiKey: string;

  constructor(baseUrl: string, apiKey: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.apiKey = apiKey;
  }

  /** Client using the master key from env (null when unconfigured). */
  static fromEnv(): AgenticMailClient | null {
    const env = resolveAgenticMailEnv();
    if (!env) return null;
    return new AgenticMailClient(env.apiUrl, env.apiKey);
  }

  /** Master client or a throw with the actionable "not configured" message. */
  static requireFromEnv(): AgenticMailClient {
    const client = AgenticMailClient.fromEnv();
    if (!client) {
      throw new AgenticMailError(
        'AgenticMail is not configured — set AGENTICMAIL_API_URL and AGENTICMAIL_API_KEY (see docs/agentic-mail-integration.md).',
      );
    }
    return client;
  }

  private url(path: string, query?: Record<string, string | number | undefined>): string {
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const url = new URL(`${this.baseUrl}${AGENTICMAIL_API_PATH}${cleanPath}`);
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== null && value !== '') {
          url.searchParams.set(key, String(value));
        }
      }
    }
    return url.toString();
  }

  private async request<T>(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    path: string,
    body?: unknown,
    options: AgenticMailRequestOptions = {},
  ): Promise<T> {
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(this.url(path, options.query), {
        method,
        signal: controller.signal,
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const text = await res.text();
      let parsed: unknown;
      if (text.length > 0) {
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = undefined;
        }
      }
      if (!res.ok) {
        const message = errorFromPayload(
          parsed,
          `AgenticMail HTTP ${res.status} on ${method} ${path}`,
        );
        throw new AgenticMailError(message, { status: res.status, path });
      }
      return parsed as T;
    } catch (error) {
      if (error instanceof AgenticMailError) throw error;
      if (error instanceof Error && error.name === 'AbortError') {
        throw new AgenticMailError(
          `AgenticMail request timed out after ${timeoutMs}ms (${method} ${path}).`,
          { path },
        );
      }
      const message = error instanceof Error ? error.message : String(error);
      throw new AgenticMailError(`AgenticMail request failed (${method} ${path}): ${message.slice(0, 200)}`, {
        path,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  // ── Health / accounts (master key) ────────────────────────────────

  /** Server + Stalwart health. Unauthenticated upstream, but we send it anyway. */
  health(options?: AgenticMailRequestOptions): Promise<HealthResult> {
    return this.request<HealthResult>('GET', '/health', undefined, options);
  }

  listAccounts(options?: AgenticMailRequestOptions): Promise<AgenticMailAccountsResult> {
    return this.request<AgenticMailAccountsResult>('GET', '/accounts', undefined, options);
  }

  /** Mint an agent account; the response carries its ak_ key exactly once. */
  createAccount(input: CreateAccountInput, options?: AgenticMailRequestOptions): Promise<AgenticMailAccount> {
    return this.request<AgenticMailAccount>('POST', '/accounts', input, options);
  }

  // ── Mail (agent key) ──────────────────────────────────────────────

  sendEmail(input: SendEmailInput, options?: AgenticMailRequestOptions): Promise<SendEmailResult> {
    return this.request<SendEmailResult>('POST', '/mail/send', input, options);
  }

  inbox(query: { limit?: number; offset?: number } = {}, options?: AgenticMailRequestOptions): Promise<InboxResult> {
    return this.request<InboxResult>('GET', '/mail/inbox', undefined, { ...options, query });
  }

  // ── SMS (agent key) ────────────────────────────────────────────────

  smsSend(input: SendSmsInput, options?: AgenticMailRequestOptions): Promise<SendSmsResult> {
    return this.request<SendSmsResult>('POST', '/sms/send', input, options);
  }

  smsMessages(
    query: { direction?: 'inbound' | 'outbound'; limit?: number; offset?: number } = {},
    options?: AgenticMailRequestOptions,
  ): Promise<SmsMessagesResult> {
    return this.request<SmsMessagesResult>('GET', '/sms/messages', undefined, { ...options, query });
  }

  smsConfig(options?: AgenticMailRequestOptions): Promise<SmsConfigResult> {
    return this.request<SmsConfigResult>('GET', '/sms/config', undefined, options);
  }

  // ── Phone / voice missions (agent key) ─────────────────────────────

  phoneCapabilities(options?: AgenticMailRequestOptions): Promise<PhoneCapabilitiesResult> {
    return this.request<PhoneCapabilitiesResult>('GET', '/phone/capabilities', undefined, options);
  }

  /** Start an agent-driven outbound voice call mission. */
  startCall(input: StartCallInput, options?: AgenticMailRequestOptions): Promise<StartCallResult> {
    return this.request<StartCallResult>('POST', '/calls/start', input, options);
  }

  listCalls(
    query: { limit?: number; offset?: number; status?: string } = {},
    options?: AgenticMailRequestOptions,
  ): Promise<PhoneMissionListResult> {
    return this.request<PhoneMissionListResult>('GET', '/calls', undefined, { ...options, query });
  }

  getCall(missionId: string, options?: AgenticMailRequestOptions): Promise<{ mission: PhoneMission }> {
    return this.request<{ mission: PhoneMission }>('GET', `/calls/${encodeURIComponent(missionId)}`, undefined, options);
  }

  callTranscript(
    missionId: string,
    options?: AgenticMailRequestOptions,
  ): Promise<{ missionId: string; transcript: unknown }> {
    return this.request<{ missionId: string; transcript: unknown }>(
      'GET',
      `/calls/${encodeURIComponent(missionId)}/transcript`,
      undefined,
      options,
    );
  }

  cancelCall(missionId: string, options?: AgenticMailRequestOptions): Promise<{ success: boolean; mission: PhoneMission }> {
    return this.request<{ success: boolean; mission: PhoneMission }>(
      'POST',
      `/calls/${encodeURIComponent(missionId)}/cancel`,
      undefined,
      options,
    );
  }
}
