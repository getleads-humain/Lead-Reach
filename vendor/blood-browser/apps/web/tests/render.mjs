// Blood Browser must render this site as Chrome does. Uses the lab's Chrome, capture rules and scoring
// (tests/lab): 99% of pixels, 99% of text, 95% of boxes within 1 px, the same title and the same errors.
//   node tests/render.mjs --bin PATH [--pages /,/docs] [--widths 1440,390] [--themes light,dark]
//                         [--out DIR]   pictures: *.chrome.png, *.blood.png and *.diff.png
// Build the site first, and `npm ci` in tests/cdp for Playwright. Exits 1 if a page fails.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { Browser, load, RECTS, STOP } from '../../../tests/lab/cdp.mjs';
import { checkBinary, invoke, probe } from '../../../tests/lab/engine.mjs';
import { decode, encode } from '../../../tests/lab/png.mjs';
import { score, visual } from '../../../tests/lab/score.mjs';
import { args, freePort, pool, sleep } from '../../../tests/lab/util.mjs';
import { serve } from '../scripts/serve.mjs';

const { chromium } = createRequire(new URL('../../../tests/cdp/package.json', import.meta.url))('playwright-core');
const a = args();
checkBinary(a);
const list = (v, d) => String(v ?? d).split(',');
// Every kind of page: the landing page, the docs' front page, and up to eight more spread over the docs.
const docs = [...new Set([...readFileSync(new URL('../out/llms.txt', import.meta.url), 'utf8').matchAll(/\((\/docs\/[^)]+)\.md\)/g)].map((m) => m[1]))];
const some = docs.filter((_, i) => docs.length <= 8 || i % Math.ceil(docs.length / 8) === 0);
const cases = list(a.pages, ['/', '/docs', ...some].join()).flatMap((p) => list(a.widths, '1440,390').flatMap((w) => list(a.themes, 'light,dark').map((t) => ({
  p, id: `${p === '/' ? 'home' : p.slice(1).replaceAll('/', '-')}-${w}-${t}`, width: +w, height: +w > 700 ? 900 : 844, shot: 'full', dark: t === 'dark',
}))));

/**
 * Chrome takes one view at a time. With views of other widths beside it, its tall captures now and then come out shifted or half laid out,
 * differently each time (6 of 192), which no window shows. Alone it repeated all of 128 to the pixel.
 */
let turn = Promise.resolve();
const alone = (...a) => (turn = turn.catch(() => {}).then(() => chrome(...a)));

/** The whole page. Chrome repeats itself in captures taller than 8,192 px, so take it in slices. */
async function chrome(browser, url, c) {
  const page = await browser.page(c);
  try {
    const r = await load(page, url, c);
    await page.eval(STOP).catch(() => {});
    const { title, text, h } = JSON.parse(await page.eval('JSON.stringify({title:document.title,text:document.body.innerText,h:document.documentElement.scrollHeight})'));
    const rects = JSON.parse(await page.eval(RECTS));
    const height = Math.max(h, c.height), data = Buffer.alloc(c.width * height * 4);
    for (let y = 0; y < height; y += 4000) {
      const part = { x: 0, y, width: c.width, height: Math.min(4000, height - y), scale: 1 };
      const shot = decode(Buffer.from((await page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: part })).data, 'base64'));
      Buffer.from(shot.data).copy(data, y * c.width * 4);
    }
    return { png: encode({ w: c.width, h: height, data }), text, meta: { title, rects, errors: r.errors } };
  } finally { await page.close(); }
}

/** The lab's probe of the page in Blood Browser. */
async function measure(url, c) {
  const context = await blood.newContext({ viewport: { width: c.width, height: c.height }, colorScheme: c.dark ? 'dark' : 'light' });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    await page.goto(url);
    await page.waitForFunction(() => document.body.getBoundingClientRect() && document.fonts.status === 'loaded');
    await page.waitForTimeout(500);   // the lab's half second for scripts
    return JSON.parse(await page.evaluate(probe));
  } finally { await context.close(); }
}

/** What differs, in blood on a faded copy of Chrome's picture. */
function diff(ref, got) {
  const A = decode(ref), B = decode(got), out = Buffer.alloc(A.w * A.h * 4, 255);
  for (let y = 0; y < A.h; y++) for (let x = 0; x < A.w; x++) {
    const i = (y * A.w + x) * 4, j = (y * B.w + x) * 4;
    const off = y >= B.h || x >= B.w || [0, 1, 2].some((k) => Math.abs(A.data[i + k] - B.data[j + k]) > 40);
    for (let k = 0; k < 3; k++) out[i + k] = off ? [220, 31, 58][k] : 200 + A.data[i + k] * 0.2;
  }
  return encode({ w: A.w, h: A.h, data: out });
}

const site = await serve();
const browser = await Browser.launch();
const port = await freePort();
const server = spawn(a.bin, ['serve', '--cdp', '--port', String(port)], { stdio: 'ignore' });
process.once('exit', () => server.kill());
let blood;
for (let i = 0; !blood; i++) {
  try { blood = await chromium.connectOverCDP(`http://127.0.0.1:${port}`); } catch (e) { if (i > 50) throw e; await sleep(100); }
}
if (a.out) mkdirSync(a.out, { recursive: true });
let failed = 0;
await pool(cases, 4, async (c) => {
  const url = site.url + c.p;
  try {
    const ref = await alone(browser, url, c);
    // The picture comes from the command line. Text and boxes come over DevTools, once pictures and fonts are
    // in, as in the lab's Chrome: `eval` runs before either has loaded (docs/FAILURES.md).
    const shot = await invoke(a, { ...c, category: 'script' }, url);
    const value = await measure(url, c);
    const s = score(ref, { ...shot, ...value }, visual(ref.png, shot.png));
    if (!s.pass) failed++;
    const B = decode(shot.png), A = decode(ref.png), pct = (v) => (v === null ? 'none' : (v * 100).toFixed(2) + '%');
    console.log(`${s.pass ? 'pass' : 'FAIL'} ${c.id.padEnd(34)} pixels ${pct(s.visual)} text ${pct(s.text)} boxes ${pct(s.rects)}${A.h === B.h ? '' : ` height ${A.h} -> ${B.h}`}${s.checks.errors ? '' : ` errors ${JSON.stringify(shot.errors)}`} ${Math.round(shot.ms)} ms`);
    if (a.out) {
      writeFileSync(path.join(a.out, c.id + '.chrome.png'), ref.png);
      writeFileSync(path.join(a.out, c.id + '.blood.png'), shot.png);
      writeFileSync(path.join(a.out, c.id + '.diff.png'), diff(ref.png, shot.png));
      const boxes = new Map((value.rects ?? []).map((r) => [r[0], r.slice(1)]));
      writeFileSync(path.join(a.out, c.id + '.boxes.txt'), ref.meta.rects.filter(([p, ...r]) => !boxes.has(p) || r.some((v, k) => Math.abs(v - boxes.get(p)[k]) > 1)).map(([p, ...r]) => `${p}\n   chrome ${r}\n   blood  ${boxes.get(p) ?? 'missing'}`).join('\n'));
    }
  } catch (e) { failed++; console.log(`FAIL ${c.id} ${e.kind ?? ''} ${e.message}`); }
});
await browser.close();
await blood.close();
server.kill();
site.close();
console.log(`${cases.length - failed}/${cases.length} pages render as in Chrome`);
process.exit(failed ? 1 : 0);
