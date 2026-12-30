// What a person would notice: a page can pass at 99% of its pixels with an icon missing. This averages
// 8 px cells, where antialiasing cancels out, joins neighbouring cells that differ, and ranks those patches
// by size and strength, whatever the page's score.
//   tests/run compare --bin BIN --keep --out DIR && node tests/lab/eye.mjs --out DIR
//        [--status pass|fail] [--top 40] [--per 1] [--category C] [--only TEXT]
// Prints one line per patch and writes DIR/eye/NN.png: Chrome on the left, the candidate on the right.
import fs from 'node:fs';
import path from 'node:path';
import { fork } from 'node:child_process';
import { corpus } from '../corpus/corpus.mjs';
import { refDir } from './chrome.mjs';
import { decode, encode } from './png.mjs';
import { args, cores, fontHash, mkdir, readJson, sha } from './util.mjs';

const CELL = 8, LEAST = 14;          // px, and the average colour difference (0 to 255) that counts
const a = args();
/** The pages of a run: a name, whether it passed, its score, and the two pictures. */
function lab() {
  const run = readJson(path.join(a.out, 'results.json')), fonts = fontHash(), pages = new Map(corpus(a).map((p) => [p.id, p]));
  return run.results.filter((r) => pages.has(r.id)).map((r) => ({ id: r.id, pass: r.pass, visual: r.visual,
    files: [path.join(refDir(pages.get(r.id), run.chrome, fonts), 'ref.png'), path.join(a.out, sha(r.id) + '.png')] }));
}
const rows = lab().filter((r) => !a.status || (a.status === 'pass') === r.pass);

/** Average colour of each cell, on white. */
function cells({ w, h, data }) {
  const cw = Math.ceil(w / CELL), ch = Math.ceil(h / CELL), sum = new Float32Array(cw * ch * 3), n = new Uint16Array(cw * ch);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const c = (y >> 3) * cw + (x >> 3), k = data[i + 3] / 255;
    n[c]++;
    for (let j = 0; j < 3; j++) sum[c * 3 + j] += data[i + j] * k + 255 * (1 - k);
  }
  for (let c = 0; c < n.length; c++) for (let j = 0; j < 3; j++) sum[c * 3 + j] /= n[c];
  return { cw, ch, sum };
}
function patches(ref, got) {
  const A = cells(ref), B = cells(got), cw = Math.min(A.cw, B.cw), ch = Math.min(A.ch, B.ch), d = new Float32Array(cw * ch), out = [];
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const i = (y * A.cw + x) * 3, j = (y * B.cw + x) * 3;
    d[y * cw + x] = Math.max(...[0, 1, 2].map((k) => Math.abs(A.sum[i + k] - B.sum[j + k])));
  }
  const seen = new Uint8Array(d.length);
  for (let s = 0; s < d.length; s++) {
    if (seen[s] || d[s] < LEAST) continue;
    const todo = [s], box = [1e9, 1e9, 0, 0];
    let sum = 0;
    seen[s] = 1;
    while (todo.length) {
      const c = todo.pop(), x = c % cw, y = (c - x) / cw;
      sum += d[c];
      box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
      for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
        const X = x + u, Y = y + v, k = Y * cw + X;
        if (X >= 0 && Y >= 0 && X < cw && Y < ch && !seen[k] && d[k] >= LEAST) { seen[k] = 1; todo.push(k); }
      }
    }
    out.push({ weight: Math.round(sum), box: [box[0] * CELL, box[1] * CELL, (box[2] - box[0] + 1) * CELL, (box[3] - box[1] + 1) * CELL] });
  }
  return out.sort((p, q) => q.weight - p.weight).slice(0, +(a.per || 1));
}
function pair(ref, got, [x, y, w, h]) {
  const m = 24, W = Math.min(560, w + 2 * m), H = Math.min(420, h + 2 * m), x0 = Math.max(0, x - m), y0 = Math.max(0, y - m), gap = 12;
  const out = Buffer.alloc((2 * W + gap) * H * 4, 128);
  [ref, got].forEach((p, side) => {
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      const X = x0 + c, Y = y0 + r;
      if (X < p.w && Y < p.h) Buffer.from(p.data.buffer, p.data.byteOffset + (Y * p.w + X) * 4, 4).copy(out, (r * (2 * W + gap) + side * (W + gap) + c) * 4);
    }
  });
  return encode({ w: 2 * W + gap, h: H, data: out });
}

if (process.send) {
  process.on('message', ([i, n]) => {
    const found = rows.filter((_, k) => k % n === i).flatMap((r) => {
      const [f, g] = r.files;
      if (!fs.existsSync(f) || !fs.existsSync(g)) return [];
      return patches(decode(fs.readFileSync(f)), decode(fs.readFileSync(g))).map((p) => ({ ...r, ...p }));
    });
    process.send(found, () => process.exit(0));
  });
} else {
  const all = (await Promise.all(Array.from({ length: cores }, (_, i) => new Promise((ok, no) => {
    const p = fork(process.argv[1], process.argv.slice(2));
    p.once('message', ok); p.once('error', no); p.once('exit', (c) => c && no(Error('worker ended with ' + c)));
    p.send([i, cores]);
  })))).flat().sort((p, q) => q.weight - p.weight);
  const dir = mkdir(path.join(a.out, 'eye'));
  all.slice(0, +(a.top || 40)).forEach((p, i) => {
    const [f, g] = p.files, name = String(i).padStart(3, '0') + '.png';
    fs.writeFileSync(path.join(dir, name), pair(decode(fs.readFileSync(f)), decode(fs.readFileSync(g)), p.box), { mode: 0o600 });
    console.log(`${name} ${p.pass ? 'pass' : 'fail'} ${(p.visual * 100).toFixed(2)}% weight ${p.weight} at ${p.box.join()} ${p.id}`);
  });
  console.log(`${all.length} patches on ${new Set(all.map((p) => p.id)).size} of ${rows.length} pages`);
}
