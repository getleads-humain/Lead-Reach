// Compares two builds of the program on the same machine, A and B in turns, so that drift hits both alike.
//   node packaging/glibc/compare.mjs A_PROGRAM B_PROGRAM [ROUNDS_FACTOR]
// Cases: start-up, literal HTML, local pages (small, a 4,000-row table, a page that builds 20,000 nodes in
// script), a full-page screenshot, a four-worker batch and a JavaScript loop. Pages come from a local server.
// Prints the median wall time and peak resident memory (GNU time) of each, and B relative to A.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const [a, b, factor = '1'] = process.argv.slice(2);
const k = Number(factor);
const rows = Array.from({ length: 4000 }, (_, i) => `<tr><td>${i}</td><td class=n>Row ${i}</td><td><a href="/r/${i}">link ${i}</a></td><td>${(i * 7919) % 1000}</td></tr>`).join('');
const pages = {
  '/small': '<!doctype html><title>Small</title><h1>Hello</h1><p>One paragraph with <a href="/x">a link</a>.',
  '/table': `<!doctype html><title>Table</title><style>table{border-collapse:collapse}td{border:1px solid #ccc;padding:2px 6px}tr:nth-child(odd){background:#eef}.n{font-weight:bold}</style><table>${rows}</table>`,
  '/script': `<!doctype html><title>Script</title><div id=app></div><script>
    const app = document.getElementById('app');
    for (let i = 0; i < 20000; i++) { const d = document.createElement('div'); d.className = 'item i' + (i % 10); d.textContent = 'Item ' + i; app.appendChild(d); }
    const words = []; for (let i = 0; i < 200000; i++) words.push((i * 2654435761 % 4294967296).toString(36));
    words.sort(); document.title = 'Script ' + words.length;
  </script>`,
};
const server = http.createServer((req, res) => {
  const body = pages[req.url.replace(/\?.*/, '')] ?? pages['/small'];
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(body);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'compare-')); // the program writes files in one step: not to /dev/null
const batch = Array.from({ length: 16 }, (_, i) => `${base}/table?${i}`);
const loop = 'let s = 0; for (let i = 0; i < 3e7; i++) s = (s + i * i) % 1000003; s';
const cases = [
  ['version (start-up)', ['version'], 200],
  ['text --html', ['text', '--html', '<h1>Hello</h1><p>world</p>'], 100],
  ['html small page', ['html', `${base}/small`], 60],
  ['html 4,000-row table', ['html', `${base}/table`], 20],
  ['html 20,000 nodes from script', ['html', `${base}/script`], 20],
  ['screenshot table --full-page', ['screenshot', '--full-page', '-o', path.join(out, 'shot.png'), `${base}/table`], 10],
  ['markdown -j 4, 16 pages', ['markdown', '-j', '4', '-o', path.join(out, 'page-{n}.md'), ...batch], 10],
  ['eval 3e7-step JS loop', ['eval', '--html', '<p>x', '--script', loop], 10],
];

// Asynchronous, so that the page server in this process keeps answering. GNU time gives the peak RSS; the wall
// clock here wraps both builds alike.
const once = (bin, args) => new Promise((resolve, reject) => {
  const t = process.hrtime.bigint();
  const child = spawn('/usr/bin/time', ['-f', '%M', bin, ...args], { stdio: ['ignore', 'ignore', 'pipe'] });
  let err = '';
  child.stderr.on('data', (d) => (err += d));
  child.on('exit', (code) => {
    const ms = Number(process.hrtime.bigint() - t) / 1e6;
    if (code !== 0) reject(Error(`${bin} ${args.join(' ')}: ${err.slice(-300)}`));
    else resolve({ ms, kb: Number(err.trim().split('\n').pop()) });
  });
});
const median = (xs) => { const s = [...xs].sort((x, y) => x - y); return s[s.length >> 1]; };
console.log(`A ${a}\nB ${b}\n`);
console.log('case'.padEnd(34) + 'A ms'.padStart(10) + 'B ms'.padStart(10) + '  B/A ' + 'A MB'.padStart(9) + 'B MB'.padStart(8));
for (const [name, args, n] of cases) {
  await once(a, args); await once(b, args); // warm the page cache
  const ra = [], rb = [];
  for (let i = 0; i < Math.max(3, Math.round(n * k)); i++) {
    if (i % 2) { rb.push(await once(b, args)); ra.push(await once(a, args)); } else { ra.push(await once(a, args)); rb.push(await once(b, args)); }
  }
  const ma = median(ra.map((r) => r.ms)), mb = median(rb.map((r) => r.ms));
  const ka = median(ra.map((r) => r.kb)) / 1024, kb = median(rb.map((r) => r.kb)) / 1024;
  console.log(name.padEnd(34) + ma.toFixed(1).padStart(10) + mb.toFixed(1).padStart(10) + ('  ' + (mb / ma).toFixed(3)) + ka.toFixed(1).padStart(9) + kb.toFixed(1).padStart(8));
}
server.close();
fs.rmSync(out, { recursive: true, force: true });
