// Runs the DevTools scripts against a browser and says how many pass.
//   node run.mjs --browser chrome|PATH [--lib puppeteer|playwright|protocol] [--how connect|launch]
//                [--filter TEXT] [--jobs 4] [--shard i/n] [--out results.json] [--timeout ms] [--quiet]
// `connect` starts the browser once per job and attaches; `launch` lets the library start it.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer-core';
import { chromium } from 'playwright-core';
import { serve } from './server.mjs';
import { Cdp } from './cases-protocol.mjs';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const flag = n => process.argv.includes('--' + n);
const which = arg('browser', 'chrome');
const chrome = which === 'chrome';
const exe = chrome ? '/usr/bin/google-chrome' : path.resolve(which);
const how = arg('how', 'connect');
const limit = Number(arg('timeout', 8000));
const jobs = Number(arg('jobs', 4));
const FLAGS = chrome ? ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-lcd-text', '--font-render-hinting=slight', '--hide-scrollbars', '--disable-back-forward-cache'] : [];

const libs = arg('lib') ? [arg('lib')] : ['puppeteer', 'playwright', 'protocol'];
let all = [];
for (const lib of libs) all.push(...(await import(`./cases-${lib}.mjs`)).cases.map(c => ({ ...c, lib })));
const filter = arg('filter');
if (filter) all = all.filter(c => `${c.lib} ${c.name}`.includes(filter));
if (arg('shard')) { const [i, n] = arg('shard').split('/').map(Number); all = all.filter((_, k) => k % n === i - 1); }

async function start() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cdp-'));
  const child = spawn(exe, [...FLAGS, '--remote-debugging-port=0', `--user-data-dir=${dir}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const ws = await new Promise((yes, no) => {
    let text = '';
    child.stderr.on('data', d => { text += d; const m = text.match(/DevTools listening on (ws:\/\/\S+)/); if (m) yes(m[1]); });
    child.on('exit', c => no(new Error(`browser exited with ${c}: ${text.slice(-500)}`)));
  });
  return { ws, dir, child };
}

async function open(lib) {
  if (lib === 'protocol') { const s = await start(); return { b: s.ws, end: async () => { s.child.kill('SIGKILL'); fs.rmSync(s.dir, { recursive: true, force: true, maxRetries: 3 }); } }; }
  if (how === 'launch') {
    if (lib === 'puppeteer') { const b = await puppeteer.launch({ executablePath: exe, args: FLAGS }); return { b, end: () => b.close() }; }
    const b = await chromium.launch({ executablePath: exe, args: FLAGS }); return { b, end: () => b.close() };
  }
  const s = await start();
  const b = lib === 'puppeteer' ? await puppeteer.connect({ browserWSEndpoint: s.ws }) : await chromium.connectOverCDP(s.ws);
  return { b, end: async () => { await Promise.race([lib === 'puppeteer' ? b.disconnect() : b.close(), new Promise(r => setTimeout(r, 1000))]).catch(() => {}); s.child.kill('SIGKILL'); fs.rmSync(s.dir, { recursive: true, force: true, maxRetries: 3 }); } };
}

const within = (p, ms, what) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(`${what} took over ${ms} ms`)), ms); })]).finally(() => clearTimeout(t)); };
const eq = (a, b) => assert.deepStrictEqual(a, b);
const ok = (v, m) => assert.ok(v, m === undefined ? undefined : `got ${m}`);

process.on('unhandledRejection', () => {});
const server = await serve();
const results = [];
const began = Date.now();
async function worker(lib, queue) {
  let session;
  while (queue.length) {
    const c = queue.shift();
    const at = Date.now();
    let error = null, context;
    try {
      session ??= await within(open(lib), 10000, 'starting');
      const run = (async () => {
        if (lib === 'protocol') {
          const cdp = await Cdp.open(session.b);
          cdp.url = session.b;
          cdp.waitAny = test => { const old = cdp.events.find(test); return old ? Promise.resolve(old) : new Promise(yes => cdp.waits.push({ test, yes })); };
          try { await c.fn({ cdp, base: server.base, server, eq, ok }); } finally { cdp.ws.terminate(); }
          return;
        }
        context = lib === 'puppeteer' ? await session.b.createBrowserContext() : await session.b.newContext();
        const page = await context.newPage();
        page.setDefaultTimeout?.(limit - 1000);
        await c.fn({ browser: session.b, context, page, base: server.base, other: server.other, server, eq, ok });
      })();
      await within(run, limit, 'the script');
    } catch (e) { error = String(e?.message ?? e).split('\n').slice(0, 6).join(' | ').slice(0, 400); }
    try { if (context) await within(context.close(), 2000, 'closing'); } catch (e) { error ??= `closing: ${e.message}`; await session?.end().catch(() => {}); session = undefined; }
    results.push({ lib, name: c.name, ok: !error, ms: Date.now() - at, error });
    if (error && !flag('quiet')) console.log(`FAIL ${lib} › ${c.name}: ${error}`);
  }
  await session?.end().catch(() => {});
}
await Promise.all(libs.flatMap(lib => { const queue = all.filter(c => c.lib === lib); return Array.from({ length: Math.max(1, Math.ceil(jobs / libs.length)) }, () => worker(lib, queue)); }));
server.close();
for (const lib of libs) { const r = results.filter(x => x.lib === lib); console.log(`${lib}: ${r.filter(x => x.ok).length}/${r.length}`); }
console.log(`total: ${results.filter(x => x.ok).length}/${results.length} in ${((Date.now() - began) / 1000).toFixed(1)} s (${chrome ? 'Chrome' : 'blood-browser'}, ${how})`);
if (arg('out')) fs.writeFileSync(arg('out'), JSON.stringify(results.sort((a, b) => (a.lib + a.name < b.lib + b.name ? -1 : 1)), null, 1) + '\n');
process.exit(results.every(r => r.ok) ? 0 : 1);
