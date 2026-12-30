// Writes the order in which the linker puts the program's functions: what ordinary use calls comes first, in
// the order of first calls, so that a process maps and reads few pages of an 18 MB program.
//   node tools/order/collect.mjs BIN OUT       BIN is a release build with symbols (BLOOD_KEEP_SYMS=1), Linux x86-64
// The pages are this repository's own fixtures. Functions are grouped by which kinds of use call them, those that
// all of them call first. Names that a later build no longer has do no harm; run this again after large changes.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createRequire } from 'node:module';
import { serve } from '../../tests/cdp/server.mjs';
import { Cdp } from '../../tests/cdp/cases-protocol.mjs';
const need = createRequire(new URL('../../tests/cdp/x.js', import.meta.url));
const puppeteer = need('puppeteer-core'), { chromium } = need('playwright-core');
const [bin, out] = process.argv.slice(2).map(x => path.resolve(x));
if (!out) throw Error('usage: collect.mjs BIN OUT');
const tracer = path.join(import.meta.dirname, 'first_calls.py'), root = fs.mkdtempSync(path.join(os.tmpdir(), 'order-'));
const { base, close } = await (async () => { const s = await serve(); return { base: s.base, close: () => s.close?.() }; })();
const PAGES = ['/', '/form', '/fetcher', '/assets', '/table', '/spa', '/module', '/late', '/frames', '/boxes', '/lazy', '/roles', '/second'];
const env = name => { const dir = path.join(root, name); fs.mkdirSync(dir); return { ...process.env, ORDER_BIN: bin, ORDER_OUT: dir }; };
const ended = p => new Promise(r => p.exitCode !== null || p.signalCode ? r() : p.once('exit', r));

