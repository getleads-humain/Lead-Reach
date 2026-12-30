// The comparison appears only for clean, finished runs, with every browser's wait beside its number.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { bench, wait } from '../lib/bench.ts';
import { demo, full, pages, speed } from './sample-bench.mjs';

process.env.BENCH_SAMPLE = '1';
const dir = () => mkdtempSync(path.join(tmpdir(), 'bench-'));
const values = (g, i) => g.measures[i].values.map((v) => v.value);

test('no result, no comparison; an empty directory is a mistake', () => {
  assert.equal(bench('/nowhere'), null);
  assert.throws(() => bench(dir()), /no demo, pages, speed or full run/);
});
test('sample figures never reach an ordinary build', () => {
  const d = full(dir());
  delete process.env.BENCH_SAMPLE;
  assert.throws(() => bench(d), /sample figures/);
  process.env.BENCH_SAMPLE = '1';
  assert.equal(bench(d).sample, true);
});
test('formatting sample metadata cannot make it publishable', () => {
  for (const [build, file] of [[pages, 'pages/meta.json'], [speed, 'speed/totals.json'], [demo, 'demo/raw.jsonl'], [full, 'full/raw.jsonl']]) {
    const d = build(dir()), f = path.join(d, file);
    writeFileSync(f, readFileSync(f, 'utf8').replace('"sample":true', '"sample" : true'));
    assert.equal(bench(d).sample, true);
    delete process.env.BENCH_SAMPLE;
    try { assert.throws(() => bench(d), /sample figures/); }
    finally { process.env.BENCH_SAMPLE = '1'; }
  }
});
test('test pages: medians per engine, then over pages', () => {
  const b = bench(full(dir())), g = b.groups[0];
  assert.equal(b.rivals, 'against headless Chromium.');
  assert.match(g.text, /2 of 3 looked the same/);
  assert.deepEqual(values(g, 0), [2, 4]);
  assert.deepEqual(values(g, 3), [3.5, 5.5]);
  assert.ok(g.measures.every((m) => m.values.every((v) => v.wait === 'Waits for the load event')));
});
test('quick, contended and incomplete runs are refused', () => {
  assert.throws(() => bench(full(dir(), { quick: true })), /finished full run/);
  assert.throws(() => bench(full(dir(), { steal: 0.02 })), /finished full run/);
  assert.throws(() => bench(full(dir(), { drop: 'shell' })), /incomplete for shell/);
  assert.throws(() => bench(full(dir(), { wait: '' })), /what did the browsers wait for/);
});
test('a duplicate or out-of-range round cannot stand in for a missing measurement', () => {
  for (const index of [0, 3]) {
    const d = demo(dir(), { row: (r) => r.name === 'shell' && r.kind === 'crawl' && r.round === 2 ? { ...r, round: index } : r });
    assert.throws(() => bench(d), /crawl is incomplete for shell/);
    const f = full(dir(), { row: (r) => r.name === 'blood' && r.cell === 'screenshot gen/a' && r.i === 2 ? { ...r, i: index } : r });
    assert.throws(() => bench(f), /screenshot gen\/a is incomplete for blood/);
  }
});
test('the public demo: Blood Browser and headless Chromium only, and a failure is shown, not dropped', () => {
  const b = bench(demo(dir(), { row: (r) => (r.name === 'shell' && r.kind === 'automation' && r.round === 1 ? { ...r, ok: false, reason: 'client failed' } : r) })), g = b.groups[0];
  assert.equal(b.rivals, 'against headless Chromium.');
  assert.ok(g.measures.every((m) => m.values.length === 2));
  assert.deepEqual(g.measures.map((m) => [m.title, m.unit]), [['A crawl of 933 pages', 's'], ['Memory for the crawl', 'MiB'], ['Processor time for the crawl', 's'], ['A Puppeteer script, run 100 times', 'ms']]);
  assert.deepEqual(values(g, 1), [31, 121]);
  assert.equal(g.measures[3].values[1].value, null);
  assert.match(g.measures[3].values[1].note, /2 of 3 rounds/);
});
test('the demo is refused when contended, unfinished or of another revision', () => {
  assert.throws(() => bench(demo(dir(), { row: (r) => ({ ...r, discard: r.round === 2 }) })), /idle machine/);
  assert.throws(() => bench(demo(dir(), { end: false })), /finished run/);
  assert.throws(() => bench(demo(dir(), { meta: { demo: 'x' } })), /another revision/);
});
test('recorded pages: each browser says what it waited for and how many pages it got right', () => {
  const g = bench(speed(dir())).groups[0], [blood, shell] = g.measures[0].values;
  assert.equal(blood.wait, 'Waits for the page to settle, its default');
  assert.match(shell.wait, /load event on 20 pages .* on 12$/);
  assert.deepEqual([blood.note, shell.note], ['30 of 32 pages right', '32 of 32 pages right']);
  assert.ok(g.measures.every((m) => m.values.every((v) => ['Blood Browser', 'Headless Chromium'].includes(v.name))));
});
test('recorded pages are refused when discarded, generated or below the content gate', () => {
  for (const bad of [{ discard: true }, { complete: false }, { scoreMiss: true }, { windows: [{ name: 'a', rejected: 'steal' }] }]) assert.throws(() => bench(speed(dir(), bad)), /uncontended run/);
});
test('Markdown a second: medians of three rounds, and failed pages are said', () => {
  const g = bench(pages(dir())).groups[0];
  assert.deepEqual(g.measures.map((m) => [m.title, m.unit]), [['Pages a second', 'pages'], ['Processor time for a page', 'ms'], ['Memory with eight pages at once', 'MB'], ['Pages a second without scripts', 'pages']]);
  assert.deepEqual(values(g, 0), [20, 10]);
  assert.deepEqual(g.measures[0].values.map((v) => v.note), [undefined, 'Up to 1 of 40 pages failed in a round']);
  assert.throws(() => bench(pages(dir(), { steal: 0.02 })), /idle machine/);
  assert.throws(() => bench(pages(dir(), { rounds: 2 })), /incomplete/);
});
test('HTML a second appears once it was measured, and only from an undisturbed run of its own', () => {
  const last = bench(pages(dir(), { html: 0.005 })).groups[0].measures.at(-1);
  assert.equal(last.title, 'Pages a second to HTML');
  assert.deepEqual(last.values.map((v) => v.value), [20, 10]);
  assert.throws(() => bench(pages(dir(), { html: 0.02 })), /idle machine/);
  assert.throws(() => bench(pages(dir(), { html: 0.005, what: 'markdown' })), /idle machine/);
});
test('an unknown wait is shown as it is', () => assert.equal(wait('stable for 2 s'), 'Wait condition: stable for 2 s'));
test('the page can carry all of it: nothing in it is undefined', () => {
  const b = bench(full(speed(pages(demo(dir())))));
  assert.deepEqual(b.groups.map((g) => g.id), ['demo', 'pages', 'speed', 'full']);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(b)), b);
});

