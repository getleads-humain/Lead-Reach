import { NextResponse } from 'next/server';
import { getWorkforceHealthOverview } from '@/lib/workforce/engine';

/**
 * GET /api/workforce/health — Live health + real-time performance overview
 * for all workforce agents.
 *
 * Every response is computed fresh from real WorkforceTask rows (rolling 24h
 * window) — never a stale snapshot. Includes a cached (5 min) live probe of
 * the LLM inference layer so the dashboard can show end-to-end platform
 * health without paying the probe latency on every poll.
 */

interface LlmHealth {
  ok: boolean;
  model: string;
  latencyMs: number;
  error?: string;
  probedAt: string;
}

let llmCache: { at: number; data: LlmHealth } | null = null;
const LLM_CACHE_MS = 5 * 60 * 1000;

async function getLlmHealth(): Promise<LlmHealth> {
  if (llmCache && Date.now() - llmCache.at < LLM_CACHE_MS) {
    return llmCache.data;
  }
  try {
    const { checkLLMHealth } = await import('@/lib/llm');
    const health = await checkLLMHealth();
    const data: LlmHealth = { ...health, probedAt: new Date().toISOString() };
    llmCache = { at: Date.now(), data };
    return data;
  } catch (error) {
    const data: LlmHealth = {
      ok: false,
      model: 'unknown',
      latencyMs: 0,
      error: error instanceof Error ? error.message : 'probe failed',
      probedAt: new Date().toISOString(),
    };
    llmCache = { at: Date.now(), data };
    return data;
  }
}

export async function GET() {
  try {
    const [overview, llm] = await Promise.all([
      getWorkforceHealthOverview(),
      getLlmHealth(),
    ]);
    return NextResponse.json({ ...overview, llm });
  } catch (error) {
    console.error('[Workforce API] Error fetching health overview:', error);
    return NextResponse.json(
      { error: 'Failed to fetch workforce health overview' },
      { status: 500 }
    );
  }
}
