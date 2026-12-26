/**
 * email-ops-seed.ts — first-run population of the Email Ops Console.
 * ===================================================================
 *  1. Seeds the founder admin (scrypt-hashed credentials from env).
 *  2. Ensures an AgentMailboxState row per registered agent mailbox.
 *  3. Pulls every agent's live inbox once (JMAP → local cache).
 *  4. Runs ONE full autonomous mail cycle: each of the 15 agents reads
 *     its own inbox and sends its real operational email from its OWN
 *     Atomic Mail account (per-subject/day de-dup keeps it idempotent).
 *  5. Re-syncs so inbound copies of the fresh mail are cached too.
 *
 * Safe to re-run: every step is idempotent.
 */

import { ensureFounderAdmin } from '../src/lib/email-ops/auth';
import { ensureMailboxStates, syncAllMailboxes } from '../src/lib/email-ops/sync';
import { runAgentMailCycle } from '../src/lib/email-ops/agent-ops';

async function main(): Promise<void> {
  const t0 = Date.now();

  console.log('[email-ops-seed] 1/5 seeding founder admin …');
  const admin = await ensureFounderAdmin();
  console.log(`[email-ops-seed]    founder '${admin.username}' ready (scrypt-hashed in DB)`);

  console.log('[email-ops-seed] 2/5 ensuring mailbox state rows …');
  await ensureMailboxStates();

  console.log('[email-ops-seed] 3/5 initial inbox sync (live JMAP pull) …');
  const sync1 = await syncAllMailboxes({ concurrency: 4, limit: 40 });
  console.log(
    `[email-ops-seed]    synced ${sync1.ok}/${sync1.ok + sync1.failed} inboxes, ` +
      `${sync1.fresh} new message(s) cached, ${Math.round(sync1.durationMs / 1000)}s`,
  );

  console.log('[email-ops-seed] 4/5 full autonomous agent mail cycle (real sends) …');
  const cycle = await runAgentMailCycle('all', { budgetMs: 200_000 });
  console.log(
    `[email-ops-seed]    ${cycle.sent} sent, ${cycle.skipped} skipped (already today), ` +
      `${cycle.failed} failed, ${Math.round(cycle.durationMs / 1000)}s` +
      (cycle.budgetExhausted ? ' (budget hit — resumes next cycle)' : ''),
  );
  for (const r of cycle.results) {
    if (r.outcome === 'sent') console.log(`[email-ops-seed]    ✓ ${r.slug}: "${r.subject}"`);
    if (r.outcome === 'failed') console.log(`[email-ops-seed]    ✗ ${r.slug}: ${r.error?.slice(0, 160)}`);
  }

  console.log('[email-ops-seed] 5/5 post-cycle inbox sync …');
  const sync2 = await syncAllMailboxes({ concurrency: 4, limit: 40 });
  console.log(
    `[email-ops-seed]    ${sync2.fresh} new inbound message(s) cached ` +
      `(${sync2.ok}/${sync2.ok + sync2.failed} inboxes ok)`,
  );

  console.log(`[email-ops-seed] done in ${Math.round((Date.now() - t0) / 1000)}s.`);
}

void main().catch((err) => {
  console.error('[email-ops-seed] FAILED:', err instanceof Error ? err.message : err);
  process.exit(1);
});
