#!/usr/bin/env npx tsx
/**
 * knowledge-freshness-sweep.ts
 * ============================
 * One-shot corpus-wide freshness sweep driven by the MNEMOSYNE steward.
 *
 * Purpose: upgrade EVERY eligible knowledge document to latest content in a
 * single continuous session, then leave the daily auto-pilot cadence in place
 * so the corpus stays fresh from time to time automatically.
 *
 * Mechanics:
 *   - Repeatedly forces `runKnowledgeStewardOnce` (12 docs per run, the
 *     engine's per-run cap). After a document is deepened its stewardship
 *     recency penalty sinks it to the back of the selection queue, so each
 *     successive run naturally picks the NEXT stalest documents — the loop
 *     walks the entire library from most-stale to least-stale.
 *   - Raises the standing config to docsPerRun=12 so the daily cycle keeps
 *     re-sweeping the whole library (~every 3-4 weeks at 12 docs/day).
 *   - Stops when: no NEW documents were refreshed in 2 consecutive runs
 *     (queue exhausted / cycling), the run was blocked by external
 *     dependencies twice, a 55-minute time budget elapses, or 40 runs hit.
 *   - Fully resumable: if interrupted, re-running continues where it left
 *     off (swept documents stay at the back of the queue).
 *
 * Usage:
 *   npx tsx scripts/knowledge-freshness-sweep.ts
 *
 * Every material change is real: live web research, LLM deepening, file
 * writes, version bumps, and measured deltas in .knowledge-steward/runs.jsonl.
 */

import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import {
  runKnowledgeStewardOnce,
  setStewardConfig,
} from '../src/lib/knowledge/steward';

const DEFAULT_TIME_BUDGET_MS = 55 * 60 * 1000; // 55 minutes
const MAX_RUNS = 40;
const STANDING_DOCS_PER_RUN = 12; // daily auto-pilot throughput (engine hard cap)
const STALL_LIMIT = 2;

function readDocStateCount(): number {
  try {
    const raw = fs.readFileSync(path.join(process.cwd(), '.knowledge-steward', 'doc-state.json'), 'utf-8');
    return Object.keys(JSON.parse(raw)).length;
  } catch {
    return 0;
  }
}

async function main() {
  // Optional argv[2]: per-invocation time budget in seconds (for chunked runs).
  const budgetSec = parseInt(process.argv[2] ?? '', 10);
  const TIME_BUDGET_MS = Number.isFinite(budgetSec) && budgetSec > 0 ? budgetSec * 1000 : DEFAULT_TIME_BUDGET_MS;
  // Optional argv[3]: docs per run (engine hard cap is 12).
  const docsArg = parseInt(process.argv[3] ?? '', 10);
  const DOCS_PER_RUN = Number.isFinite(docsArg) && docsArg > 0 && docsArg <= 12 ? docsArg : 12;

  // 1. Standing config: keep the whole library cycling at 12 docs/day.
  const cfg = await setStewardConfig({ docsPerRun: STANDING_DOCS_PER_RUN });
  console.log(
    `[sweep] Standing auto-pilot config: enabled=${cfg.enabled} cadence=${cfg.cadenceHours}h docsPerRun=${cfg.docsPerRun} maxNewDocs=${cfg.maxNewDocsPerRun} | time budget ${Math.round(TIME_BUDGET_MS / 1000)}s | docs already steward-stamped: ${readDocStateCount()}`,
  );

  const swept = new Set<string>();
  const started = Date.now();
  let runs = 0;
  let stalls = 0;
  let gatedRetries = 0;
  let totals = { words: 0, sections: 0, sources: 0, webResearched: 0, llmOnly: 0 };

  while (runs < MAX_RUNS && Date.now() - started < TIME_BUDGET_MS) {
    const result = await runKnowledgeStewardOnce({
      force: true,
      trigger: 'freshness-sweep',
      maxDocs: DOCS_PER_RUN,
      maxNewDocs: 0,
    });
    runs++;

    // Gated (e.g. stale running flag from a killed process): wait, then retry.
    if (result.ran === false) {
      gatedRetries++;
      console.log(
        `[sweep] run gated (retry ${gatedRetries}/3): ${result.reason ?? 'not due'} — waiting 30s`,
      );
      if (gatedRetries >= 3) {
        console.log('[sweep] Stopping: gated three times in a row.');
        break;
      }
      await new Promise((r) => setTimeout(r, 30000));
      continue;
    }
    gatedRetries = 0;

    const updates = result.docUpdates ?? [];
    const freshPaths = updates.map((d) => d.path).filter((p) => !swept.has(p));
    for (const d of updates) swept.add(d.path);
    for (const d of updates) {
      if (d.mode === 'web-researched') totals.webResearched++;
      else totals.llmOnly++;
    }
    totals.words += result.wordsAdded ?? 0;
    totals.sections += result.sectionsAdded ?? 0;
    totals.sources += result.sourcesCited ?? 0;

    const elapsed = ((Date.now() - started) / 1000).toFixed(0);
    console.log(
      `[sweep] run #${runs}: ok=${result.ok} docs=${result.docsRefreshed} newDocs=${freshPaths.length} | corpus totals: ${swept.size} upgraded, +${totals.words} words, ${totals.sources} sources | ${elapsed}s${result.error ? ' | err=' + String(result.error).slice(0, 120) : ''}`,
    );

    if (freshPaths.length === 0 || result.ok !== true) {
      stalls++;
      if (stalls >= STALL_LIMIT) {
        console.log(`[sweep] Stopping: ${result.ok !== true ? 'run not ok (blocked/failed)' : 'no new documents selected — queue exhausted or cycling'}.`);
        break;
      }
    } else {
      stalls = 0;
    }
    await new Promise((r) => setTimeout(r, 1500));
  }

  const secs = Math.round((Date.now() - started) / 1000);
  console.log(
    `\n[sweep] DONE — ${runs} steward run(s) in ${secs}s | ${swept.size} unique documents upgraded this session | corpus-wide steward-stamped docs: ${readDocStateCount()} | +${totals.words} words | +${totals.sections} sections | ${totals.sources} sources cited | ${totals.webResearched} web-researched, ${totals.llmOnly} LLM-only.`,
  );
  console.log('[sweep] The daily auto-pilot cycle continues automatically (next scheduled run per steward state).');
}

main().catch((err) => {
  console.error('[sweep] Unhandled error:', err);
  process.exit(1);
});
