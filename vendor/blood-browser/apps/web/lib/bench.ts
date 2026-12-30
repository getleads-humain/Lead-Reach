import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * The final comparison, read from bench/results/final. Up to four finished runs can be in it, each in the
 * directory of its own that bench/ wrote:
 *
 *   demo/raw.jsonl               bench/demo.sh     a public crawl and Puppeteer script, against headless Chromium
 *   pages/*.jsonl, meta.json     Markdown and HTML from recorded real pages, which aren't in this repository
 *   speed/totals.json            recorded real pages one by one, likewise
 *   full/raw.jsonl, gates.json   bench/final.sh    our own test pages, against headless Chromium
 *
 * Only headless Chromium (chrome-headless-shell) and Chrome with a window are compared. Other browsers in the raw
 * files are left out here; the full run's "chrome" was Chrome with --headless, not a window, so it's left out too.
 *
 * Nothing there: no section. Something there that isn't a clean, finished run: no build. Every number and every
 * wait condition comes from these files, whoever wins, and a browser that failed a task is shown as having failed.
 */
export interface Value { name: string; ours: boolean; wait: string; value: number | null; note?: string }
export interface Measure { title: string; note: string; unit: string; values: Value[] }
export interface Group { id: string; title: string; text: string; machine: string; measures: Measure[] }
export interface Bench { rivals: string; groups: Group[]; sample: boolean }

const names = { blood: 'Blood Browser', shell: 'Headless Chromium', chrome: 'Chrome with a window' } as const;
type Engine = keyof typeof names;
/** The most processor time the machine may have lost to others: the bench's own limit. */
const STEAL = 0.01;

function measurement(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('missing measurement');
  return value;
}

function median(values: number[]): number {
  if (!values.length || !values.every(Number.isFinite)) throw new Error('missing measurement');
  const sorted = [...values].sort((x, y) => x - y), i = (sorted.length - 1) / 2;
  return (sorted[Math.floor(i)] + sorted[Math.ceil(i)]) / 2;
}
const read = <T,>(file: string) => JSON.parse(readFileSync(file, 'utf8')) as T;
const lines = <T,>(file: string) => readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as T);
const machine = (m: { cpu: string; cores: number; date: string; commit: string }) => `${m.cores} cores of an ${m.cpu}, ${m.date.slice(0, 10)}, revision ${m.commit.slice(0, 8)}`;

/** A wait condition as the bench names it, in words. One it doesn't know is shown as it is. */
export function wait(rule: string): string {
  const quiet = '500 ms without requests, then fonts and two frames';
  const known: [RegExp, (m: RegExpExecArray) => string][] = [
    [/^load$/, () => 'the load event'],
    [/^default \(settled\)$/, () => 'the page to settle, its default'],
    [/^load \(finished\)$/, () => 'the load event, when the page is already complete'],
    [/^quiet 500 ms \+ fonts \+ 2 frames$/, () => quiet],
    [/^load \(finished\) (\d+); quiet 500 ms \+ fonts \+ 2 frames (\d+)$/, (m) => `the load event on ${m[1]} pages already complete by then, ${quiet} on ${m[2]}`],
  ];
  for (const [re, say] of known) { const m = re.exec(rule); if (m) return `Waits for ${say(m)}`; }
  return `Wait condition: ${rule}`;
}

/** Long times in seconds, so that no bar needs a five-figure label. */
function measure(title: string, note: string, unit: string, values: Value[]): Measure {
  const top = Math.max(...values.map((v) => v.value ?? 0));
  if (unit !== 'ms' || top < 10_000) return { title, note, unit, values };
  return { title, note, unit: 's', values: values.map((v) => ({ ...v, value: v.value === null ? null : v.value / 1000 })) };
}

// Both runners number repetitions from zero. A duplicate can hide a missing round.
function completeRounds(indices: number[], count: number): boolean {
  return count > 0 && indices.length === count && new Set(indices).size === count &&
    indices.every((i) => Number.isInteger(i) && i >= 0 && i < count);
}

