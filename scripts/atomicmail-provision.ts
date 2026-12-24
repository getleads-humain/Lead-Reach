/**
 * atomicmail-provision.ts — provision dedicated Atomic Mail inboxes
 * =================================================================
 * Registers one real `@atomicmail.ai` account per Lead-Reach workforce agent
 * (15 accounts => 15 fully independent rate-limit buckets), idempotently.
 *
 * Each registration solves one scrypt proof-of-work (~30-60 s CPU), so this
 * script is RESUMABLE and BUDGET-AWARE for the sandbox discipline:
 *
 *   npx tsx scripts/atomicmail-provision.ts [budgetSeconds] [--only <slug>]
 *
 *   budgetSeconds  wall-clock budget (default 300; hard-stops cleanly between
 *                  agents, progress persists in .atomicmail-agents/<slug>/)
 *   --only <slug>  provision just one agent (e.g. --only sales-engine)
 *
 * State of the world is the credential files themselves — re-running skips
 * already-provisioned agents (idempotent register).
 */

import { AGENT_MAILBOXES } from '../src/lib/atomicmail/agents';
import { AtomicMailClient } from '../src/lib/atomicmail/client';

interface ProvisionOutcome {
  slug: string;
  email: string;
  status: 'provisioned' | 'already-provisioned' | 'failed';
  detail?: string;
  seconds: number;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const onlyIdx = args.indexOf('--only');
  const onlySlug = onlyIdx !== -1 ? args[onlyIdx + 1] : undefined;
  const budgetArg = args.find((a) => /^\d+$/.test(a));
  const budgetMs = (budgetArg ? parseInt(budgetArg, 10) : 300) * 1000;

  const startedAt = Date.now();
  const targets = onlySlug
    ? AGENT_MAILBOXES.filter((m) => m.slug === onlySlug)
    : AGENT_MAILBOXES;

  if (onlySlug && targets.length === 0) {
    console.error(`[atomicmail-provision] unknown slug '${onlySlug}'. Known slugs:`);
    for (const m of AGENT_MAILBOXES) console.error(`  ${m.slug} → ${m.email}`);
    process.exit(1);
  }

  const results: ProvisionOutcome[] = [];
  console.log(
    `[atomicmail-provision] ${targets.length} target(s), budget ${budgetMs / 1000}s. ` +
      `One account per agent = one independent rate-limit bucket per agent.`,
  );

  for (const spec of targets) {
    const elapsed = Date.now() - startedAt;
    if (Date.now() - startedAt > budgetMs - 45_000) {
      console.log(
        `[atomicmail-provision] budget nearly exhausted after ${Math.round(elapsed / 1000)}s — ` +
          `stopping before '${spec.slug}'. Re-run to resume (fully idempotent).`,
      );
      break;
    }

    const t0 = Date.now();
    process.stdout.write(`[atomicmail-provision] ${spec.slug} → ${spec.email} … `);
    try {
      const client = new AtomicMailClient(spec.slug, spec);
      const result = await client.register();
      const seconds = ((Date.now() - t0) / 1000).toFixed(1);
      const status = result.idempotent ? 'already-provisioned' : 'provisioned';
      console.log(
        `${status} (inbox=${result.inbox}, accountId=${result.accountId.slice(0, 12)}…, ${seconds}s)`,
      );
      results.push({ slug: spec.slug, email: result.inbox, status, seconds: Number(seconds) });
    } catch (err) {
      const seconds = ((Date.now() - t0) / 1000).toFixed(1);
      const message = err instanceof Error ? err.message : String(err);
      console.log(`FAILED (${seconds}s): ${message.slice(0, 300)}`);
      results.push({
        slug: spec.slug,
        email: spec.email,
        status: 'failed',
        detail: message.slice(0, 300),
        seconds: Number(seconds),
      });
    }
  }

  const provisioned = results.filter((r) => r.status === 'provisioned').length;
  const already = results.filter((r) => r.status === 'already-provisioned').length;
  const failed = results.filter((r) => r.status === 'failed').length;
  console.log(
    `\n[atomicmail-provision] done in ${Math.round((Date.now() - startedAt) / 1000)}s: ` +
      `${provisioned} newly provisioned, ${already} already provisioned, ${failed} failed ` +
      `(this run).`,
  );
  if (failed > 0) {
    console.log('[atomicmail-provision] failures:');
    for (const r of results.filter((r) => r.status === 'failed')) {
      console.log(`  ${r.slug}: ${r.detail}`);
    }
    process.exit(2);
  }
}

void main();
