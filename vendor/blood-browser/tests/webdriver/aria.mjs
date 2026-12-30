#!/usr/bin/env node
// The pages of web-platform-tests that ask for computed roles and labels, in Chrome and in this browser. testdriver's two
// calls go through the driver's own `computedrole` and `computedlabel`, as in WPT's runner.
//   node tests/webdriver/aria.mjs --bin PATH [--wpt CHECKOUT] [--driver CHROMEDRIVER] [--only TEXT] [--jobs 4] [--out FILE] [--ref FILE] [--misses]
// The checkout and ChromeDriver are those that `tests/suites/run wpt-classic` leaves in ~/.cache/control. --ref: take Chrome's
// results from an earlier --out. Exit 1 when something that passes in Chrome doesn't here.
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';

const arg = (n, d = '') => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; }, has = n => process.argv.includes('--' + n);
const cache = process.env.CONTROL_CACHE || path.join(os.homedir(), '.cache/control');
const found = (re, tail) => fs.existsSync(cache) ? fs.readdirSync(cache).filter(n => re.test(n)).map(n => path.join(cache, n, tail)).find(p => fs.existsSync(p)) : '';
const requestedRoot = path.resolve(arg('wpt') || found(/^wpt-\w+$/, 'wai-aria/..') || '.'), driver = arg('driver') || found(/^se-\w+$/, 'chromedriver-linux64/chromedriver'), bin = path.resolve(arg('bin'));
let root;
try { root = fs.realpathSync(requestedRoot); } catch { console.error('no WPT checkout: run tests/suites/run wpt-classic once, or give --wpt'); process.exit(77); }
if (!fs.statSync(root).isDirectory() || !fs.existsSync(root + '/wai-aria')) { console.error('no WPT checkout: run tests/suites/run wpt-classic once, or give --wpt'); process.exit(77); }