// A public crawl and Puppeteer script. Their clients are used unmodified, so their waits belong to that revision of them.
const DEMO = 'eabe73fa9cf795cf48d8faaacc849489fd5bbe6e';
interface DemoMeta { date: string; commit: string; dirty: boolean; smoke: boolean; demo: string; cpu: string; cores: number; tasks: [string, number][]; sample?: boolean }
interface DemoRow { kind: string; count: number; name: string; round: number; ok: boolean; discard: boolean; reason?: string; ms: number; duration: number; cpuSec: number; pssMiB: number; end?: string }

function demo(dir: string): Group {
  const engines: Engine[] = ['blood', 'shell'];
  const [meta, ...rest] = lines<DemoMeta & DemoRow>(path.join(dir, 'raw.jsonl')), rows = rest.filter((r) => r.kind && (engines as string[]).includes(r.name));
  if (!rest.at(-1)?.end || meta.smoke || meta.dirty || rows.some((r) => r.discard || r.reason === 'busy')) throw new Error(`${dir} isn't a finished run on an idle machine`);
  if (meta.demo !== DEMO) throw new Error(`${dir} used another revision of the demo: check what its clients wait for`);
  const task = (title: string, note: string, unit: string, kind: string, rule: string, pick: (r: DemoRow) => number): Measure[] => {
    const count = Math.max(0, ...meta.tasks.filter((t) => t[0] === kind).map((t) => t[1]));
    if (!count) return [];
    return [measure(title.replace('#', String(count)), note, unit, engines.map((name) => {
      const mine = rows.filter((r) => r.kind === kind && r.count === count && r.name === name), good = mine.filter((r) => r.ok);
      if (!completeRounds(mine.map((r) => r.round), 3)) throw new Error(`${dir}: ${kind} is incomplete for ${name}`);
      const all = good.length === mine.length;
      return { name: names[name], ours: name === 'blood', wait: rule, value: all ? median(good.map(pick)) : null, ...(!all && { note: `Finished ${good.length} of ${mine.length} rounds, so no figure` }) };
    }))];
  };
  const link = 'Waits for the first link on each page', shop = 'Waits for load, then the price and the reviews';
  return {
    id: 'demo', title: 'A crawl and a Puppeteer script', machine: machine(meta),
    text: 'Public scripts, unchanged, against the same local site. Medians of three rounds, each in a fresh browser.',
    measures: [
      ...task('A crawl of # pages', 'One page at a time. Less is better.', 'ms', 'crawl', link, (r) => r.ms),
      ...task('Memory for the crawl', 'The most the whole process tree used.', 'MiB', 'crawl', link, (r) => r.pssMiB),
      ...task('Processor time for the crawl', 'Over all cores.', 'ms', 'crawl', link, (r) => measurement(r.cpuSec) * 1000),
      ...task('A Puppeteer script, run # times', 'Time for one run: open a shop page and read it.', 'ms', 'automation', shop, (r) => measurement(r.duration) / measurement(r.count)),
    ],
  };
}

// Every recorded page once per round (three times without scripts), many at once, in browsers that are already running.
interface PagesMeta { date: string; commit: string; cpu: string; cores: number; browserCores: number; pages: number; steal: { scripts: number; noscripts: number; html?: number }; sample?: boolean }
interface PagesRow { browser: string; what?: string; wait: string; jobs: number; pages: number; failed: number; pps: number; cpuPerPage: number; peakMB: number }

