/**
 * OpenMausBot GLM endpoint map + AI provider ranking — Lead-Reach port
 * =====================================================================
 * Ported from OpenMausBot (upstream: https://github.com/milind-soni/OpenMausBot,
 * Apache-2.0, vendored at vendor/openmausbot/shared/glm-provider.ts and
 * vendor/openmausbot/shared/ai-ranking.ts, commit c02f615).
 *
 * The GLM endpoint constants give Lead-Reach agents one canonical map of the
 * Z.ai international and Zhipu BigModel China chat-completion endpoints, and
 * `rankAis` orders available AI providers by tier so fallback chains always
 * try the strongest plan first (mirrors the 7-channel fallback order used
 * by src/lib/llm.ts).
 */

export const GLM_ENDPOINTS = {
  international: { name: 'GLM (Z.ai)', url: 'https://api.z.ai/api/paas/v4' },
  china: { name: 'GLM (Zhipu BigModel)', url: 'https://open.bigmodel.cn/api/paas/v4' },
} as const;

export type GlmEndpointKey = keyof typeof GLM_ENDPOINTS;

/** Whether a URL points at one of the two official GLM API origins. */
export function isGlmOrigin(url: string): boolean {
  try {
    const origin = new URL(url).origin;
    return origin === 'https://api.z.ai' || origin === 'https://open.bigmodel.cn';
  } catch {
    return false;
  }
}

// ── AI provider ranking (upstream shared/ai-ranking.ts) ─────────────

export interface RankableAi {
  driverKind: string;
  /** A custom endpoint someone configured is a bring-your-own engine, not the provider's own plan. */
  access?: string;
  snapshot?: { freeFallback?: boolean };
}

/** What a test message through an AI showed: `untestable` is an AI with no one-off call to send one, trusted as before. */
export type AiTestState = 'testing' | 'passed' | 'failed' | 'untestable';
/** Why a test message failed, as a word from a fixed list: never the provider's text. */
export const AI_TEST_REASONS = [
  'signed_out', 'timeout', 'empty', 'credits', 'usage_limit', 'rate_limit', 'overloaded', 'server', 'tool_schema', 'tool_count',
  'image_content', 'model_no_route', 'refused', 'other',
] as const;
export type AiTestReason = (typeof AI_TEST_REASONS)[number];

const TIERS: Readonly<Record<string, number>> = {
  claudeAgent: 0,
  codex: 1,
  geminiAgent: 2,
  antigravityAgent: 2,
  grokBuild: 3,
  grokAgent: 3.5,
  grok: 3,
};
const OTHER = 4;
const FREE_FALLBACK = 5;

/** Ready only through OpenCode's free models: no login, no subscription, no key of the person's own. */
export function freeFallback(instance: RankableAi): boolean {
  return instance.snapshot?.freeFallback === true;
}

function tier(instance: RankableAi): number {
  if (freeFallback(instance)) return FREE_FALLBACK;
  // Same driver, but not the provider's own plan: a new bot still starts on the plan someone already has.
  if (instance.access === 'custom') return OTHER;
  return TIERS[instance.driverKind] ?? OTHER;
}

/** A new list, best first; AIs of one kind keep the order they came in. */
export function rankAis<T extends RankableAi>(instances: readonly T[]): T[] {
  return instances.map((instance, index) => ({ instance, index, tier: tier(instance) }))
    .sort((a, b) => a.tier - b.tier || a.index - b.index)
    .map(({ instance }) => instance);
}

interface SignInSnapshot {
  state: string;
  authenticated?: boolean;
  account?: { email?: string; organization?: string; method?: string };
  chatgptPlan?: boolean;
  freeFallback?: boolean;
}

/** Who an AI is signed in as: a test result holds until this changes. */
export function aiSignInKey(snapshot: SignInSnapshot): string {
  return JSON.stringify([
    snapshot.state, snapshot.authenticated ?? null, snapshot.account?.email ?? null, snapshot.account?.organization ?? null,
    snapshot.account?.method ?? null, snapshot.chatgptPlan === true, snapshot.freeFallback === true,
  ]);
}
