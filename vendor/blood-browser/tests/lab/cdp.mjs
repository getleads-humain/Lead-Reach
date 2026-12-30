// The DevTools protocol over Node's own WebSocket, and just enough of it to take references.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { at, writeFile } from './util.mjs';

export const CHROME = process.env.CHROME || 'google-chrome';

// Fixed colours and scale. Text is GRAYSCALE with slight hinting: a settled decision, with its
// reasons in README.md ("Text antialiasing"). Neither may depend on this machine's fontconfig, whose
// desktop settings would otherwise turn subpixel (LCD) colour fringes on: see `fontconfig` below.
const FLAGS = ['--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars',
  '--mute-audio', '--force-device-scale-factor=1', '--font-render-hinting=slight', '--disable-lcd-text', '--force-color-profile=srgb',
  '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-default-apps', '--disable-extensions',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
  '--disable-features=Translate,OptimizationHints,MediaRouter,DialMediaRouteProvider,AutofillServerCommunication,HttpsUpgrades,HttpsFirstBalancedModeAutoEnable,LocalNetworkAccessChecks,PaintHolding',
  '--lang=en-US', '--accept-lang=en-US,en', '--password-store=basic', '--use-mock-keychain', '--metrics-recording-only', '--no-pings'];

/**
 * This system's font settings, which on Ubuntu and Debian mean slight hinting with a few exceptions
 * by font, but always for a screen without subpixels, whatever its desktop is set to.
 */
function fontconfig() {
  const f = at('fonts.conf'), none = (t) => `<match target="${t}"><edit name="rgba" mode="assign" binding="strong"><const>none</const></edit></match>`;
  writeFile(f, `<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig><include>/etc/fonts/fonts.conf</include>${none('pattern')}${none('font')}</fontconfig>\n`);
  return f;
}

export class Connection {
  constructor(ws) {
    this.ws = ws; this.next = 1; this.waiting = new Map(); this.listeners = new Set(); this.closed = false;
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.id) { const w = this.waiting.get(d.id); this.waiting.delete(d.id); if (w) d.error ? w.no(new Error(`${w.method}: ${d.error.message}`)) : w.ok(d.result); }
      else for (const l of [...this.listeners]) l(d);
    };
    ws.onclose = () => { this.closed = true; for (const w of this.waiting.values()) w.no(new Error('connection closed')); this.waiting.clear(); };
  }
  static open(url) {
    return new Promise((ok, no) => { const ws = new WebSocket(url); ws.onopen = () => ok(new Connection(ws)); ws.onerror = (e) => no(new Error(`cannot connect to ${url}: ${e.message || ''}`)); });
  }
  send(method, params = {}, sessionId) {
    if (this.closed) return Promise.reject(new Error('connection closed'));
    const id = this.next++;
    return new Promise((ok, no) => {
      const message = JSON.stringify({ id, method, params, sessionId });
      this.waiting.set(id, { ok, no, method });
      try { this.ws.send(message); }
      catch (error) { this.waiting.delete(id); no(error); }
    });
  }
}

export class Browser {
  /** `offline` lets only local names resolve, so a recorded page can't reach the real network. */
  static async launch({ args = [], offline = true, extraEnv = {} } = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-chrome-'));
    const a = [...FLAGS, `--user-data-dir=${dir}`, '--remote-debugging-port=0', ...args];
    if (offline) a.push('--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE *.localhost , EXCLUDE localhost , EXCLUDE 127.0.0.1');
    if (process.getuid?.() === 0) a.push('--no-sandbox');
    const p = spawn(CHROME, [...a, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'], detached: true, env: { ...process.env, TZ: 'UTC', LANG: 'en_US.UTF-8', FONTCONFIG_FILE: fontconfig(), ...extraEnv } });
    const b = new Browser();
    b.proc = p; b.dir = dir;
    try {
      const url = await new Promise((ok, no) => {
        p.once('error', no);
        let s = ''; const t = setTimeout(() => no(new Error('Chrome did not start: ' + s)), 30000).unref();
        p.stderr.on('data', (d) => { s += d; const m = /DevTools listening on (ws:\S+)/.exec(s); if (m) { clearTimeout(t); ok(m[1]); s = ''; } if (s.length > 1e5) s = s.slice(-1e4); });
        p.on('exit', () => { clearTimeout(t); no(new Error('Chrome exited: ' + s)); });
      });
      b.conn = await withTimeout(Connection.open(url), 10000, 'Chrome WebSocket');
      b.version = (await withTimeout(b.conn.send('Browser.getVersion'), 5000, 'Chrome version')).product.replace(/^\w+\//, '');
      return b;
    } catch (e) {
      await b.close();
      throw e;
    }
  }
  async page({ width, height }) {
    const c = this.conn;
    const { browserContextId } = await c.send('Target.createBrowserContext', { disposeOnDetach: true });
    try {
      const { targetId } = await c.send('Target.createTarget', { url: 'about:blank', browserContextId, width, height });
      const { sessionId } = await c.send('Target.attachToTarget', { targetId, flatten: true });
      return new Page(c, sessionId, targetId, browserContextId);
    } catch (error) {
      // No Page was returned for the caller to close. Preserve the setup error if cleanup also fails.
      try { await c.send('Target.disposeBrowserContext', { browserContextId }); } catch {}
      throw error;
    }
  }
  async close() {
    if (this.proc.pid && this.proc.exitCode === null && !this.proc.signalCode) {
      try { process.kill(-this.proc.pid, 'SIGKILL'); } catch {}
    }
    await new Promise((r) => { if (!this.proc.pid || this.proc.exitCode !== null || this.proc.signalCode) r(); else { this.proc.on('exit', r); setTimeout(r, 3000).unref(); } });
    try { fs.rmSync(this.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch {}
  }
}

export class Page {
  constructor(conn, session, target, context) {
    Object.assign(this, { conn, session, target, context, handlers: new Map() });
    this.listener = (d) => { if (d.sessionId === session) { const hs = this.handlers.get(d.method); if (hs) for (const h of [...hs]) h(d.params); } };
    conn.listeners.add(this.listener);
  }
  send(m, p) { return this.conn.send(m, p, this.session); }
  on(m, h) { if (!this.handlers.has(m)) this.handlers.set(m, new Set()); this.handlers.get(m).add(h); return () => this.handlers.get(m).delete(h); }
  async eval(expression, { awaitPromise = true } = {}) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  }
  async close() {
    this.conn.listeners.delete(this.listener);
    try { await this.conn.send('Target.disposeBrowserContext', { browserContextId: this.context }); } catch {}
  }
}

export const withTimeout = (p, ms, what) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(`timeout: ${what}`)), ms); })]).finally(() => clearTimeout(t)); };

