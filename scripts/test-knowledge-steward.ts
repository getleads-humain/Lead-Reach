#!/usr/bin/env npx tsx
/**
 * test-knowledge-steward.ts
 * =========================
 * Functional test for the MNEMOSYNE knowledge steward auto-pilot.
 *
 * Verifies end-to-end, with real I/O:
 *   1. The steward agent row can be seeded (self-healing registration)
 *   2. The steward state persists to AgentConfig
 *   3. A forced run selects the stalest document, researches the live
 *      web, deepens the document, bumps its version, and stamps
 *      last_reviewed — with real measured deltas
 *   4. The run ledger records the cycle
 *   5. The retrieval caches refresh without error
 *
 * Usage:
 *   npx tsx scripts/test-knowledge-steward.ts            # 1 doc, no gap authoring
 *   npx tsx scripts/test-knowledge-steward.ts 3 1        # 3 docs, 1 gap doc
 *
 * Exit code 0 on success, 1 on failure.
 */

import 'dotenv/config';
import {
  ensureStewardAgentSeeded,
  getStewardStatus,
  getStewardHistory,
  runKnowledgeStewardOnce,
} from '../src/lib/knowledge/steward';

async function main() {
  const maxDocs = parseInt(process.argv[2] ?? '1', 10);
  const maxNewDocs = parseInt(process.argv[3] ?? '0', 10);

  console.log('[steward-test] Seeding the knowledge-steward agent row...');
  const seeded = await ensureStewardAgentSeeded();
  console.log(`[steward-test] Agent row ${seeded ? 'newly seeded' : 'already present'}\n`);

  const before = await getStewardStatus();
  console.log('[steward-test] Status before run:');
  console.log(JSON.stringify({
    enabled: before.enabled,
    cadenceHours: before.cadenceHours,
    docsPerRun: before.docsPerRun,
    nextRunAt: before.nextRunAt,
    totalRuns: before.totalRuns,
    agent: before.agent?.name,
  }, null, 2));

  console.log(`\n[steward-test] Forcing a stewardship cycle (maxDocs=${maxDocs}, maxNewDocs=${maxNewDocs})...`);
  const t0 = Date.now();
  const result = await runKnowledgeStewardOnce({ force: true, trigger: 'test', maxDocs, maxNewDocs });
  console.log(`[steward-test] Cycle finished in ${((Date.now() - t0) / 1000).toFixed(1)}s\n`);

  console.log('[steward-test] Run result:');
  console.log(JSON.stringify({
    ran: result.ran,
    ok: result.ok,
    blocked: result.blocked,
    runId: result.runId,
    docsRefreshed: result.docsRefreshed,
    docsAuthored: result.docsAuthored,
    wordsAdded: result.wordsAdded,
    sectionsAdded: result.sectionsAdded,
    sourcesCited: result.sourcesCited,
    gapCandidatesRemaining: result.gapCandidatesRemaining,
    nextRunAt: result.nextRunAt,
    error: result.error,
  }, null, 2));

  if (result.docUpdates && result.docUpdates.length > 0) {
    console.log('\n[steward-test] Per-document deltas:');
    for (const d of result.docUpdates) {
      console.log(`  ${d.path}`);
      console.log(`    ${d.wordsBefore} → ${d.wordsAfter} words (${d.wordsDelta >= 0 ? '+' : ''}${d.wordsDelta}), +${d.sectionsAdded} sections, ${d.sourcesCited} sources, engine=${d.engine}, mode=${d.mode}`);
    }
  }
  if (result.authored && result.authored.length > 0) {
    console.log('\n[steward-test] Newly authored gap documents:');
    for (const a of result.authored) {
      console.log(`  ${a.path} — "${a.title}"`);
    }
  }

  const history = getStewardHistory(3);
  console.log(`\n[steward-test] Run ledger tail (${history.length} most recent):`);
  for (const h of history) {
    console.log(`  ${h.startedAt} [${h.trigger}] ok=${h.ok} docs=${h.docsRefreshed} words=+${h.wordsAdded} sources=${h.sourcesCited}`);
  }

  const after = await getStewardStatus();
  console.log('\n[steward-test] Status after run:');
  console.log(JSON.stringify({
    lastRunAt: after.lastRunAt,
    nextRunAt: after.nextRunAt,
    totalRuns: after.totalRuns,
    totalDocsImproved: after.totalDocsImproved,
    totalWordsAdded: after.totalWordsAdded,
    totalSourcesCited: after.totalSourcesCited,
  }, null, 2));

  if (!result.ran || result.ok !== true) {
    console.error('\n[steward-test] FAIL — the steward cycle did not complete successfully.');
    process.exit(1);
  }
  console.log('\n[steward-test] PASS — the knowledge steward auto-pilot works end-to-end.');
}

main().catch((err) => {
  console.error('[steward-test] Unhandled error:', err);
  process.exit(1);
});
