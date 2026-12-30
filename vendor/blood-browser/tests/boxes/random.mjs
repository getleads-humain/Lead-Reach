// node tests/boxes/random.mjs BROWSER FIRST COUNT [OUT]: random small layouts, box by box against Chrome; the differences are
// shrunk to their smallest form and grouped. Env: GEN=inline or forms for other kinds of pages, TOL px, MAX nodes, SHRINK and SHOW counts, PLAYWRIGHT, CHROME.
import http from 'node:http'; import fs from 'node:fs'; import { execFile } from 'node:child_process'; import { createRequire } from 'node:module';
const { make, html, READ, ...gen } = await import(process.env.GEN ? `./gen-${process.env.GEN}.mjs` : './gen.mjs'), page = gen.pageOf || ((cases) => gen.page(cases, html));
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright-core');
const [bin, from, count, out = '/tmp/lay.json'] = process.argv.slice(2), TOL = +(process.env.TOL || 1.01), MAX = +(process.env.MAX || 7);
const pages = new Map(); const srv = http.createServer((q, s) => { s.writeHead(200, { 'content-type': 'text/html' }); s.end(pages.get(q.url) || ''); }); await new Promise((r) => srv.listen(0, r)); const base = `http://127.0.0.1:${srv.address().port}`;
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--disable-lcd-text'] }), tabs = await Promise.all([0, 1, 2, 3].map(() => b.newPage())); let pn = 0;
const ours = (u) => new Promise((ok) => execFile(bin, ['eval', '--no-js-timeout', '--script', READ, u].filter((x) => x !== '--no-js-timeout'), { maxBuffer: 1 << 28, timeout: 60000 }, (e, o) => { try { ok(JSON.parse(JSON.parse(o))); } catch { ok(null); } }));
async function both(cases, tab) { const u = '/' + pn++; pages.set(u, page(cases)); const [o, c] = await Promise.all([ours(base + u), (async () => { await tab.goto(base + u); return JSON.parse(await tab.evaluate(READ)); })()]); pages.delete(u); return cases.map((_, i) => ({ c: c[i], o: o ? o[i] : null })); }
const bad = (x) => !x.o || x.o.length !== x.c.length || x.c.some((r, i) => r.some((v, j) => Math.abs(v - x.o[i][j]) > TOL));
async function many(cases) { const res = Array(cases.length), chunks = []; for (let i = 0; i < cases.length; i += 120) chunks.push(i); let k = 0; await Promise.all(tabs.map(async (t) => { while (k < chunks.length) { const a = chunks[k++], part = cases.slice(a, a + 120), r = await both(part, t); r.forEach((x, i) => { res[a + i] = x; }); } })); return res; }
const copy = (e) => ({ ...e, s: { ...e.s }, kids: e.kids.map(copy) });
function smaller(e) { // all one-step reductions
  const list = []; const visit = (path) => { const at = (root) => path.reduce((n, i) => n.kids[i], root), n = at(e);
    n.kids.forEach((k, i) => { let c = copy(e); at(c).kids.splice(i, 1); list.push(c); c = copy(e); at(c).kids.splice(i, 1, ...copy(k).kids); if (k.kids.length) list.push(c); });
    for (const k in n.s) { const c = copy(e); delete at(c).s[k]; list.push(c); }
    if (n.after) { const c = copy(e); delete at(c).after; list.push(c); }
    if (n.attr) { const c = copy(e); at(c).attr = ""; list.push(c); }
    if (n.leaf !== "none") { let c = copy(e); at(c).leaf = 'none'; list.push(c); if (n.leaf !== 'empty') { c = copy(e); at(c).leaf = 'empty'; list.push(c); } }
    n.kids.forEach((_, i) => visit([...path, i])); }; visit([]); if (e.kids.length === 1) list.push(copy(e.kids[0])); return list; }
const t0 = Date.now(), cases = []; for (let i = 0; i < +count; i++) cases.push(make(+from + i, MAX));
const first = await many(cases); let active = cases.filter((_, i) => bad(first[i])).map((c) => ({ c })); const nbad = active.length; console.log(`${count} layouts, ${nbad} differ (${(100 * nbad / count).toFixed(1)}%)`);
active = active.slice(0, +(process.env.SHRINK || 150)); let live = active;
while (live.length && Date.now() - t0 < 400000) { const cand = live.map((a) => smaller(a.c)), flat = cand.flat(); if (!flat.length) break; const r = await many(flat); let k = 0; const next = []; live.forEach((a, i) => { let hit = null; for (const c of cand[i]) { if (!hit && bad(r[k])) { hit = { c, r: r[k] }; } k++; } if (hit) { a.c = hit.c; a.r = hit.r; next.push(a); } }); live = next; }
const G = new Map(); const sig = (e) => (e.tag || '') + (e.attr || '') + ' ' + (e.s.display || '') + '{' + Object.entries(e.s).filter(([k]) => k !== 'display').map(([k, v]) => k + (/%/.test(v) ? '%' : /content/.test(v) ? ':' + v : k === 'position' || k === 'flex-direction' ? ':' + v : '')).sort().join(',') + (e.leaf !== 'none' ? '|' + e.leaf.slice(0, 12) : '') + (e.after ? '>' : '') + '}' + (e.kids.length ? '(' + e.kids.map(sig).join('') + ')' : '');
for (const a of active) { const s = sig(a.c); if (!G.has(s)) G.set(s, []); G.get(s).push(a); }
const L = [...G].sort((x, y) => y[1].length - x[1].length); for (const [s, v] of L.slice(0, +(process.env.SHOW || 40))) { const a = v[0]; console.log(`\n${v.length} × ${html(a.c).replace(/ class=q/g, '')}`); if (a.r) console.log('   Chrome', JSON.stringify(a.r.c), '\n   ours  ', JSON.stringify(a.r.o)); }
fs.writeFileSync(out, JSON.stringify(L.map(([s, v]) => ({ s, n: v.length, h: html(v[0].c), r: v[0].r })))); await b.close(); srv.close(); process.exit(0);
