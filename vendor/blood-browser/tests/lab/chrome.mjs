#!/usr/bin/env node
// Saves what Chrome makes of each corpus page: ref.png, ref.html, ref.txt and ref.json (rectangles,
// console, title). The cache key is the page's content, viewport, Chrome's version, the fonts and
// this file's format number, so nothing is rendered twice and nothing stale is reused.
//
//   node tests/lab/chrome.mjs [--only substring] [--category c] [--shard i/n] [--jobs n] [--force]
//   node tests/lab/chrome.mjs --url http://... --out dir [--width 1280 --height 800] [--full]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Browser, load, STOP, RECTS, withTimeout } from './cdp.mjs';
import { args, at, cores, fontHash, mkdir, pool, sha, writeFile, writeJson, shard } from './util.mjs';


const FORMAT = 7; // monospace is Chrome's own default: a full capture undid an override after the boxes were measured
const FULL_FORMAT = 9; // measure both full-page axes; no relayout for viewport-sized shots
export const MAX_FULL = 5000;

// Only trim a candidate on axes that Chrome's reference limits cut.
// A different page size inside those limits is a failure, not a crop.
export function fullCrop(p, scroll) {
  if (p.shot !== 'full') return null;
  const w = Math.max(MAX_FULL, p.width), h = Math.max(MAX_FULL, p.height);
  if (scroll[0] <= w && scroll[1] <= h) return null;
  return [scroll[0] > w ? w : Infinity, scroll[1] > h ? h : Infinity];
}

export function refDir(p, chrome, fonts) {
  return at('refs', sha([p.shot === 'full' ? FULL_FORMAT : FORMAT, p.id, p.hash, p.width, p.height, p.shot, p.wait || '', p.dark ? 'dark' : '', chrome, fonts].join('\n')).slice(0, 24));
}

export async function capture(browser, url, p) {
  const page = await browser.page(p);
  try {
    const r = await load(page, url, p);
    if (p.damage) await page.eval("document.body.innerHTML='<h1>Damaged</h1>';document.body.style.background='magenta';document.title='Damaged'");
    await page.eval(STOP).catch(() => {});
    const info = JSON.parse(await page.eval(`JSON.stringify({x:scrollX,y:scrollY,rootWidth:document.scrollingElement?.scrollWidth,title:document.title,html:document.documentElement?document.documentElement.outerHTML:'',text:document.body?document.body.innerText||'':'',mode:document.compatMode,url:location.href,sw:Math.max(document.documentElement.scrollWidth,document.body?document.body.scrollWidth:0),sh:Math.max(document.documentElement.scrollHeight,document.compatMode==='BackCompat'&&document.body?document.body.scrollHeight:0)})`));
    const rects = JSON.parse(await page.eval(RECTS));
    let clip;
    // On Chrome 151 captureBeyondViewport can shift right-aligned RTL
    // content off the image even when clip equals the viewport. Don't
    // invoke it when the requested rectangle is already on screen.
    if (p.shot === 'full') {
      // A scroller inside the body needn't enlarge the document itself.
      // Measure the root, leaving CSS media queries at the original size.
      const width = Math.max(p.width, Math.min(info.rootWidth ?? info.sw, MAX_FULL));
      const height = Math.max(p.height, Math.min(info.sh, MAX_FULL));
      if (width > p.width || height > p.height || info.x !== 0 || info.y !== 0) {
        clip = { x: 0, y: 0, width, height, scale: 1 };
      }
    }
    const { data } = await withTimeout(page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: !!clip, clip }), 30000, 'screenshot');
    return { png: Buffer.from(data, 'base64'), html: info.html, text: info.text, meta: { title: info.title, mode: info.mode, url: info.url, scroll: [info.sw, info.sh], loadMs: Math.round(r.loadMs), settled: r.settled, loaded: r.loaded, console: r.log.slice(0, 200), errors: r.errors.slice(0, 50), rects } };
  } finally { await page.close(); }
}

export function save(dir, c) {
  mkdir(dir);
  writeFile(path.join(dir, 'ref.png'), c.png); writeFile(path.join(dir, 'ref.html'), c.html); writeFile(path.join(dir, 'ref.txt'), c.text);
  writeFile(path.join(dir, 'ref.json'), JSON.stringify(c.meta));
}

/** Chromes that restart themselves every so often and after a failure. */
export class Pool {
  constructor(o = {}) { this.o = o; this.slots = []; }
  async use(slot, work) {
    for (let attempt = 0; ; attempt++) {
      let s = this.slots[slot];
      if (!s || s.used >= 150 || s.b.conn.closed) { if (s) await s.b.close(); s = this.slots[slot] = { b: await Browser.launch(this.o), used: 0 }; }
      s.used++;
      try { return await work(s.b); } catch (e) { await s.b.close(); this.slots[slot] = null; if (attempt >= 1) throw e; }
    }
  }
  async close() { await Promise.all(this.slots.filter(Boolean).map((s) => s.b.close())); this.slots = []; }
}

/** Makes the missing references for `pages`, which must be served at `base`. Returns how many it made. */
export async function references(pages, base, { jobs = cores, force = false, log = true } = {}) {
  const probe = await Browser.launch(); const chrome = probe.version; await probe.close();
  const fonts = fontHash(), todo = pages.filter((p) => {
    const dir = refDir(p, chrome, fonts);
    return force || ['ref.json','ref.html','ref.txt','ref.png'].some(name => !fs.existsSync(path.join(dir,name)));
  });
  const chromes = new Pool(), failed = []; let n = 0; const t0 = Date.now();
  await pool(todo, jobs, async (p, _i, slot) => {
    try {
      const result = await chromes.use(slot, (b) => withTimeout(capture(b, base(p), p), 90000, p.id));
      if (!result.meta.loaded || !result.meta.settled) throw Error('reference did not settle');
      save(refDir(p, chrome, fonts), result);
    }
    catch (e) { failed.push({ id: p.id, error: String(e.message || e) }); }
    if (log && ++n % 100 === 0) console.error(`references ${n}/${todo.length} ${Math.round((Date.now() - t0) / 1000)}s`);
  });
  await chromes.close();
  return { chrome, fonts, made: todo.length - failed.length, cached: pages.length - todo.length, failed };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const a = args(undefined, ['force', 'full', 'dark']);
  if (a.url) {
    const b = await Browser.launch({ offline: !a.online });
    try {
      const c = await withTimeout(capture(b, a.url, { width: +(a.width || 1280), height: +(a.height || 800), shot: a.full ? 'full' : 'viewport', dark: !!a.dark }), 90000, a.url);
      save(a.out || '.', c); console.log(JSON.stringify({ title: c.meta.title, errors: c.meta.errors, console: c.meta.console }, null, 1));
    } finally { await b.close(); }
  } else {
    const { corpus } = await import('../corpus/corpus.mjs'); const { serve } = await import('./server.mjs');
    const all = corpus(a);
    if (!all.length) throw Error('No matching pages');
    const pages = shard(all, a.shard), s = await serve();
    const r = await references(pages, (p) => s.url(p), { jobs: +(a.jobs || cores), force: !!a.force });
    await s.close(); writeJson(at('refs', 'last.json'), r);
    console.log(`Chrome ${r.chrome}, fonts ${r.fonts}: ${r.made} made, ${r.cached} already there, ${r.failed.length} failed`);
    for (const f of r.failed) console.log(`  ${f.id}: ${f.error}`);
    process.exit(r.failed.length ? 1 : 0);
  }
}
