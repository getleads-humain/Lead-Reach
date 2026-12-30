// Every way in: the addresses, launching, tokens, and clients that must not see each other.
//   node connect.mjs PATH_TO_BLOOD_BROWSER
import { spawn } from 'node:child_process';
import net from 'node:net';
import { createServer } from 'node:http';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { chromium } from 'playwright-core';
import { WebSocket } from 'ws';
import { Cdp } from './cases-protocol.mjs';
import { serve } from './server.mjs';

const exe = path.resolve(process.argv[2]);
const site = await serve();
const free = () => new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
const running = new Set();
async function start(args = [], env = {}) {
  const port = await free();
  const child = spawn(exe, ['serve', '--cdp', '--port', String(port), ...args], { stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, ...env } });
  running.add(child);
  let text = '';
  // Wait for stderr EOF before inspecting a startup failure; exit alone races the drain.
  await new Promise((yes, no) => { child.stderr.on('data', d => { text += d; if (/listening on/.test(text)) yes(); }); child.on('close', c => no(new Error(`exit ${c}: ${text.trim()}`))); });
  return { port, http: `http://127.0.0.1:${port}`, ws: `ws://127.0.0.1:${port}`, full: text.match(/ws:\/\/\S+/)[0], stop: () => { running.delete(child); child.kill(); }, child };
}
const cases = [];
const t = (name, fn) => cases.push([name, fn]);
const ok = (v, m) => { if (!v) throw new Error(m ?? 'not so'); };
const eq = (a, b) => ok(JSON.stringify(a) === JSON.stringify(b), `${JSON.stringify(a)} is not ${JSON.stringify(b)}`);
const use = async b => { const p = await b.newPage(); await p.goto(site.base + '/'); eq(await p.title(), 'Home'); await p.close(); };

for (const kind of ['ws', 'full', 'http']) {
  t(`puppeteer.connect with the ${kind} address`, async () => { const s = await start(); const b = await puppeteer.connect(kind === 'http' ? { browserURL: s.http } : { browserWSEndpoint: s[kind] }); eq((await b.pages()).length, 1); await use(b); await b.disconnect(); s.stop(); });
  t(`chromium.connectOverCDP with the ${kind} address`, async () => { const s = await start(); const b = await chromium.connectOverCDP(s[kind]); eq(b.contexts().length, 1); eq(b.contexts()[0].pages().length, 1); await use(b.contexts()[0]); await use(b); await b.close(); s.stop(); });
}
for (const mode of ['pipe', 'serve']) {
  t(`--allow-origin checks redirects and WebSockets in new contexts over ${mode}`, async () => {
    const outside = await serve();
    let hops = 0;
    const redirect = createServer((req, res) => {
      hops++;
      res.writeHead(302, { location: outside.base + '/second' });
      res.end();
    });
    await new Promise(resolve => redirect.listen(0, '127.0.0.1', resolve));
    const origin = `http://127.0.0.1:${redirect.address().port}`;
    const wsOrigin = outside.base.replace('http:', 'ws:');
    const origins = [site.base, origin, wsOrigin];
    let server, browser;
    try {
      if (mode === 'serve') {
        server = await start(origins.flatMap(url => ['--allow-origin', url]));
        browser = await chromium.connectOverCDP(server.ws);
      } else {
        browser = await chromium.launch({ executablePath: exe, args: origins.map(url => `--allow-origin=${url}`) });
      }
      await use(browser);
      const page = await browser.newPage();
      await page.goto(site.base + '/');
      for (const url of [outside.base + '/', origin + '/redirect']) {
        const failed = await page.evaluate(url => fetch(url, { mode: 'no-cors' }).then(() => false, () => true), url);
        ok(failed, `Expected a blocked request for ${url}`);
      }

      // Listing HTTP leaves WS blocked on the same port, and vice versa.
      const connects = url => page.evaluate(url => new Promise(resolve => {
        const socket = new WebSocket(url);
        socket.onopen = () => { socket.close(); resolve(true); };
        socket.onerror = () => resolve(false);
      }), url);
      eq(await connects(site.base.replace('http:', 'ws:') + '/ws'), false);
      eq(await connects(wsOrigin + '/ws'), true);
      eq(hops, 1);
      eq(outside.seen.length, 0);
    } finally {
      await browser?.close();
      server?.stop();
      redirect.closeAllConnections();
      redirect.close();
      outside.close();
    }
  });
}

