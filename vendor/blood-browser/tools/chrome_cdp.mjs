// Lays strings out in Chrome at zero width and reports where the lines break (UTF-16 offsets).
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
export async function open() {
  const dir = mkdtempSync('/tmp/cdp-');
  const p = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=0', `--user-data-dir=${dir}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const url = await new Promise(r => { let s = ''; p.stderr.on('data', d => { s += d; const m = s.match(/ws:\/\/\S+/); if (m) r(m[0]); }); });
  const port = new URL(url).port;
  const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const ws = new WebSocket(list.find(t => t.type == 'page').webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  let id = 0; const wait = new Map();
  ws.onmessage = m => {
    let d; try { d = JSON.parse(m.data); } catch { return; }
    if (!Number.isSafeInteger(d?.id)) return;
    const pending = wait.get(d.id);
    if (typeof pending !== 'function') return;
    wait.delete(d.id);
    pending(d);
  };
  const send = (method, params) => new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async e => { const r = await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result.result.value; };
  await ev(`window.breaks = (list, css, lang) => {
    const root = document.createElement('div'); document.body.append(root); root.lang = lang || 'en';
    const els = list.map(s => { const d = document.createElement('div'); d.style.cssText = 'width:0;font:16px/40px monospace;' + css; d.textContent = s; root.append(d); return d; });
    const r = document.createRange();
    const out = els.map((d, k) => { const n = d.firstChild, s = list[k], o = []; if (!n) return o; const top = d.getBoundingClientRect().top; let line = 0;
      for (let i = 0; i < s.length;) { const c = s.codePointAt(i), l = c > 0xffff ? 2 : 1;
        if (!/[ \\t\\n\\u200b]/.test(s[i])) { r.setStart(n, i); r.setEnd(n, i + l); const b = r.getClientRects(); if (b.length) { const q = Math.floor((b[b.length-1].top - top) / 40 + 0.0); if (q > line) { o.push(i); line = q; } } }
        i += l; } return o; });
    root.remove(); return out; }`);
  return { ev, breaks: async (list, css = '', lang = 'en') => { const out = []; for (let i = 0; i < list.length; i += 2000) out.push(...await ev(`breaks(${JSON.stringify(list.slice(i, i + 2000))}, ${JSON.stringify(css)}, ${JSON.stringify(lang)})`)); return out; }, close: () => { ws.close(); p.kill(); } };
}
