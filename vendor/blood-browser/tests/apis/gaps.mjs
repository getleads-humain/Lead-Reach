#!/usr/bin/env node
// Which globals and members Chrome has and this browser lacks, on the same page at http://localhost (a secure
// context in both). Chrome's answer is kept in /tmp/apis-chrome.json: remove it after an update of Chrome.
// usage: node tests/apis/gaps.mjs path/to/blood-browser [--list | --json]
//        node tests/apis/gaps.mjs path/to/blood-browser --eval FILE.js   the value of FILE.js in both, side by side
import http from 'node:http';
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { open } from '../../tools/chrome_cdp.mjs';

const [bin, mode, file] = process.argv.slice(2);
const server = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end('<!doctype html><title>t</title><body><p>x</p></body>'); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://localhost:${server.address().port}/`;
const cache = '/tmp/apis-chrome.json';

async function chrome(code) {
  const c = await open();
  try { await c.ev(`location.href=${JSON.stringify(url)}`); await new Promise(r => setTimeout(r, 700)); return await c.ev(code); } finally { c.close(); }
}
const ours = (code) => new Promise((ok, no) => execFile(bin, ['eval', '--script', code, url], { maxBuffer: 1 << 26, timeout: 30000 },
  (e, out, err) => e ? no(new Error(`${e.message}\n${err}`)) : ok(out)));

if (mode === '--eval') {
  const code = fs.readFileSync(file, 'utf8');
  const [a, b] = await Promise.all([chrome(code).catch(e => String(e)), ours(code).catch(e => String(e))]);
  let x = b; try { x = JSON.parse(b); } catch {}
  const A = String(a).split('\n'), B = String(x).split('\n');
  let bad = 0;
  for (let i = 0; i < Math.max(A.length, B.length); i++) if (A[i] === B[i]) console.log('   ' + A[i]); else { bad++; console.log(' C ' + (A[i] ?? '(none)') + '\n B ' + (B[i] ?? '(none)')); }
  console.log(`${bad} lines differ`);
} else {
  const code = fs.readFileSync(new URL('./globals.js', import.meta.url), 'utf8');
  if (!fs.existsSync(cache)) fs.writeFileSync(cache, await chrome(code));
  const a = JSON.parse(fs.readFileSync(cache, 'utf8'));
  let b = JSON.parse(await ours(code)); if (typeof b === 'string') b = JSON.parse(b);
  const gaps = {}; let protos = 0, protoMembers = 0;
  for (const k in a) {
    if (!b[k]) continue;
    const have = new Set(b[k]), miss = a[k].filter(n => !have.has(n));
    if (miss.length) gaps[k] = miss;
    if (k.startsWith('proto ') && miss.length) { protos++; protoMembers += miss.length; }
  }
  const n = k => gaps[k]?.length ?? 0;
  if (mode === '--json') console.log(JSON.stringify(gaps, null, 1));
  if (mode === '--list') for (const k in gaps) console.log(`${k} (${gaps[k].length}): ${gaps[k].join(' ')}`);
  console.log(`window ${n('window')}, navigator ${n('navigator')}, document ${n('document')}, div ${n('div')}; prototypes with gaps ${protos}, members ${protoMembers}`);
}
server.close();
process.exit(0);