t('puppeteer.launch over a port', async () => { const b = await puppeteer.launch({ executablePath: exe }); await use(b); await b.close(); });
t('puppeteer.launch over a pipe', async () => { const b = await puppeteer.launch({ executablePath: exe, pipe: true }); await use(b); await b.close(); });
t('chromium.launch over a pipe', async () => { const b = await chromium.launch({ executablePath: exe }); await use(b); await b.close(); });
t('chromium.launchPersistentContext', async () => { const c = await chromium.launchPersistentContext('/tmp/cdp-persist', { executablePath: exe }); await use(c); await c.close(); });
t('chromium.launchServer and connect', async () => { const s = await chromium.launchServer({ executablePath: exe }); const b = await chromium.connect(s.wsEndpoint()); await use(b); await b.close(); await s.close(); });
t('a launched browser ends when told to', async () => { const b = await puppeteer.launch({ executablePath: exe }); const p = b.process(); const gone = new Promise(r => p.on('exit', r)); await b.close(); await gone; });

t('without a token only loopback', async () => { const e = await start(['--host', '0.0.0.0']).catch(e => e); ok(/exit 2: .*token/.test(e.message), e.message); });
t('a token is asked for, at once', async () => { const s = await start(['--token', 's3cret']); eq((await fetch(s.http + '/json/version')).status, 401); const e = await new Promise(r => { const w = new WebSocket(s.ws); w.on('error', r); }); ok(/401/.test(e.message), e.message); eq((await fetch(s.http + '/json/version?token=wrong!')).status, 401); s.stop(); });
t('a token in a header', async () => { const s = await start(['--host', '0.0.0.0', '--allow-private-networks'], { BLOOD_BROWSER_TOKEN: 's3cret' }); const headers = { Authorization: 'Bearer s3cret' }; const a = await puppeteer.connect({ browserWSEndpoint: s.ws, headers }); await use(a); await a.disconnect(); const b = await chromium.connectOverCDP(s.http, { headers }); await use(b); await b.close(); s.stop(); });
t('a token in the address', async () => { const s = await start(['--token', 's3cret', '--allow-private-networks']); const a = await puppeteer.connect({ browserWSEndpoint: s.ws + '?token=s3cret' }); await use(a); await a.disconnect(); const b = await chromium.connectOverCDP(s.ws + '/?token=s3cret'); await use(b); await b.close(); s.stop(); });
t('with a token private networks and files stay shut', async () => { const s = await start(['--token', 'x']); const b = await puppeteer.connect({ browserWSEndpoint: s.ws + '?token=x' }); const p = await b.newPage(); for (const u of [site.base + '/', 'file:///etc/hostname']) { const e = await p.goto(u).catch(e => e); ok(e instanceof Error && /ERR_/.test(e.message), `${u}: ${e.message ?? 'loaded'}`); } await p.setContent('<input type=file>'); const e = await (await p.$('input')).uploadFile('/etc/hostname').catch(e => e); ok(e instanceof Error, 'uploaded'); await b.disconnect(); s.stop(); });

