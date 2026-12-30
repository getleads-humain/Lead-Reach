// Draws the site's own illustrations into public/art, on a 14 px grid of solid and hollow dots.
// The same bytes every time: `npm run art`, then commit what changed. `--print` shows them as text.
import { mkdirSync, writeFileSync } from 'node:fs';
import { Dots, threshold } from '../lib/dots.mjs';

const BLOOD = '#DC1F3A', WHITE = '#fff';
const out = new URL('../public/art/', import.meta.url);
mkdirSync(out, { recursive: true });
function save(name, dots, options) {
  const svg = dots.svg(options);
  writeFileSync(new URL(name + '.svg', out), svg + '\n');
  console.log(`${name}.svg ${dots.cols}x${dots.rows} cells, ${svg.length} bytes`);
  if (process.argv.includes('--print')) console.log(dots.toString());
}

// A drop, filling from hollow to solid: the open web above the line, rendered pages below it.
export function drop() {
  const g = new Dots(33, 43), cx = 16, tip = 1, R = 13.4, cy = 27.4;
  const inside = (x, y) => {
    const dx = Math.abs(x - cx), dy = y - cy, h = cy - tip, touch = (-R * R) / h;
    if (dy >= touch) return R - Math.hypot(dx, dy);
    if (y < tip) return -1;
    return (Math.sqrt(R * R - touch * touch) * ((y - tip) / (cy + touch - tip)) ** 1.3 - dx) * 0.88;
  };
  g.each((c, r) => {
    const d = inside(c, r);
    if (d < -0.3) return;
    if (d < 0.75) return g.set(c, r, '#');
    const line = 23.5 + 1.5 * Math.sin((c - 3) * 0.42);
    const tone = (r - line) / 9 + 0.5;
    // One clear cell under the outline where the drop is still empty, so the edge stays crisp.
    if (tone <= 0.08) { if (d > 1.9 && (c + r) % 2 === 0) g.set(c, r, ','); return; }
    g.set(c, r, tone > threshold(c, r) ? '#' : 'o');
  });
  return g;
}

// A browser window whose page is turning solid from the top left.
export function browserWindow() {
  const g = new Dots(63, 41);
  g.frame(1, 1, 61, 39);
  g.fill(1, 1, 61, 5, '#');
  for (const c of [4, 7, 10]) { g.set(c, 3, '.'); g.set(c + 1, 3, '.'); }
  g.fill(15, 2, 35, 3, '.');
  g.fill(17, 3, 14, 1, 'o');
  const done = (c, r) => 1.45 - (c - 1) / 62 - (r - 6) / 40;    // above 1 solid, below 0 hollow
  const ink = (c, r) => (done(c, r) > threshold(c, r) * 0.5 + 0.3 ? '#' : 'o');
  const line = (c, r, w) => g.fill(c, r, w, 1, ink);
  g.fill(5, 9, 24, 3, ink); g.fill(5, 13, 17, 3, ink);           // headline
  line(5, 18, 26); line(5, 20, 23); line(5, 22, 25);             // paragraph
  g.fill(5, 25, 10, 3, ink);                                     // button
  // A picture: sun and hills.
  g.frame(36, 9, 22, 19, ink);
  g.fill(37, 10, 20, 17, (c, r) => {
    if (Math.hypot(c - 51, r - 14) < 2.6) return ink(c, r);
    const hill = Math.max(8.5 - Math.abs(c - 43) * 0.95, 6 - Math.abs(c - 52) * 0.9);
    return 26 - r < hill ? ink(c, r) : null;
  });
  for (const c of [5, 24, 43]) {                                 // three columns
    g.fill(c, 32, 15, 1, ink); g.fill(c, 34, 12, 1, ink); g.fill(c, 36, 14, 1, ink);
  }
  return g;
}

