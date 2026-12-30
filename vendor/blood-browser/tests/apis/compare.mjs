#!/usr/bin/env node
// Runs every line of tests/apis/cases/*.txt (one JavaScript expression, may use await) and compares what it
// gives with what Chrome gave, kept beside it in *.chrome.txt.
// usage: node tests/apis/compare.mjs path/to/blood-browser [AREA ...] [--all]     --all: also the lines that agree
//        node tests/apis/compare.mjs --record [AREA ...]                          ask the installed Chrome again
import http from 'node:http';
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { open } from '../../tools/chrome_cdp.mjs';

const args = process.argv.slice(2), record = args.includes('--record'), all = args.includes('--all');
const rest = args.filter(a => !a.startsWith('--')), bin = record ? '' : rest.shift();
const dir = new URL('./cases/', import.meta.url).pathname;
const areas = rest.length ? rest : fs.readdirSync(dir).filter(f => !f.endsWith('.chrome.txt')).map(f => f.replace('.txt', ''));
const server = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end('<!doctype html><title>t</title><body><p id=p>x</p></body>'); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://localhost:${server.address().port}/`;

const runner = (lines) => `(async()=>{
const show=(v,d=0)=>{try{if(v===null||v===undefined||typeof v==='number'||typeof v==='boolean')return Object.is(v,-0)?'-0':String(v);
 if(typeof v==='string')return JSON.stringify(v);if(typeof v==='function')return 'function '+v.name+'/'+v.length;if(typeof v==='symbol'||typeof v==='bigint')return String(v);
 if(v instanceof Error||v instanceof DOMException)return v.name+': '+v.message;
 if(Array.isArray(v))return '['+v.map(x=>show(x,d+1)).join(', ')+']';
 const t=Object.prototype.toString.call(v).slice(8,-1);if(t==='Object'&&d<3)return '{'+Object.keys(v).map(k=>k+': '+show(v[k],d+1)).join(', ')+'}';return t}catch(e){return 'unshowable '+e}};
const AF=(async()=>{}).constructor,out=[];
for(const s of ${JSON.stringify(lines)}){let r;try{const p=new AF('return ('+s+'\\n)')();r=show(await Promise.race([p,new Promise(f=>setTimeout(()=>f('(pending)'),400))]))}catch(e){r='throws '+show(e)}out.push(r.replaceAll(location.origin,'ORIGIN').replace(/\\n/g,'\\\\n'))}
return JSON.stringify(out)})()`;

async function chrome(code) {
  const c = await open();
  try { await c.ev(`location.href=${JSON.stringify(url)}`); await new Promise(r => setTimeout(r, 700)); return await c.ev(code); } finally { c.close(); }
}
const ours = (code) => new Promise((ok, no) => execFile(bin, ['eval', '--script', code, url], { maxBuffer: 1 << 26, timeout: 60000 },
  (e, out, err) => e ? no(new Error(`${e.message.slice(0, 200)}\n${err}`)) : ok(out)));

let bad = 0, total = 0;
await Promise.all(areas.map(async (area) => {
  const lines = fs.readFileSync(`${dir}${area}.txt`, 'utf8').split('\n').filter(l => l && !l.startsWith('//'));
  const kept = `${dir}${area}.chrome.txt`;
  if (record) { fs.writeFileSync(kept, JSON.parse(await chrome(runner(lines))).join('\n') + '\n'); return; }
  const want = fs.readFileSync(kept, 'utf8').trimEnd().split('\n');
  let got; try { got = JSON.parse(await ours(runner(lines))); if (typeof got === 'string') got = JSON.parse(got); } catch (e) { console.log(`${area}: ${e.message}`); bad += lines.length; total += lines.length; return; }
  let text = '', n = 0;
  lines.forEach((l, i) => { if (want[i] !== got[i]) { n++; text += `  ${l}\n    chrome: ${want[i]}\n    ours:   ${got[i]}\n`; } else if (all) text += `  ${l}\n    both:   ${got[i]}\n`; });
  bad += n; total += lines.length;
  console.log(`${area}: ${lines.length - n}/${lines.length}\n${text}`.trimEnd());
}));
if (!record) console.log(`${total - bad} of ${total} as Chrome`);
process.exit(bad ? 1 : 0);
