/**
 * Email Ops — background operations loop
 * ======================================
 * Keeps the agentic email system alive around the clock:
 *   1. Warms + syncs every agent's Atomic Mail session/inbox (sync keeps
 *      the 1-hour session JWTs alive, so PoW re-auth is rare).
 *   2. Runs the next agent's autonomous mail routine (round-robin), so
 *      each agent reads its inbox and sends its real operational email a
 *      few times per day — always inside its own account quota.
 *
 * Started from src/instrumentation-node.ts; disable with
 * EMAIL_OPS_LOOP_ENABLED=0. Interval via EMAIL_OPS_LOOP_INTERVAL_MS
 * (default 20 minutes).
 */

import { db } from '@/lib/db';
import { ensureMailboxStates, syncAllMailboxes } from './sync';
import { runAgentMailCycle } from './agent-ops';
import { ensureFounderAdmin } from './auth';

let loopTimer: ReturnType<typeof setInterval> | null = null;
let running = false;

async function tick(): Promise<void> {
  if (running) return;
  running = true;
  try {
    // Sync all inboxes — failures are isolated per agent inside.
    await syncAllMailboxes({ concurrency: 4, limit: 40 });
    // One agent's autonomous routine (round-robin, daily de-dup).
    await runAgentMailCycle('next', { budgetMs: 90_000 });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[EmailOps] background tick failed (non-fatal): ${message.slice(0, 200)}`);
  } finally {
    running = false;
  }
}

export function startEmailOpsLoop(intervalMs = 20 * 60 * 1000): void {
  if (loopTimer) return;
  void ensureFounderAdmin().catch(() => undefined);
  void ensureMailboxStates().catch(() => undefined);
  loopTimer = setInterval(() => {
    void tick();
  }, intervalMs);
  console.log(`[EmailOps] background mail loop active — every ${Math.round(intervalMs / 60000)} min (sync all + next agent routine)`);
}

export function stopEmailOpsLoop(): void {
  if (loopTimer) {
    clearInterval(loopTimer);
    loopTimer = null;
  }
}

export function emailOpsLoopRunning(): boolean {
  return loopTimer !== null;
}

/** Records that the loop is wired (used by health/ops surfaces). */
export async function emailOpsBootLog(): Promise<void> {
  await db.emailOpsLog.create({
    data: {
      agentSlug: 'system',
      action: 'loop-start',
      summary: 'Email Ops background loop started (20 min cadence)',
      status: 'ok',
    },
  }).catch(() => undefined);
}
