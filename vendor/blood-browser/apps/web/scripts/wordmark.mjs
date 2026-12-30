// Draws "blood browser" in dots for the footer: the first word hollow, the second solid. The letters come
// from the site's own font, measured by Chrome, so this one needs Chrome and tests/cdp's Playwright.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { Dots } from '../lib/dots.mjs';

const { chromium } = createRequire(new URL('../../../tests/cdp/package.json', import.meta.url))('playwright-core');
const font = readFileSync(new URL('../public/fonts/rethink-sans.woff2', import.meta.url)).toString('base64');
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage();
/** How much of each cell the word covers, 0 to 1, by rows. `em` is the font size in cells. */
const cover = (word, em) => page.evaluate(async ([word, em, font]) => {
  const face = new FontFace('W', `url(data:font/woff2;base64,${font})`, { weight: '400 800' });
  document.fonts.add(await face.load());
  const S = 8, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
  const set = () => { x.font = `800 ${em * S}px W`; x.letterSpacing = `${S}px`; };
  set();
  const cols = Math.ceil(x.measureText(word).width / S) + 2, rows = Math.ceil(em * 0.82);
  c.width = cols * S; c.height = rows * S; set();
  x.fillText(word, S, Math.round(em * 0.77) * S);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  return Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, q) => {
    let n = 0;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) n += d[((r * S + j) * c.width + q * S + i) * 4 + 3];
    return n / (255 * S * S);
  }));
}, [word, em, font]);

// "blood" is hollow and "browser" solid. The step falls in the gap between them, with nothing mixed.
for (const [word, kind] of [['blood', 'o'], ['browser', '#']]) {
  const rows = await cover(word, 26), cols = rows[0].length;
  const g = new Dots(cols, rows.length);
  g.each((c, r) => { if (rows[r][c] >= 0.5) g.set(c, r, kind); });
  // A single dot past the side of a round letter is rounding, not shape.
  const lone = [];
  g.each((c, r, k) => { if (k !== '.' && g.get(c, r - 1) === '.' && g.get(c, r + 1) === '.' && (g.get(c - 1, r) === '.' || g.get(c + 1, r) === '.')) lone.push([c, r]); });
  for (const [c, r] of lone) g.set(c, r, '.');
  const svg = g.svg({ color: '#fff' });
  writeFileSync(new URL(`../public/art/word-${word}.svg`, import.meta.url), svg + '\n');
  console.log(`word-${word}.svg ${cols * 14}x${rows.length * 14}, ${cols}x${rows.length} cells`);
  if (process.argv.includes('--print')) console.log(g.toString());
}
await browser.close();
