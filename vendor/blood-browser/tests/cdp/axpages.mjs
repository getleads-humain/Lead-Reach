#!/usr/bin/env node
// Compares whole accessibility trees of real pages, Chrome's and this browser's, line by line.
//   node tests/cdp/axpages.mjs BIN --root DIR --list FILE [--jobs 4] [--out FILE] [--show N]     pages of a directory tree, served from it
//   node tests/cdp/axpages.mjs BIN --serve [--out FILE]                                          pages listed in the JSON lines file $PROD_SERVE (key, url, proxy): a private recorded set, not included
//   ... --boxes: also compare the text of each line box. --quiet: totals only, for private pages.
// testharness.js is replaced by functions that do nothing, so that the pages stay as they are written.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright-core';

const arg = (n, d = '') => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; }, has = n => process.argv.includes('--' + n);
const short = o => o === undefined ? undefined : `${o.type}:${JSON.stringify(o.value)}`;
/** One line per node, indented, without the ids that differ between browsers. */
export async function tree(cdp) {
  const { nodes } = await cdp.send('Accessibility.getFullAXTree'), by = new Map(nodes.map(n => [n.nodeId, n])), out = [];
  const go = (n, depth) => {
    if (!n || depth > 900) return;
    if (n.role?.value === 'InlineTextBox' && !has('boxes')) return;
    const props = (n.properties ?? []).map(p => `${p.name}=${short(p.value)}${p.value.relatedNodes ? '~' + p.value.relatedNodes.map(r => r.idref ?? '').join() : ''}`).join(' ');
    out.push('  '.repeat(depth) + [n.ignored ? `ignored(${(n.ignoredReasons ?? []).map(r => r.name).join()})` : '', short(n.role), short(n.name), n.description && 'description=' + short(n.description), n.value && 'value=' + short(n.value), props].filter(Boolean).join(' '));
    for (const k of n.childIds) go(by.get(k), depth + 1);
  };
  go(nodes[0], 0);
  return out;
}
/** Lines both have, in order: [ours?, chrome?, line]. */
export function diff(a, b) {
  let i = 0, j = 0, tail = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  while (tail < a.length - i && tail < b.length - i && a.at(-1 - tail) === b.at(-1 - tail)) tail++;
  const x = a.slice(i, a.length - tail), y = b.slice(i, b.length - tail), out = [];
  if (x.length * y.length > 3e7) return { same: i + tail, out: [...x.map(l => ['chrome', l]), ...y.map(l => ['here', l])] };
  const w = y.length + 1, t = new Uint32Array((x.length + 1) * w);
  for (let p = x.length - 1; p >= 0; p--) for (let q = y.length - 1; q >= 0; q--) t[p * w + q] = x[p] === y[q] ? t[(p + 1) * w + q + 1] + 1 : Math.max(t[(p + 1) * w + q], t[p * w + q + 1]);
  i = j = 0;
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i] === y[j]) { i++; j++; }
    else if (j >= y.length || i < x.length && t[(i + 1) * w + j] >= t[i * w + j + 1]) out.push(['chrome', x[i++]]); else out.push(['here', y[j++]]);
  }
  return { same: a.length - out.filter(o => o[0] === 'chrome').length, out };
}