/**
 * Loads `url` and waits for it to settle: the load event, then no request for
 * `quiet` ms, then fonts and two frames. Pages that never settle are taken at `limit`.
 */
export async function load(page, url, { width, height, quiet = 300, limit = 15000, wait = '', dark = false, eager = false } = {}) {
  const log = [], errors = [], open = new Set();
  const statuses = new Map();
  page.on('Network.responseReceived', e => {
    if (e.type === 'Document') statuses.set(e.frameId, e.response.status);
  });
  let last = performance.now();
  const touch = () => { last = performance.now(); };
  page.on('Runtime.consoleAPICalled', (e) => log.push({ type: e.type, text: e.args.map((a) => a.value !== undefined ? String(a.value) : a.unserializableValue || a.description || a.type).join(' ').slice(0, 2000) }));
  page.on('Runtime.exceptionThrown', (e) => errors.push((e.exceptionDetails.exception?.description || e.exceptionDetails.text).slice(0, 1000)));
  page.on('Network.requestWillBeSent', (e) => { if (!/^(data|blob):/.test(e.request.url) && e.type !== 'EventSource') open.add(e.requestId); touch(); });
  for (const m of ['Network.loadingFinished', 'Network.loadingFailed']) page.on(m, (e) => { open.delete(e.requestId); touch(); });
  page.on('Page.javascriptDialogOpening', () => page.send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {}));
  await Promise.all([page.send('Page.setFontFamilies', {fontFamilies:{
      standard:'Liberation Serif',serif:'Liberation Serif',sansSerif:'Liberation Sans'}}),
    page.send('Page.enable'), page.send('Runtime.enable'), page.send('Network.enable'),
    page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }),
    page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }] })]);
  const t0 = performance.now();
  let loaded = false;
  const onload = new Promise((r) => page.on('Page.loadEventFired', () => { loaded = true; touch(); r(); }));
  const nav = await withTimeout(page.send('Page.navigate', { url }), limit, 'navigate');
  if (nav.errorText) throw new Error(nav.errorText);
  await withTimeout(onload, limit, 'load').catch(() => {});
  const status = statuses.get(nav.frameId);
  if (status >= 400) throw Error('document HTTP ' + status);
  const loadMs = performance.now() - t0;
  let settled = false;
  while (performance.now() - t0 < limit) {
    // `eager`: the predicate alone decides. A worker's requests never report their end to the page.
    if ((eager ? loaded : loaded && !open.size && performance.now() - last >= quiet) && (!wait || await page.eval(`!!(${wait})`).catch(() => false))) { settled = true; break; }
    await new Promise((r) => setTimeout(r, 25));
  }
  await withTimeout(page.eval('Promise.race([document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))),new Promise(r=>setTimeout(r,1500))])'), 4000, 'frames').catch(() => {});
  return { log, errors, loadMs, settled, loaded };
}

/**
 * Animations as every lab screenshot wants them, the way Playwright's `animations: "disabled"`
 * does it: finite ones jump to their end, endless ones to their start.
 */
export const STOP = `(()=>{for(const a of document.getAnimations()){try{const t=a.effect&&a.effect.getComputedTiming();if(t&&Number.isFinite(t.endTime))a.finish();else a.cancel()}catch(e){}}})()`;

/** Rectangles of the first elements in document order, each with a path that names it. Runs in any browser. */
export const RECTS = `(()=>{const out=[],max=3000,walk=(e,p)=>{if(out.length>=max)return;const r=e.getBoundingClientRect();out.push([p,Math.round((r.left+scrollX)*10)/10,Math.round((r.top+scrollY)*10)/10,Math.round(r.width*10)/10,Math.round(r.height*10)/10]);if(e.localName==='svg')return;const n={};for(let c=e.firstElementChild;c;c=c.nextElementSibling){const t=c.localName;n[t]=(n[t]||0)+1;if(t==='script'||t==='style'||t==='template'||t==='noscript')continue;walk(c,p+'>'+t+(c.id?'#'+c.id:'')+(n[t]>1?':'+n[t]:''))}};if(document.body)walk(document.body,'body');return JSON.stringify(out)})()`;
