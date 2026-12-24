#!/usr/bin/env npx tsx
/**
 * steward-rebuild-state.ts — rebuild the steward.state row in AgentConfig
 * from the append-only run ledger (.knowledge-steward/runs.jsonl).
 *
 * WHY: the DB state row is mutable and has been reset more than once
 * (DB re-seeds, checkpoint syncs, migrations). The ledger is append-only
 * and therefore the single source of truth for lifetime totals. This
 * script also restores the approved auto-pilot settings (12h cadence,
 * 12 docs/run) so a reset never silently slows the fleet.
 *
 * Usage:
 *   npx tsx scripts/steward-rebuild-state.ts            # rebuild + restore cadence
 *   npx tsx scripts/steward-rebuild-state.ts --dry-run  # show what would change
 */
import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { db } from '../src/lib/db';

const ROOT = path.join(__dirname, '..');
const RUNS_PATH = path.join(ROOT, '.knowledge-steward', 'runs.jsonl');

interface RunRecord {
  startedAt: string;
  runId?: string;
  ok: boolean;
  blocked?: boolean;
  docsRefreshed?: number;
  docsAuthored?: number;
  wordsAdded?: number;
  sectionsAdded?: number;
  sourcesCited?: number;
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');

  if (!fs.existsSync(RUNS_PATH)) {
    console.log(`no ledger at ${RUNS_PATH} — nothing to rebuild`);
    return;
  }

  const records = fs.readFileSync(RUNS_PATH, 'utf8')
    .trim().split('\n')
    .filter(Boolean)
    .map(l => { try { return JSON.parse(l) as RunRecord; } catch { return null; } })
    .filter((r): r is RunRecord => r !== null);

  if (records.length === 0) {
    console.log('ledger is empty — nothing to rebuild');
    return;
  }

  // Aggregate lifetime totals from the ledger.
  const totals = records.reduce((acc, r) => {
    acc.totalRuns += 1;
    acc.totalDocsImproved += r.docsRefreshed || 0;
    acc.totalDocsAuthored += r.docsAuthored || 0;
    acc.totalWordsAdded += r.wordsAdded || 0;
    acc.totalSectionsAdded += r.sectionsAdded || 0;
    acc.totalSourcesCited += r.sourcesCited || 0;
    return acc;
  }, {
    totalRuns: 0, totalDocsImproved: 0, totalDocsAuthored: 0,
    totalWordsAdded: 0, totalSectionsAdded: 0, totalSourcesCited: 0,
  });

  // Consecutive blocked runs ending at the ledger tail.
  let consecutiveBlocked = 0;
  for (let i = records.length - 1; i >= 0; i--) {
    if (records[i].blocked) consecutiveBlocked++;
    else break;
  }

  const last = records[records.length - 1];
  const CADENCE_HOURS = 12;
  const nextRunAt = new Date(
    new Date(last.startedAt).getTime() + CADENCE_HOURS * 3600_000,
  ).toISOString();

  const newState = {
    enabled: true,
    cadenceHours: CADENCE_HOURS,
    docsPerRun: 12,
    maxNewDocsPerRun: 1,
    lastRunAt: last.startedAt,
    lastRunId: last.runId ?? null,
    nextRunAt,
    running: false,
    runningSince: null,
    ...totals,
    consecutiveBlocked,
  };

  console.log('rebuilt from ledger:');
  console.log(JSON.stringify(newState, null, 2));

  if (dryRun) {
    console.log('\n(dry run — DB not touched)');
    return;
  }

  await db.agentConfig.upsert({
    where: { agentName_key: { agentName: 'knowledge-steward', key: 'steward.state' } },
    update: { value: JSON.stringify(newState) },
    create: {
      agentName: 'knowledge-steward',
      key: 'steward.state',
      value: JSON.stringify(newState),
    },
  });

  console.log(`\nsteward.state written (${records.length} ledger runs, ${totals.totalRuns} total, cadence ${CADENCE_HOURS}h, docsPerRun 12)`);
  await db.$disconnect();
}

main().catch(err => {
  console.error('fatal:', err);
  process.exit(1);
});
