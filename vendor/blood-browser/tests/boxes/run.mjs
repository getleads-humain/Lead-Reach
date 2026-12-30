// node tests/boxes/run.mjs BROWSER [case...]: box positions of small layouts against the answers recorded from Chrome.
// Every `.x` element is one line: its number, left, top, width and height in its `.c` container, and the container's height.
// known.txt lists the lines we still get wrong; anything else that differs by more than 0.03 px fails the run.
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const here = path.dirname(new URL(import.meta.url).pathname), [bin, ...only] = process.argv.slice(2);
if (!bin) { console.error('usage: node tests/boxes/run.mjs BROWSER [case...]'); process.exit(2); }
const probe = fs.readFileSync(`${here}/probe.js`, 'utf8').trim(), known = new Set(fs.readFileSync(`${here}/known.txt`, 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.trim()));
const near = (a, b) => { const x = (a || '').split(' '), y = (b || '').split(' '); return x.length === y.length && x.every((v, i) => v === y[i] || Math.abs(v - y[i]) <= 0.03); };
let all = 0, right = 0, bad = 0; const now = [], fixed = [];
for (const f of fs.readdirSync(`${here}/cases`).filter((f) => f.endsWith('.html')).sort()) {
  const name = f.slice(0, -5); if (only.length && !only.includes(name)) continue;
  let got = execFileSync(path.resolve(bin), ['eval', `file://${here}/cases/${f}`, probe], { encoding: 'utf8', timeout: 60000 }).trim(); try { got = JSON.parse(got); } catch { /* plain text */ }
  const want = fs.readFileSync(`${here}/cases/${name}.txt`, 'utf8').trim().split('\n'), have = String(got).split('\n');
  want.forEach((w, i) => { all++; const id = `${name} ${i}`; if (near(w, have[i])) { right++; if (known.has(id)) fixed.push(id); return; } now.push(id); if (!known.has(id)) { bad++; console.log(`FAIL ${id}\n  Chrome ${w}\n  ours   ${have[i]}`); } });
}
if (process.env.UPDATE_KNOWN) fs.writeFileSync(`${here}/known.txt`, '# Lines of the cases that differ from Chrome today.\n' + now.join('\n') + '\n');
if (fixed.length) console.log(`now right, can leave known.txt: ${fixed.join(', ')}`);
console.log(`${right} of ${all} boxes as in Chrome, ${bad} unexpected differences`); process.exit(bad ? 1 : 0);