const pages = execFileSync('grep', ['-rlE', 'AriaUtils|get_computed_(label|role)', '--include=*.html', '--include=*.window.js', '.'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 }).trim().split('\n')
  .map(f => f.slice(2)).filter(f => !/^(resources|tools|infrastructure)\/|-manual|\/resources\//.test(f) && f.includes(arg('only'))).sort();

const VENDOR = `(() => {
  const waiting = [], given = new Map(); let next = 1, wake = null;
  const ask = kind => el => new Promise((ok, no) => { const id = next++; given.set(id, [ok, no]); waiting.push([id, kind, el]); if (wake) { const w = wake; wake = null; w(); } });
  Object.assign(window.test_driver_internal, { get_computed_role: ask('computedrole'), get_computed_label: ask('computedlabel'), in_automation: true });
  window.__aria = { done: null,
    take: back => { const give = () => back([waiting.splice(0), window.__aria.done]); if (waiting.length || window.__aria.done) give(); else { wake = give; } },
    finish: r => { window.__aria.done = r; if (wake) { const w = wake; wake = null; w(); } },
    give: (id, v, bad) => { const p = given.get(id); given.delete(id); if (p) bad ? p[1](Error(bad)) : p[0](v); } };
})();`;
const REPORT = `add_completion_callback((tests, status) => { const r = { status: status.status, message: status.message, tests: tests.map(t => [t.name, t.status, t.message]) }; if (window.__aria) __aria.finish(r); else window.__late = r; }); setup({ output: false });`;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.xhtml': 'application/xhtml+xml', '.json': 'application/json' };
const safeFixture = (requestPath) => {
  const relative = requestPath.replace(/^[/\\]+/, '');
  const candidate = path.resolve(root, relative);
  if (!candidate.startsWith(root + path.sep) || !fs.existsSync(candidate)) return null;
  const actual = fs.realpathSync(candidate);
  return actual.startsWith(root + path.sep) ? actual : null;
};
const server = http.createServer((q, s) => {
  let u; try { u = decodeURIComponent(q.url.split('?')[0]).replace(/^[/\\]+/, ''); } catch { s.writeHead(400); return s.end(); }
  const send = (t, b) => { s.writeHead(200, { 'Content-Type': t + (/^text/.test(t) ? '; charset=utf-8' : '') }); s.end(b); };
  if (u === 'resources/testdriver-vendor.js') return send('text/javascript', VENDOR);
  if (u === 'resources/testharnessreport.js') return send('text/javascript', REPORT);
  if (u.endsWith('.window.html')) {
    const js = u.slice(0, -4) + 'js', script = safeFixture(js);
    if (!script || !fs.statSync(script).isFile()) { s.writeHead(404); return s.end(); }
    const meta = [...fs.readFileSync(script, 'utf8').matchAll(/^\/\/ META: script=(.*)$/gm)].map(m => `<script src="${m[1]}"></script>`).join('');
    return send('text/html', `<!doctype html><meta charset=utf-8><script src=/resources/testharness.js></script><script src=/resources/testharnessreport.js></script>${meta}<div id=log></div><script src="/${js}"></script>`);
  }
  const f = safeFixture(u);
  if (!f || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); }
  send(TYPES[path.extname(f)] || 'application/octet-stream', fs.readFileSync(f));
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${server.address().port}/`;
const free = () => new Promise(ok => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });

async function open(kind) {
  const port = await free(), child = spawn(kind === 'chrome' ? driver : bin, ['--port=' + port], { stdio: 'ignore', detached: true });
  const stop = () => { try { process.kill(-child.pid, 'SIGKILL'); } catch {} };
  process.once('exit', stop);
  const call = async (method, where, body) => {
    const r = await fetch(`http://127.0.0.1:${port}${where}`, { method, body: body ? JSON.stringify(body) : undefined, headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(20000) }), v = (await r.json()).value;
    if (!r.ok) throw Error(`${v?.error}: ${v?.message}`);
    return v;
  };
  for (let i = 0; ; i++) { try { await call('GET', '/status'); break; } catch (e) { if (i > 100) throw e; await new Promise(ok => setTimeout(ok, 50)); } }
  const options = kind === 'chrome' ? { args: ['--headless=new', '--no-first-run', '--disable-gpu'], ...(process.env.CHROME ? { binary: process.env.CHROME } : {}) } : {};
  const { sessionId } = await call('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'chrome', 'goog:chromeOptions': options, timeouts: { script: 10000 } } } });
  const s = '/session/' + sessionId;
  return { stop: async () => { await call('DELETE', s).catch(() => {}); stop(); }, async page(url) {
    await call('POST', s + '/url', { url: base + url.replace(/\.window\.js$/, '.window.html') });
    for (const until = Date.now() + 40000; Date.now() < until;) {
      const [asked, done] = await call('POST', s + '/execute/async', { script: 'const back = arguments[0]; if (window.__late) __aria.finish(window.__late); window.__aria ? __aria.take(back) : setTimeout(() => back([[], window.__late || null]), 100);', args: [] });
      if (done) return done;
      for (const [id, what, el] of asked) {
        let v = null, bad = '';
        try { v = await call('GET', `${s}/element/${Object.values(el)[0]}/${what}`); } catch (e) { bad = e.message.slice(0, 200); }
        await call('POST', s + '/execute/sync', { script: '__aria.give(...arguments)', args: [id, v, bad] });
      }
    }
    throw Error('no result in 40 s');
  } };
}
async function all(kind) {
  const out = {}, queue = [...pages];
  await Promise.all(Array.from({ length: Math.min(+arg('jobs', '4'), queue.length) }, async () => {
    let b = null;
    for (let f; (f = queue.shift());) {
      try { b ??= await open(kind); out[f] = await b.page(f); } catch (e) { out[f] = { status: 9, message: String(e.message).slice(0, 300), tests: [] }; await b?.stop(); b = null; }
    }
    await b?.stop();
  }));
  return out;
}
const chrome = arg('ref') ? JSON.parse(fs.readFileSync(arg('ref'), 'utf8')).chrome : await all('chrome'), ours = await all('blood');
if (arg('out')) fs.writeFileSync(arg('out'), JSON.stringify({ chrome, ours }));
const by = new Map(); let missed = 0;
for (const f of pages) {
  const dir = f.split('/').slice(0, f.startsWith('html/') || f.startsWith('css/') ? 2 : 1).join('/'), t = by.get(dir) ?? by.set(dir, [0, 0, 0, 0, 0]).get(dir), mine = new Map((ours[f]?.tests ?? []).map(x => [x[0], x]));
  t[0]++;
  for (const [name, status] of chrome[f]?.tests ?? []) {
    t[1]++; const m = mine.get(name);
    if (m?.[1] === 0) t[4]++;
    if (status !== 0) continue;
    t[2]++; if (m?.[1] === 0) { t[3]++; continue; }
    missed++; if (has('misses')) console.log(`${f} :: ${name} | ${(m?.[2] ?? ours[f]?.message ?? 'not run').replace(/\s+/g, ' ').slice(0, 330)}`);
  }
}
console.log('| Directory | Pages | Subtests | Chrome passes | of them here | All passes here |\n|---|---:|---:|---:|---:|---:|');
const sum = [0, 0, 0, 0, 0];
for (const [d, t] of by) { console.log(`| ${d} | ${t.join(' | ')} |`); t.forEach((x, i) => { sum[i] += x; }); }
console.log(`| **All** | ${sum.join(' | ')} |`);
server.close();
process.exit(missed ? 1 : 0);
