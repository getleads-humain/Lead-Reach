// The parts of web-platform-tests that ask for computed roles and names (wai-aria, accname, html-aam, svg-aam and a few
// more), in Chrome and in ours. Upstream needs a WebDriver for them; `test_driver.get_computed_role` and `_label` are
// answered here as ChromeDriver answers them: with the role and the name that Accessibility.getPartialAXTree gives.
//   node aria-wpt.mjs --bin PATH --wpt CHECKOUT [--filter TEXT] [--show] [--out FILE]
//   node aria-wpt.mjs --chrome --wpt CHECKOUT --out FILE       Chrome's own results, for --reference FILE
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright-core';

const arg = (n, or = '') => { const i = process.argv.indexOf('--' + n); return i < 0 ? or : process.argv[i + 1]; };
const has = (n) => process.argv.includes('--' + n);
const WPT = arg('wpt', process.env.WPT || ''), filter = arg('filter');
if (!WPT) throw Error('--wpt CHECKOUT is needed');
const VENDOR = `(()=>{const T=window.test_driver_internal;if(!T)return;T.in_automation=true;const els=window.__ax=window.__ax||{n:0,el:{},ok:{}};
const ask=(kind,el)=>new Promise(ok=>{const id=++els.n;els.el[id]=el;els.ok[id]=v=>{delete els.el[id];ok(v)};window.__axask(JSON.stringify([id,kind]))});
T.get_computed_role=el=>ask('role',el);T.get_computed_label=el=>ask('name',el);})();`;
const REPORT = `(()=>{addEventListener('DOMContentLoaded',()=>{});const wait=()=>{if(!window.add_completion_callback)return setTimeout(wait,5);
add_completion_callback((tests,status)=>{window.__wpt=JSON.stringify([status.status,status.message,tests.map(t=>[t.name,t.status,t.message])])})};wait()})();`;
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', xhtml: 'application/xhtml+xml' };
const server = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'), f = path.normalize(path.join(WPT, decodeURIComponent(u.pathname)));
  if (!f.startsWith(path.resolve(WPT))) { r.statusCode = 403; return r.end(); }
  if (u.pathname === '/resources/testdriver-vendor.js') { r.setHeader('content-type', TYPES.js); return r.end(VENDOR); }
  // The harness reports through a callback that has to be there before the tests start.
  if (u.pathname === '/resources/testharnessreport.js') { r.setHeader('content-type', TYPES.js); return r.end(REPORT); }
  fs.readFile(f, (e, b) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', TYPES[f.split('.').pop()] || 'application/octet-stream'); r.end(b); });
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${server.address().port}`;

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const DIRS = ['wai-aria', 'accname', 'html-aam', 'svg-aam', 'core-aam', 'dpub-aam', 'graphics-aam', 'html', 'dom', 'css', 'shadow-dom', 'custom-elements'].map((d) => path.join(WPT, d)).filter((d) => fs.existsSync(d));
const files = DIRS.flatMap(walk).filter((f) => /\.x?html$/.test(f) && !/manual/.test(f) && /testdriver/.test(fs.readFileSync(f, 'utf8')) && /get_computed_(role|label)|aria-utils/i.test(fs.readFileSync(f, 'utf8')))
  .map((f) => path.relative(WPT, f)).filter((f) => f.includes(filter)).sort();

async function run(executablePath, args) {
  const browser = await chromium.launch({ executablePath, args }), out = {};
  const one = async (f) => {
    const page = await browser.newPage(), cdp = await page.context().newCDPSession(page);
    try {
      await cdp.send('Runtime.enable'); await cdp.send('Runtime.addBinding', { name: '__axask' });
      cdp.on('Runtime.bindingCalled', async ({ payload, executionContextId }) => {
        const [id, kind] = JSON.parse(payload); let v = '';
        try {
          const { result } = await cdp.send('Runtime.evaluate', { expression: `__ax.el[${id}]`, contextId: executionContextId });
          const { nodes } = await cdp.send('Accessibility.getPartialAXTree', { objectId: result.objectId, fetchRelatives: false });
          v = nodes[0]?.[kind]?.value ?? '';
        } catch (e) { v = 'ERROR ' + String(e.message || e).slice(0, 200); }
        await cdp.send('Runtime.evaluate', { expression: `__ax.ok[${id}](${JSON.stringify(v)})`, contextId: executionContextId }).catch(() => {});
      });
      await page.goto(`${base}/${f}`, { waitUntil: 'commit' });
      const text = await page.waitForFunction(() => window.__wpt, null, { timeout: 15000 }).then((h) => h.jsonValue());
      const [status, message, tests] = JSON.parse(text);
      out[f] = { status, message, tests: Object.fromEntries(tests.map(([n, s, m]) => [n, [s, m]])) };
    } catch (e) { out[f] = { status: -1, message: String(e.message || e).slice(0, 200), tests: {} }; } finally { await page.close().catch(() => {}); }
  };
  const left = [...files];
  await Promise.all(Array.from({ length: 4 }, async () => { while (left.length) await one(left.shift()); }));
  await browser.close();
  return out;
}
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const reference = arg('reference') ? JSON.parse(fs.readFileSync(arg('reference'), 'utf8')) : await run(CHROME, []);
if (has('chrome')) { fs.writeFileSync(arg('out', 'aria-chrome.json'), JSON.stringify(reference)); const all = Object.values(reference).flatMap((x) => Object.values(x.tests)); console.log(files.length, 'files,', all.filter((t) => t[0] === 0).length, 'of', all.length, 'pass in Chrome'); server.close(); process.exit(0); }
const ours = await run(arg('bin'), []);
const rows = {}; let both = 0, chrome = 0, total = 0;
for (const f of files) {
  const dir = f.split('/')[0], row = rows[dir] ??= [0, 0, 0];
  for (const [n, [s]] of Object.entries(reference[f]?.tests || {})) {
    total++; row[2]++; if (s !== 0) continue;
    chrome++; row[1]++; const o = ours[f]?.tests[n];
    if (o && o[0] === 0) { both++; row[0]++; } else if (has('show')) console.log(`${f} :: ${n}\n    ${o ? String(o[1]).replace(/\s+/g, ' ').slice(0, 330) : 'didn\'t run: ' + ours[f]?.message}`);
  }
}
for (const [d, r] of Object.entries(rows)) console.log(`${d}: ${r[0]}/${r[1]} of Chrome's passes, ${r[2]} tests`);
console.log(`TOTAL: ${both}/${chrome} (${(100 * both / chrome).toFixed(1)}%) of Chrome's passes, ${total} tests in ${files.length} files`);
if (arg('out')) fs.writeFileSync(arg('out'), JSON.stringify(ours));
server.close(); process.exit(0);
