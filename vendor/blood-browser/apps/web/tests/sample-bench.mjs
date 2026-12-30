// Made-up figures in the bench's own formats, for tests/bench.test.mjs and for looking at the comparison section:
//   node tests/sample-bench.mjs /tmp/sample && BENCH_SAMPLE=1 BENCH_DIR=/tmp/sample npm run dev
// They carry "sample": true, which an ordinary build refuses.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const about = { sample: true, date: '2026-01-01T00:00:00Z', commit: '0123456789abcdef', dirty: false, cpu: 'Example Processor', cores: 16 };
const put = (dir, file, text) => { mkdirSync(dir, { recursive: true }); writeFileSync(path.join(dir, file), text); };
const jsonl = (rows) => rows.map((r) => JSON.stringify(r)).join('\n') + '\n';

export function demo(dir, { meta = {}, row = (r) => r, end = true } = {}) {
  const rows = [['automation', 3], ['automation', 100], ['crawl', 933]].flatMap(([kind, count]) => [0, 1, 2].flatMap((round) => ['blood', 'shell', 'other'].map((name, j) =>
    row({ kind, count, name, round, ok: true, discard: false, ms: count * (20 + 15 * j) + round, duration: count * (15 + 10 * j) + round, cpuSec: count * (0.01 + 0.02 * j), pssMiB: 30 * (1 + 3 * j) + round }))));
  put(path.join(dir, 'demo'), 'raw.jsonl', jsonl([{ ...about, smoke: false, demo: 'eabe73fa9cf795cf48d8faaacc849489fd5bbe6e', tasks: [['automation', 3], ['automation', 100], ['crawl', 933]], ...meta }, ...rows, ...(end ? [{ end: 'now' }] : [])]));
  return dir;
}
export function pages(dir, { steal = 0.001, rounds = 3, html, what = 'html' } = {}) {
  const rows = (n) => Array.from({ length: rounds }, (_, i) => [['blood-browser', 20 * n, 0], ['chromium-images-off', 10, i % 2]].map(([browser, pps, failed]) => ({ browser, wait: 'load', jobs: 8, pages: 40, failed, pps: pps + (i - 1) * 3, cpuPerPage: 3 / pps, peakMB: 1000 + pps }))).flat();
  put(path.join(dir, 'pages'), 'meta.json', JSON.stringify({ ...about, browserCores: 12, pages: 40, steal: { scripts: steal, noscripts: steal, html } }));
  for (const [f, n] of [['scripts', 1], ['noscripts', 4]]) put(path.join(dir, 'pages'), f + '.jsonl', jsonl(rows(n)));
  if (html !== undefined) put(path.join(dir, 'pages'), 'html.jsonl', jsonl(rows(1).map((r) => ({ ...r, what }))));
  return dir;
}
export function speed(dir, change = {}) {
  const side = (k, wrong = 0) => ({ ms: [200 * k, 90 * k, 900 * k, 2000 * k], cpu: [0.2 * k, 0, 0, 0], pss: [60 * k, 0, 0, 0], errors: 0, wrong });
  const pair = (k) => ({ attempts: 32, paired: 30, blood: side(1, 2), shell: side(k) });
  const waits = { blood: 'default (settled)', shell: 'load (finished) 20; quiet 500 ms + fonts + 2 frames 12' };
  put(path.join(dir, 'speed'), 'totals.json', JSON.stringify({
    meta: { ...about, source: 'Production training replay', selected: 32 }, complete: true, discard: false, windows: [{ name: 'Blood / Chromium screenshot default' }],
    cells: [{ policy: 'default', op: 'screenshot', waits, mixWaits: waits, mix: 30, single: { cold: pair(4), warm: pair(2) }, sweep: { invalid: 0, saturated: true, blood: { pps: [90, 80, 95, 97] }, shell: { pps: [30, 28, 33, 35] } } }],
    ...change,
  }));
  return dir;
}
export function full(dir, { quick = false, steal = 0.001, drop, wait = 'load', row = (r) => r } = {}) {
  const rows = ['cold small', 'screenshot gen/a', 'screenshot gen/b'].flatMap((cell, k) => ['blood', 'shell', 'chrome'].flatMap((name, j) =>
    [1, 2, 9].map((v, i) => ({ cell, name, i, ms: v * (j + 1) + k, pssMiB: v, perPageCpuSec: v / 1000 })))).filter((r) => r.name !== drop).map(row);
  put(path.join(dir, 'full'), 'raw.jsonl', jsonl([{ ...about, quick, mode: '--full', reps: 3, wait }, ...rows, { end: 'now', steal }]));
  put(path.join(dir, 'full'), 'gates.json', JSON.stringify([{ id: 'small', pass: true }, { id: 'gen/a', pass: true }, { id: 'gen/b', pass: true }, { id: 'gen/c', pass: false }]));
  return dir;
}
if (process.argv[1] === new URL(import.meta.url).pathname) { const dir = process.argv[2]; if (!dir) throw Error('usage: sample-bench.mjs DIR'); full(speed(pages(demo(dir)))); }