test('a missing sample cannot be hidden by the other rounds in a median', () => {
  const missingCpu = full(dir(), { row: (r) => r.cell === 'cold small' && r.name === 'blood' && r.i === 0 ? { ...r, perPageCpuSec: undefined } : r });
  assert.throws(() => bench(missingCpu), /missing measurement/);
  const missingTime = demo(dir(), { row: (r) => r.kind === 'crawl' && r.name === 'shell' && r.round === 0 ? { ...r, ms: null } : r });
  assert.throws(() => bench(missingTime), /missing measurement/);
});

for (const [fixture, file, select, field] of [
  [demo, 'demo/raw.jsonl', (r) => r.kind === 'crawl', 'cpuSec'],
  [demo, 'demo/raw.jsonl', (r) => r.kind === 'automation' && r.count === 100, 'duration'],
  [pages, 'pages/scripts.jsonl', (r) => r.browser === 'blood-browser', 'cpuPerPage'],
  [full, 'full/raw.jsonl', (r) => r.cell === 'cold small', 'perPageCpuSec'],
]) {
  test(`${file} rejects invalid ${field} before conversion`, () => {
    const d = fixture(dir()), raw = path.join(d, file);
    const rows = readFileSync(raw, 'utf8').trim().split('\n');
    const index = rows.findIndex((line) => select(JSON.parse(line)));
    const sample = JSON.parse(rows[index]);
    // Use a literal exponent because JSON.stringify would turn Infinity into null.
    for (const token of ['null', '"1"', '1e999']) {
      rows[index] = JSON.stringify({ ...sample, [field]: 'INVALID' }).replace('"INVALID"', token);
      writeFileSync(raw, rows.join('\n') + '\n');
      assert.throws(() => bench(d), /missing measurement/, `${field} accepted ${token}`);
    }
  });
}
