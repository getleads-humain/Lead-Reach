// Pictures of the built site for review: every width in both themes, into shots/ (not committed).
//   node scripts/shots.mjs [--pages /,/docs] [--widths 1440,768,390] [--out DIR]
import { mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const here = path.dirname(fileURLToPath(import.meta.url));
// Playwright comes from the browser's own DevTools tests: (cd tests/cdp && npm ci).
const { chromium } = createRequire(path.join(here, '../../../tests/cdp/package.json'))('playwright-core');
const out = path.resolve(arg('out', path.join(here, '../shots')));
mkdirSync(out, { recursive: true });

const site = await serve();
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const jobs = arg('pages', '/,/docs').split(',').flatMap((p) => arg('widths', '1440,768,390').split(',').flatMap((w) => ['light', 'dark'].map((t) => ({ p, w: Number(w), t }))));
let bad = 0;
await Promise.all(jobs.map(async ({ p, w, t }) => {
  const context = await browser.newContext({ viewport: { width: w, height: w > 700 ? 900 : 844 }, colorScheme: t, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.on('pageerror', (e) => { bad++; console.log(`${p} ${w} ${t}: ${e.message}`); });
  await page.goto(site.url + p, { waitUntil: 'networkidle' });
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (wide > 0) { bad++; console.log(`${p} ${w} ${t}: ${wide}px too wide`); }
  // Lazy pictures load when they come near the window.
  await page.evaluate(async () => { for (const i of document.images) i.loading = 'eager'; await Promise.all([...document.images].map((i) => i.decode().catch(() => {}))); });
  const name = path.join(out, `${p === '/' ? 'home' : p.slice(1).replaceAll('/', '-')}-${w}-${t}`);
  // Chrome repeats itself in pictures taller than 8,192 px, so a long page comes in parts.
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (const part of ['', '-1', '-2', '-3', '-4']) rmSync(`${name}${part}.png`, { force: true });
  for (let y = 0, i = 1; y < height; y += 6000, i++) {
    await page.screenshot({ path: `${name}${height > 6000 ? `-${i}` : ''}.png`, fullPage: true, clip: { x: 0, y, width: w, height: Math.min(6000, height - y) } });
  }
  await context.close();
}));
await browser.close();
site.close();
console.log(`${jobs.length} pictures in ${out}`);
process.exit(bad ? 1 : 0);