function pages(dir: string): Group {
  const meta = read<PagesMeta>(path.join(dir, 'meta.json')), out: Measure[] = [];
  const add = (file: 'scripts' | 'noscripts' | 'html', which: [string, string, string, (r: PagesRow) => number][]) => {
    const rows = lines<PagesRow>(path.join(dir, `${file}.jsonl`)), steal = meta.steal[file];
    if (steal === undefined || !(steal <= STEAL) || rows.some((r) => r.wait !== 'load' || (file === 'html') !== (r.what === 'html') || r.pages % meta.pages)) throw new Error(`${dir}/${file} isn't a finished run on an idle machine`);
    for (const [title, note, unit, pick] of which) out.push(measure(title, note, unit, (['blood', 'shell'] as const).map((e) => {
      const mine = rows.filter((r) => r.browser === (e === 'blood' ? 'blood-browser' : 'chromium-images-off')), failed = Math.max(...mine.map((r) => r.failed));
      if (mine.length !== 3) throw new Error(`${dir}/${file} is incomplete for ${names[e]}`);
      return { name: names[e], ours: e === 'blood', wait: wait('load'), value: median(mine.map(pick)), ...(failed && { note: `Up to ${failed} of ${mine[0].pages} pages failed in a round` }) };
    })));
  };
  add('scripts', [['Pages a second', 'The pages’ own scripts run. More is better.', 'pages', (r) => r.pps], ['Processor time for a page', 'Less is better.', 'ms', (r) => measurement(r.cpuPerPage) * 1000], ['Memory with eight pages at once', 'The most the whole process tree used.', 'MB', (r) => r.peakMB]]);
  add('noscripts', [['Pages a second without scripts', 'Scripts are off in both browsers.', 'pages', (r) => r.pps]]);
  if (meta.steal.html !== undefined) add('html', [['Pages a second to HTML', 'Both hand over the HTML, scripts run. Another machine of this size, slower at the time.', 'pages', (r) => r.pps]]);
  return {
    id: 'pages', title: 'Real pages to Markdown and HTML', machine: machine(meta),
    text: `${meta.pages} pages of the live web, recorded once and replayed offline. Eight at a time on ${meta.browserCores} cores, each in a fresh context, in a browser that is already running. Medians of three rounds. For Markdown, Blood Browser writes it and Chromium only hands over its HTML, so Chromium has less to do. It loads no pictures. Our goal was ten times its pages a second.`,
  measures: out };
}

// Recorded real pages. Every spread is [median, 10th percentile, 90th percentile, highest].
interface Side { ms: number[]; cpu: number[]; pss: number[]; errors: number; wrong: number }
interface Pair { attempts: number; paired: number; blood: Side; shell: Side }
interface Sweep { invalid: number; saturated: boolean; blood: { pps: number[] }; shell: { pps: number[] } }
interface Cell { policy: string; op: string; waits: { blood: string; shell: string }; mixWaits?: { blood: string; shell: string }; mix?: number; single: { cold?: Pair; warm?: Pair }; sweep?: Sweep }
interface Totals {
  meta: { source: string; date: string; commit: string; dirty: boolean; cpu: string; cores: number; selected: number; sample?: boolean };
  complete?: boolean; discard: boolean; scoreMiss?: boolean; windows: { name: string; rejected?: string }[]; cells: Cell[];
}

function speed(dir: string): Group {
  const t = read<Totals>(path.join(dir, 'totals.json')), out: Measure[] = [];
  if (!t.complete || t.discard || t.scoreMiss || t.meta.dirty || t.meta.source !== 'Production training replay' || t.windows.some((w) => w.rejected)) throw new Error(`${dir} isn't a finished, uncontended run of the recorded pages`);
  const right = (s: Side, tried: number) => `${tried - s.errors - s.wrong} of ${tried} pages right`;
  const cell = t.cells.find((c) => c.policy === 'default' && c.op === 'screenshot');
  const pair = (title: string, note: string, unit: string, p: Pair | undefined, pick: (s: Side) => number[]) => {
    if (!cell || !p?.paired) return;
    out.push(measure(title, note, unit, (['blood', 'shell'] as const).map((e) => ({ name: names[e], ours: e === 'blood', wait: wait(cell.waits[e]), value: pick(p[e])[0], note: right(p[e], p.attempts) }))));
  };
  pair('A page to a picture, cold', 'A new process for every page. Less is better.', 'ms', cell?.single.cold, (s) => s.ms);
  pair('Memory for that page', 'The most the whole process tree used.', 'MiB', cell?.single.cold, (s) => s.pss);
  pair('A page to a picture, warm', 'In a browser that is already running.', 'ms', cell?.single.warm, (s) => s.ms);
  if (cell?.sweep && !cell.sweep.invalid) {
    const s = cell.sweep, w = cell.mixWaits ?? cell.waits;
    out.push(measure('Pages a second', `${s.saturated ? 'With every core busy' : 'Many at once, though not every core was busy'}. More is better.`, 'pages', (['blood', 'shell'] as const).map((e) => ({ name: names[e], ours: e === 'blood', wait: wait(w[e]), value: s[e].pps[0] }))));
  }
  return { id: 'speed', title: 'Recorded real pages', machine: machine(t.meta), measures: out, text: `${t.meta.selected} pages of the live web, recorded once and replayed offline to each browser. Medians over the pages that both browsers of a pair got right.` };
}

