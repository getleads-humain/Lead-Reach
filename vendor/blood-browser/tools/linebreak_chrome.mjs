// Compares fonts.line_breaks_with with the lines Chrome makes, on random strings.
//   blood build uniconf.main -o out/uniconf && node tools/linebreak_chrome.mjs ["how"] [count] [seed]
// Controls are left out, and so is what can't be seen at the start of a line.
// `how` takes the words of `uniconf dump-lines`. Prints the strings that differ, shortest first.
import { open } from './chrome_cdp.mjs';
import { writeFileSync, readFileSync, unlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const [how = '', count = 20000, seed = 1] = process.argv.slice(2);
let state = +seed; const rnd = n => { state = (state + 0x6D2B79F5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) % n; };
// One line break class and width after another, a few characters of each from the pinned data.
const by = new Map(), skip = new Set(['BK', 'CR', 'LF', 'NL', 'SG', 'XX', 'CB', 'SA']);
for (const l of readFileSync(process.env.HOME + '/.cache/blood-browser/ucd-17.0.0/LineBreak.txt', 'utf8').split('\n')) {
  const m = l.match(/^([0-9A-F]+)(?:\.\.([0-9A-F]+))?\s*;\s*(\w+)/); if (!m || skip.has(m[3])) continue;
  const a = parseInt(m[1], 16), z = parseInt(m[2] || m[1], 16); if (!by.has(m[3])) by.set(m[3], []);
  for (let c = a; c <= z && c < a + 40; c++) if (c >= 0x20 && !(c >= 0x7F && c < 0xA0)) by.get(m[3]).push(c);
}
const classes = [...by.values()];
const pick = () => { if (rnd(3) == 0) return 0x20 + rnd(95); const c = classes[rnd(classes.length)]; return c[rnd(Math.min(c.length, rnd(2) ? 12 : c.length))]; };
const list = []; while (list.length < count) { const n = 2 + rnd(5); const s = Array.from({ length: n }, pick); if (s[0] == 0x20 || s.at(-1) == 0x20) continue; s.unshift(0x78); list.push(String.fromCodePoint(...s)); }
// COUNT=pairs: every pair of printable non-space ASCII characters in letter context.
if (count === 'pairs') {
  for (let a = 33; a < 127; a++) for (let b = 33; b < 127; b++)
    list.push(String.fromCharCode(120, a, b, 122));
}
const file = `/tmp/linebreak-in-${process.pid}.txt`;
writeFileSync(file, list.map(s => [...s].map(c => c.codePointAt(0).toString(16)).join(' ')).join('\n') + '\n');
const ours = execFileSync('out/uniconf', ['dump-lines', file, how], { maxBuffer: 1 << 28 }).toString().split('\n');
unlinkSync(file);
let css = 'white-space:normal;'; for (const w of how.split(/[ ,]+/)) { if (/^(loose|normal|strict|anywhere)$/.test(w)) css += `line-break:${w};`; if (/^(break|keep)-all$/.test(w)) css += `word-break:${w};`; }
const c = await open();
const theirs = await c.breaks(list, css, how.includes('cjk') ? 'ja' : 'en');
let bad = [];
list.forEach((s, i) => { let u = 0, k = 0; const at = new Map(); for (const ch of s) { at.set(u, k++); u += ch.length; } const t = theirs[i].map(x => at.get(x)).join(' '); if (t != ours[i]) bad.push([s, ours[i], t]); });
console.log(`${how || 'default'}: ${list.length - bad.length} of ${list.length} the same`);
const show = (s, b) => { const set = new Set(b.split(' ').filter(Boolean).map(Number)); return [...s].map((ch, i) => (set.has(i) ? '| ' : '') + ch.codePointAt(0).toString(16)).join(' '); };
bad.sort((x, y) => x[0].length - y[0].length);
for (const [s, o, t] of bad.slice(0, +(process.env.SHOW || 25))) console.log(JSON.stringify(s), '\n   ours  ', show(s, o), '\n   chrome', show(s, t));
c.close(); process.exit(0);