const STUB = `var test=()=>{},promise_test=test,setup=test,promise_setup=test,add_completion_callback=test,done=test,step_timeout=setTimeout,async_test=()=>({step(){},step_func:f=>f,step_func_done:f=>f,done(){},unreached_func:()=>()=>{},step_timeout(){},add_cleanup(){}});for(const n of ['equals','true','false','in_array','not_equals','array_equals','throws_js','throws_dom','unreached','greater_than'])window['assert_'+n]=()=>{};var test_driver={get_computed_role:async()=>'',get_computed_label:async()=>'',bless:async()=>{},click:async()=>{},send_keys:async()=>{}};`;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.xhtml': 'application/xhtml+xml' };
let pages, server;
if (has('serve')) pages = fs.readFileSync(process.env.PROD_SERVE, 'utf8').trim().split('\n').map(l => JSON.parse(l));
else {
  const root = path.resolve(arg('root'));
  server = http.createServer((q, s) => {
    const u = decodeURIComponent(q.url.split('?')[0]).slice(1), f = path.join(root, u);
    if (/^resources\/testharness\.js$/.test(u)) { s.writeHead(200, { 'Content-Type': 'text/javascript' }); return s.end(STUB); }
    if (/^resources\/test(driver|harness)/.test(u)) { s.writeHead(200, { 'Content-Type': 'text/javascript' }); return s.end(); }
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); }
    const t = TYPES[path.extname(f)] || 'application/octet-stream';
    s.writeHead(200, { 'Content-Type': t + (/^text/.test(t) ? '; charset=utf-8' : '') }); s.end(fs.readFileSync(f));
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  pages = fs.readFileSync(arg('list'), 'utf8').trim().split('\n').map(f => ({ key: f, url: `http://127.0.0.1:${server.address().port}/${f}` }));
}
async function all(exe) {
  const out = {}, queue = [...pages];
  await Promise.all(Array.from({ length: Math.min(+arg('jobs', '4'), queue.length) }, async () => {
    let b = null;
    const read = async p => {
      b ??= await chromium.launch({ executablePath: exe, ...(p.proxy ? { proxy: { server: 'http://per-context' } } : {}) });
      const c = await b.newContext({ viewport: { width: 1280, height: 720 }, ignoreHTTPSErrors: true, ...(p.proxy ? { proxy: { server: p.proxy, bypass: '<-loopback>' } } : {}) }), page = await c.newPage();
      page.on('dialog', d => d.dismiss().catch(() => {}));
      try {
        await page.goto(p.url, { waitUntil: 'load', timeout: 20000 });
        await page.waitForTimeout(p.proxy ? 1500 : 30);
        const cdp = await c.newCDPSession(page);
        return await tree(cdp);
      } finally { await c.close().catch(() => {}); }
    };
    for (let p; (p = queue.shift());) {
      let timer;
      try { out[p.key] = await Promise.race([read(p), new Promise((_, no) => { timer = setTimeout(() => no(Error('time')), 40000); })]); }
      catch (e) { out[p.key] = ['error ' + String(e.message).split('\n')[0].slice(0, 80)]; const old = b; b = null; await Promise.race([old?.close().catch(() => {}), new Promise(ok => setTimeout(ok, 2000))]); }
      clearTimeout(timer);
    }
    await b?.close().catch(() => {});
  }));
  return out;
}
const chrome = arg('ref') ? JSON.parse(fs.readFileSync(arg('ref'), 'utf8')).chrome : await all(process.env.CHROME || '/usr/bin/google-chrome'), ours = await all(path.resolve(process.argv[2]));
if (arg('out')) fs.writeFileSync(arg('out'), JSON.stringify({ chrome, ours }), { mode: 0o600 });
let equal = 0, lines = 0, same = 0, extra = 0, shown = 0;
for (const p of pages) {
  const d = diff(chrome[p.key] ?? [], ours[p.key] ?? []);
  lines += chrome[p.key]?.length ?? 0; same += d.same; extra += d.out.filter(o => o[0] === 'here').length;
  if (!d.out.length) { equal++; continue; }
  if (!has('quiet') && shown++ < +arg('show', '0')) console.log(`## ${p.key}\n` + d.out.slice(0, 12).map(([w, l]) => `  ${w.padEnd(6)} ${l.replace(/^ +/, s => s.length / 2 + ' ').slice(0, 260)}`).join('\n'));
}
console.log(`trees equal ${equal}/${pages.length}; ${same} of Chrome's ${lines} nodes the same (${(100 * same / Math.max(1, lines)).toFixed(2)}%), ${extra} here that Chrome has otherwise or not at all`);
server?.close();
process.exit(equal === pages.length ? 0 : 1);
