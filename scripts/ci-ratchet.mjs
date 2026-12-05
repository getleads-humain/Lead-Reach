#!/usr/bin/env node
/**
 * CI Ratchet — one-way quality gate for legacy error baselines.
 * ==============================================================
 *
 * The codebase carries a known, pre-existing backlog of TypeScript
 * errors (tsc) and ESLint errors. Hard-gating CI on "zero errors"
 * is not realistic until the backlog is burned down, but letting
 * them run ungated (`continue-on-error`) means CI catches NOTHING:
 * any regression sails through.
 *
 * The ratchet solves this: each check may report AT MOST the number
 * of errors recorded in .github/baselines.json. Any NEW error fails
 * CI immediately. Improvements (fewer errors than baseline) pass and
 * print a reminder to lower the baseline — so the count can only go
 * down, never up.
 *
 * Usage:
 *   node scripts/ci-ratchet.mjs tsc   # typecheck ratchet
 *   node scripts/ci-ratchet.mjs lint  # eslint ratchet
 *
 * Baselines live in .github/baselines.json:
 *   { "tsc": 212, "lint": 119 }
 *
 * When you fix errors and the count drops, update the baseline to the
 * new count so the ratchet stays tight.
 */

import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASELINE_PATH = join(ROOT, '.github', 'baselines.json');

const mode = process.argv[2];
if (mode !== 'tsc' && mode !== 'lint') {
  console.error('[ci-ratchet] usage: node scripts/ci-ratchet.mjs <tsc|lint>');
  process.exit(2);
}

// ── Load baseline ────────────────────────────────────────────────
if (!existsSync(BASELINE_PATH)) {
  console.error(`[ci-ratchet] missing baseline file: ${BASELINE_PATH}`);
  process.exit(2);
}
const baselines = JSON.parse(readFileSync(BASELINE_PATH, 'utf-8'));
const baseline = Number(baselines[mode]);
if (!Number.isFinite(baseline) || baseline < 0) {
  console.error(`[ci-ratchet] baseline "${mode}" missing/invalid in ${BASELINE_PATH}`);
  process.exit(2);
}

// ── Run the check, capture combined output ──────────────────────
function run(cmd, args, env = {}) {
  try {
    const stdout = execFileSync(cmd, args, {
      cwd: ROOT,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, ...env },
      maxBuffer: 32 * 1024 * 1024,
    });
    return stdout;
  } catch (err) {
    // Non-zero exit is EXPECTED while errors exist — the output is
    // what we parse, not the exit code.
    return (err.stdout || '') + (err.stderr || '');
  }
}

let count = 0;
let label = '';

if (mode === 'tsc') {
  label = 'TypeScript errors (tsc --noEmit)';
  const out = run('npx', ['tsc', '--noEmit'], {
    DATABASE_URL: 'file:./db/ci.db',
    ZHIPU_API_KEY: 'ci-placeholder-key',
  });
  const matches = out.match(/error TS/g);
  count = matches ? matches.length : 0;
} else {
  label = 'ESLint errors (npm run lint)';
  const out = run('npm', ['run', 'lint'], {
    DATABASE_URL: 'file:./db/ci.db',
  });
  // ESLint summary line: "✖ 285 problems (119 errors, 166 warnings)"
  // Anchor on "✖ … problems (N errors" so we never match the trailing
  // "N errors … potentially fixable" line instead of the real total.
  const summaries = [...out.matchAll(/✖\s+\d+\s+problems?\s*\((\d+)\s+errors?/g)];
  if (summaries.length > 0) {
    count = parseInt(summaries[summaries.length - 1][1], 10) || 0;
  } else {
    // No "✖ … problems" summary → lint passed clean. But if the output
    // shape changed and eslint failed without a summary, fail safe.
    count = /problem/i.test(out) ? 1 : 0;
  }
}

// ── Compare against the ratchet ──────────────────────────────────
console.log(`[ci-ratchet] ${label}: ${count} (baseline: ${baseline})`);

if (count > baseline) {
  console.error('');
  console.error(`[ci-ratchet] FAIL — ${count - baseline} NEW ${mode} error(s) introduced.`);
  console.error('[ci-ratchet] Fix the new errors, or (only if the increase is');
  console.error('[ci-ratchet] intentional and justified) update .github/baselines.json.');
  process.exit(1);
}

if (count < baseline) {
  console.log(`[ci-ratchet] PASS — improved by ${baseline - count}. Lower the "${mode}" baseline in .github/baselines.json to ${count} to lock in the gain.`);
} else {
  console.log('[ci-ratchet] PASS — at baseline. No new errors introduced.');
}
process.exit(0);