t('clients share nothing', async () => { const s = await start(); const [a, b] = await Promise.all([0, 1].map(() => puppeteer.connect({ browserWSEndpoint: s.ws }))); const p = await a.newPage(); await p.goto(site.base + '/set-cookie'); await p.evaluate(() => localStorage.setItem('k', 'v')); eq((await b.pages()).length, 1); eq(b.targets().filter(t => t.type() === 'page').length, 1); const q = await b.newPage(); await q.goto(site.base + '/headers'); eq(await q.evaluate(() => [document.cookie, localStorage.getItem('k'), document.body.textContent.includes('a=1')]), ['', null, false]); await a.disconnect(); await b.disconnect(); s.stop(); });
t('a client cannot name what another has', async () => { const s = await start(); const a = await Cdp.open(s.ws); const b = await Cdp.open(s.ws); const { targetId } = await a.send('Target.createTarget', { url: 'about:blank' }); const { browserContextId } = await a.send('Target.createBrowserContext'); for (const [m, x] of [['Target.closeTarget', { targetId }], ['Target.attachToTarget', { targetId, flatten: true }], ['Target.disposeBrowserContext', { browserContextId }], ['Storage.getCookies', { browserContextId }]]) { const e = await b.send(m, x).catch(e => e); ok(e instanceof Error, m); } s.stop(); });
t('closing one client leaves the others', async () => { const s = await start(); const a = await puppeteer.connect({ browserWSEndpoint: s.ws }); const b = await puppeteer.connect({ browserWSEndpoint: s.ws }); await a.close(); await use(b); await b.disconnect(); s.stop(); });
t('pages go with their client', async () => { const s = await start(); const c = await Cdp.open(s.ws); await c.send('Target.createTarget', { url: 'about:blank' }); const kids = () => new Promise(r => { const p = spawn('pgrep', ['-P', String(s.child.pid)]); let o = ''; p.stdout.on('data', d => o += d); p.on('close', () => r(o.split('\n').filter(Boolean).length)); }); eq(await kids(), 2); c.ws.terminate(); for (let i = 0; i < 50 && await kids(); i++) await new Promise(r => setTimeout(r, 20)); eq(await kids(), 0); s.stop(); });
t('--shared lets clients meet', async () => { const s = await start(['--shared']); const a = await puppeteer.connect({ browserWSEndpoint: s.ws }); await a.newPage(); const b = await puppeteer.connect({ browserWSEndpoint: s.ws }); eq((await b.pages()).length, 2); s.stop(); });
t('a limit on clients', async () => { const s = await start(['--max-clients', '2']); const a = await Cdp.open(s.ws); await Cdp.open(s.ws); const e = await Cdp.open(s.ws).catch(e => e); ok(/503/.test(e.message), e.message); a.ws.terminate(); await new Promise(r => setTimeout(r, 100)); await Cdp.open(s.ws); s.stop(); });
t('thirty clients at once', async () => { const s = await start(); const all = await Promise.all(Array.from({ length: 30 }, () => puppeteer.connect({ browserWSEndpoint: s.ws }))); await Promise.all(all.map(use)); await Promise.all(all.map(b => b.disconnect())); s.stop(); });
// exit can precede the last stderr chunk. Check the same diagnostic once the pipe has closed.
t('a port in use is said plainly', async () => { const s = await start(); const c = spawn(exe, ['serve', '--cdp', '--port', String(s.port)], { stdio: ['ignore', 'ignore', 'pipe'] }); let text = ''; c.stderr.on('data', d => text += d); eq(await new Promise(r => c.on('close', r)), 3); ok(/use/i.test(text), text); s.stop(); });

let bad = 0;
const queue = cases.filter(c => !process.argv[3] || c[0].includes(process.argv[3]));
const total = queue.length;
await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) { const [name, fn] = queue.shift(); let timer; try { await Promise.race([fn(), new Promise((_, no) => { timer = setTimeout(() => no(new Error('took over 10 s')), 10000); })]); } catch (e) { bad++; console.log(`FAIL ${name}: ${String(e.message).split('\n')[0].slice(0, 300)}`); } clearTimeout(timer); } }));
for (const c of running) c.kill('SIGKILL');
console.log(`connect: ${total - bad}/${total}`);
process.exit(bad ? 1 : 0);