async function browser(name, use) {
  const p = spawn(tracer, ['--remote-debugging-port=0', 'about:blank'], { env: env(name), stdio: ['ignore', 'ignore', 'pipe'] });
  const ws = await new Promise((yes, no) => { let t = ''; p.stderr.on('data', d => { t += d; const m = t.match(/ws:\S+/); if (m) yes(m[0]); }); p.on('exit', () => no(Error(name + ': ' + t))); });
  await use(ws); p.kill('SIGTERM'); await ended(p);
}
async function run(name, ...args) {
  const p = spawn(tracer, args, { env: { ...process.env, ORDER_BIN: bin, ORDER_OUT: path.join(root, name) }, stdio: 'ignore' }); await ended(p);
}
const work = {
  puppeteer: () => browser('puppeteer', async ws => {
    const b = await puppeteer.connect({ browserWSEndpoint: ws });
    for (const url of PAGES) {
      const c = await b.createBrowserContext(), p = await c.newPage();
      await p.goto(base + url); await p.waitForFunction(() => document.body.childNodes.length > 0);
      await p.title(); await p.evaluate(() => [...document.querySelectorAll('a, p, td, h1')].map(e => e.textContent));
      if (url === '/') { await p.click('#next'); await p.waitForSelector('#back'); }
      if (url === '/form') { const i = await p.$('input'); await i.type('abc'); await p.evaluate(e => e.value, i); }
      await p.close(); await c.close();
    }
    await b.disconnect();
  }),
  playwright: () => browser('playwright', async ws => {
    const b = await chromium.connectOverCDP(ws);
    for (const url of PAGES) {
      const c = await b.newContext(), p = await c.newPage();
      await p.goto(base + url); await p.locator('body').textContent(); await p.title();
      if (url === '/') { await p.click('#next'); await p.waitForURL('**/second'); }
      if (url === '/form') { await p.locator('input').first().fill('abc'); await p.locator('input').first().inputValue(); }
      await c.close();
    }
    await b.close();
  }),
  protocol: () => browser('protocol', async ws => {
    const c = await Cdp.open(ws);
    const { targetId } = await c.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await c.send('Target.attachToTarget', { targetId, flatten: true });
    const s = (m, p) => c.send(m, p, sessionId), wait = ms => new Promise(r => setTimeout(r, ms));
    for (const m of ['Page', 'Runtime', 'DOM', 'Network', 'CSS', 'Log']) await s(m + '.enable').catch(() => {});
    for (const url of PAGES) {
      await s('Page.navigate', { url: base + url }); await wait(150);
      const { root: n } = await s('DOM.getDocument', {}); const { nodeIds } = await s('DOM.querySelectorAll', { nodeId: n.nodeId, selector: 'a[href]' });
      for (const id of nodeIds.slice(0, 3)) await s('DOM.describeNode', { nodeId: id });
      await s('Runtime.evaluate', { expression: 'document.links.length', returnByValue: true });
    }
    await c.send('Target.closeTarget', { targetId }); c.ws.close();
  }),
  pictures: () => browser('pictures', async ws => {
    const b = await puppeteer.connect({ browserWSEndpoint: ws }), p = await b.newPage();
    for (const url of PAGES) { await p.goto(base + url); await p.screenshot(); await p.evaluate(() => document.body.getBoundingClientRect().height); }
    await b.disconnect();
  }),
  webdriver: async () => {
    const p = spawn(tracer, ['serve', '--webdriver', '--port', '0'], { env: env('webdriver'), stdio: ['ignore', 'pipe', 'pipe'] });
    const at = await new Promise((yes, no) => { let t = ''; const see = d => { t += d; const m = t.match(/WebDriver listening on (http:\S+)/); if (m) yes(m[1]); }; p.stdout.on('data', see); p.stderr.on('data', see); p.on('exit', () => no(Error(t))); });
    const call = async (method, url, body) => (await (await fetch(at + url, { method, body: body && JSON.stringify(body) })).json()).value;
    const { sessionId } = await call('POST', '/session', { capabilities: {} }), s = '/session/' + sessionId;
    for (const url of PAGES) {
      await call('POST', s + '/url', { url: base + url }); await call('GET', s + '/title');
      const e = await call('POST', s + '/element', { using: 'css selector', value: 'body' }), id = Object.values(e)[0];
      await call('GET', `${s}/element/${id}/text`); await call('POST', s + '/execute/sync', { script: 'return document.links.length', args: [] });
    }
    await call('DELETE', s); p.kill('SIGTERM'); await ended(p);
  },
  commands: async () => {
    fs.mkdirSync(path.join(root, 'commands'));
    for (const url of PAGES) { await run('commands', 'markdown', base + url); await run('commands', 'screenshot', base + url, '-o', path.join(root, 'shot.png')); }
    for (const what of ['html', 'text', 'links']) await run('commands', what, base + '/table');
  },
};
for (const [name, f] of Object.entries(work)) { await f(); console.log(name, fs.readdirSync(path.join(root, name)).length, 'processes'); }
await close();

const users = new Map(), place = new Map();
Object.keys(work).forEach((name, bit) => {
  for (const f of fs.readdirSync(path.join(root, name))) fs.readFileSync(path.join(root, name, f), 'utf8').trim().split('\n').forEach((fn, i) => {
    users.set(fn, (users.get(fn) ?? 0) | 1 << bit); place.set(fn, Math.min(place.get(fn) ?? Infinity, i));
  });
});
const many = x => { let n = 0; for (; x; x &= x - 1) n++; return n; };
const order = [...users.keys()].sort((a, b) => many(users.get(b)) - many(users.get(a)) || users.get(a) - users.get(b) || place.get(a) - place.get(b) || (a < b ? -1 : 1));
fs.writeFileSync(out, order.join('\n') + '\n');
for (let n = Object.keys(work).length; n; n--) console.log(`called in ${n} of ${Object.keys(work).length} kinds of use:`, order.filter(f => many(users.get(f)) === n).length);
console.log(order.length, 'functions in', out);
process.exit(0);