// Our own test pages. Gates decide which of them count: only those that look the same in every browser.
interface FullMeta { quick: boolean; mode: string; date: string; commit: string; dirty: boolean; cpu: string; cores: number; reps: number; wait: string; sample?: boolean }
interface FullRow { i?: number; cell?: string; name?: Engine; ms?: number; perPageCpuSec?: number; pssMiB?: number; end?: string; steal?: number }

function full(dir: string): Group {
  const [first, ...rows] = lines<FullMeta & FullRow>(path.join(dir, 'raw.jsonl')), meta: FullMeta = first, end = rows.at(-1);
  const gates = read<{ id: string; pass: boolean }[]>(path.join(dir, 'gates.json')).filter((g) => g.id.includes('/'));
  if (meta.quick || meta.dirty || !end?.end || end.steal === undefined || end.steal > STEAL) throw new Error(`${dir} isn't a finished full run on an idle machine`);
  if (!meta.wait) throw new Error(`${dir}: what did the browsers wait for?`);
  const task = (title: string, note: string, unit: string, cells: string[], pick: (r: FullRow) => number | undefined): Measure[] => {
    if (!cells.length) return [];
    return [measure(title, note, unit, (['blood', 'shell'] as const).map((name) => ({
      name: names[name], ours: name === 'blood', wait: wait(meta.wait),
      // Every page counts the same: the median of its repetitions, then the median over pages.
      value: median(cells.map((cell) => {
        const runs = rows.filter((r) => r.cell === cell && r.name === name);
        const seen = runs.map(pick);
        if (!completeRounds(runs.map((r) => r.i ?? NaN), meta.reps) || seen.some((v) => typeof v !== 'number')) throw new Error(`${dir}: ${cell} is incomplete for ${name}`);
        return median(seen as number[]);
      })),
    })))];
  };
  const shots = [...new Set(rows.map((r) => r.cell))].filter((c): c is string => !!c && c.startsWith('screenshot ') && c.includes('/'));
  const cold = rows.some((r) => r.cell === 'cold small') ? ['cold small'] : [];
  return {
    id: 'full', title: 'Our test pages', machine: machine(meta),
    text: `Medians of ${meta.reps} runs on the same local pages. ${gates.filter((g) => g.pass).length} of ${gates.length} looked the same in each browser and were timed; the rest were left out.`,
    measures: [
      ...task('From start to picture', 'A new process and one small page.', 'ms', cold, (r) => r.ms),
      ...task('Memory', 'The most the whole process tree used for that page.', 'MiB', cold, (r) => r.pssMiB),
      ...task('Processor time', 'For that page, over all cores.', 'ms', cold, (r) => measurement(r.perPageCpuSec) * 1000),
      ...task('A picture, once running', `Median over ${shots.length} test pages.`, 'ms', shots, (r) => r.ms),
    ],
  };
}

export function bench(dir = process.env.BENCH_DIR ?? path.join(process.cwd(), '../../bench/results/final')): Bench | null {
  const parts = ([['demo', 'raw.jsonl', demo], ['pages', 'meta.json', pages], ['speed', 'totals.json', speed], ['full', 'raw.jsonl', full]] as const).filter(([sub, file]) => existsSync(path.join(dir, sub, file)));
  if (!parts.length) {
    if (existsSync(dir)) throw new Error(`${dir} has no demo, pages, speed or full run in it`);
    return null;
  }
  // Made-up figures, for designing the section and testing this file, can't be published by accident.
  const sample = parts.some(([sub, file]) => {
    const source = readFileSync(path.join(dir, sub, file), 'utf8').trimStart();
    const header = JSON.parse(file === 'raw.jsonl' ? source.split('\n', 1)[0] : source);
    return (sub === 'speed' ? header.meta : header).sample === true;
  });
  if (sample && process.env.BENCH_SAMPLE !== '1') throw new Error(`${dir} holds sample figures`);
  const groups = parts.map(([sub, , make]) => make(path.join(dir, sub)));
  const used = new Set(groups.flatMap((g) => g.measures.flatMap((m) => m.values.map((v) => v.name))));
  return { groups, sample, rivals: used.has(names.chrome) ? 'against headless Chromium and Chrome.' : 'against headless Chromium.' };
}