// One page in, three things out: a picture, Markdown and data.
export function outputs() {
  const g = new Dots(63, 41);
  g.frame(1, 6, 23, 29);
  g.fill(1, 6, 23, 4, '#');
  g.fill(4, 13, 13, 2, '#');
  for (const [r, w] of [[17, 16], [19, 14], [21, 17]]) g.fill(4, r, w, 1, 'o');
  g.fill(4, 24, 17, 8, (c, r) => (31 - r < 7 - Math.abs(c - 12) * 0.8 ? '#' : 'o'));
  for (const r of [6, 20, 34]) g.fill(33, r, 5, 1, 'o');
  g.fill(26, 20, 7, 1, 'o');
  g.fill(32, 6, 1, 29, 'o');
  for (const r of [6, 20, 34]) g.stamp(37, r - 2, ['#..', '##.', '###', '##.', '#..']);
  // Picture
  g.frame(43, 0, 19, 12);
  g.fill(44, 1, 17, 10, (c, r) => {
    if (Math.hypot(c - 56.5, r - 3.5) < 1.6) return '#';
    return 11 - r < Math.max(7 - Math.abs(c - 49), 4.4 - Math.abs(c - 57) * 0.8) ? 'o' : null;
  });
  // Markdown: a hash and lines
  g.frame(43, 14, 19, 12);
  g.stamp(45, 17, ['.#.#.', '#####', '.#.#.', '#####', '.#.#.']);
  g.fill(52, 18, 8, 1, '#'); g.fill(52, 20, 7, 1, 'o'); g.fill(52, 22, 5, 1, 'o');
  // Data: braces
  g.frame(43, 28, 19, 12);
  const brace = ['.##', '##.', '##.', '#..', '##.', '##.', '.##'];
  g.stamp(45, 30, brace);
  g.stamp(57, 30, brace.map((l) => [...l].reverse().join('')));
  g.fill(50, 32, 2, 1, '#'); g.fill(53, 32, 3, 1, 'o');
  g.fill(50, 34, 2, 1, '#'); g.fill(53, 34, 2, 1, 'o');
  return g;
}

// The three drawings on the docs cards: 53 by 35 cells, so their dots are the size of the ones above.
const COLS = 53, ROWS = 35;

// Get started: a terminal with a prompt, and what came back.
export function terminal() {
  const g = new Dots(COLS, ROWS);
  g.frame(5, 5, 43, 26);
  g.fill(5, 5, 43, 4, '#');
  for (const c of [8, 11, 14]) g.fill(c, 6, 2, 2, 'o');
  g.stamp(10, 13, ['##...', '.##..', '..##.', '...##', '..##.', '.##..', '##...']);
  g.fill(18, 18, 9, 2, '#');
  g.fill(10, 24, 26, 1, 'o'); g.fill(10, 26, 19, 1, 'o');
  g.ghosts(0.55, 7, (c, r) => c < 4 || r < 4 || c > 48 || r > 31);
  return g;
}

// Guides: a route through three stops, hollow at the start and solid at the end.
export function route() {
  const g = new Dots(COLS, ROWS);
  const stops = [[10, 26, 0], [26, 9, 0.5], [42, 24, 1]];
  const line = (c0, r0, c1, r1) => {
    const n = Math.max(Math.abs(c1 - c0), Math.abs(r1 - r0));
    for (let i = 0; i <= n; i += 1) {
      const c = Math.round(c0 + ((c1 - c0) * i) / n), r = Math.round(r0 + ((r1 - r0) * i) / n);
      const k = (c - 10) / 32 > 0.5 ? '#' : 'o';
      g.set(c, r, k); g.set(c + 1, r, k);
    }
  };
  line(10, 26, 26, 9); line(26, 9, 42, 24);
  for (const [x, y, tone] of stops) g.fill(x - 7, y - 7, 15, 15, (c, r) => {
    const d = Math.hypot(c - x, r - y);
    if (d > 6.4) return d < 7.4 ? '.' : null;
    if (d > 5.3) return '#';
    return tone > threshold(c, r) ? '#' : tone ? 'o' : '.';
  });
  g.ghosts(0.5, 11);
  return g;
}

// Run it on a server: three machines in a rack, the lowest fully busy.
export function rack() {
  const g = new Dots(COLS, ROWS);
  [4, 14, 24].forEach((r, i) => {
    g.frame(7, r, 39, 8);
    g.fill(10, r + 2, 4, 4, (c, y) => ((c === 10 || c === 13) && (y === r + 2 || y === r + 5) ? null : '#'));
    g.fill(18, r + 2, 24, 4, (c, y) => ([0.25, 0.6, 1][i] > (c - 18) / 24 ? '#' : (c + y) % 2 ? null : 'o'));
  });
  g.ghosts(0.5, 5, (c) => c < 6 || c > 46);
  return g;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  save('drop', drop(), { color: WHITE, rows: true });
  save('window', browserWindow(), { color: BLOOD });
  save('outputs', outputs(), { color: BLOOD });
  for (const [name, dots] of [['terminal', terminal()], ['route', route()], ['rack', rack()]]) save(name, dots, { color: WHITE });
  // Tiles for fields of hollow dots behind panels and code windows.
  const tile = (color, opacity) => `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="none" stroke="${color}" stroke-opacity="${opacity}"><circle cx="7" cy="7" r="3.5"/></svg>\n`;
  writeFileSync(new URL('field-white.svg', out), tile(WHITE, 0.5));
  writeFileSync(new URL('field-blood.svg', out), tile(BLOOD, 0.24));
}
