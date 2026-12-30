// How the built site behaves in Chrome: tabs, copying, themes, search, the phone menu, layout shift,
// width and contrast. `node tests/page.mjs`, after a build and `npm ci` in tests/cdp (for Playwright).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from '../scripts/serve.mjs';

const { chromium } = createRequire(new URL('../../../tests/cdp/package.json', import.meta.url))('playwright-core');
const site = await serve();
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const open = async (path, o = {}) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'], ...o });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.problems = [];
  page.on('pageerror', (e) => page.problems.push(e.message));
  page.on('response', (r) => r.status() >= 400 && page.problems.push(`${r.status()} ${r.url()}`));
  await page.goto(site.url + path, { waitUntil: 'networkidle' });
  return page;
};
const checks = {
  async 'tabs by keyboard, and copying'() {
    const p = await open('/');
    const tabs = p.locator('#install [role=tab]');
    await tabs.first().focus();
    await p.keyboard.press('ArrowRight');
    assert.equal(await tabs.nth(1).getAttribute('aria-selected'), 'true');
    assert.equal(await p.locator('#install [role=tabpanel]').first().isVisible(), false);
    const copy = p.locator('#install [data-copy]');
    const copied = async (index) => {
      await tabs.nth(index).click();
      await copy.click();
      return p.evaluate(() => navigator.clipboard.readText());
    };
    assert.equal(await copied(0), 'curl -fsSL \\\n  https://raw.githubusercontent.com/context-dot-dev/blood-browser/main/install.sh | sh');
    assert.equal(await copied(1), 'npx -y @context-dot-dev/blood-browser html example.com\n\nnpx -y @context-dot-dev/blood-browser mcp');
    assert.equal(await copied(2), 'docker run --rm ghcr.io/context-dot-dev/blood-browser html example.com\n\ndocker run --rm -p 127.0.0.1:9222:9222 -e BLOOD_BROWSER_TOKEN=secret \\\n  ghcr.io/context-dot-dev/blood-browser');
    assert.equal(await copied(3), 'git clone git@github.com:context-dot-dev/blood-browser.git\ncd blood-browser\n\n./install.sh doctor\n\n./install.sh build');
    const example = p.locator('.work [role=tabpanel]').first();
    await p.locator('.work [data-copy]').click();
    assert.equal(await p.evaluate(() => navigator.clipboard.readText()), (await example.textContent()).trim());
  },
  async 'one theme for both parts of the site'() {
    const p = await open('/');
    await p.locator('[data-theme]').click();
    await p.goto(site.url + '/docs');
    assert.ok(await p.evaluate(() => document.documentElement.classList.contains('dark')));
    assert.deepEqual(p.problems, []);
  },
  async 'search finds a page without a server'() {
    const p = await open('/docs');
    // The server's "⌘" becomes "Ctrl" once React has attached, which is when the shortcut works.
    await p.locator('[data-search-full] kbd', { hasText: 'Ctrl' }).waitFor();
    await p.keyboard.press('Control+k');
    await p.locator('[role=dialog] input').fill('browser');
    await p.locator('[role=dialog] [role=option]').first().click();
    await p.waitForURL(/\/docs/);
    assert.deepEqual(p.problems, []);
  },
  async 'the phone menu opens and closes'() {
    const p = await open('/docs', { viewport: { width: 390, height: 844 } });
    await p.locator('#nd-subnav button:visible').last().click();
    await p.locator('#nd-sidebar-mobile a').first().waitFor();
    await p.keyboard.press('Escape');
  },
  async 'the landing page works without scripts'() {
    const p = await open('/', { javaScriptEnabled: false });
    assert.equal(await p.locator('.work [role=tabpanel] >> visible=true').count(), await p.locator('.work [role=tabpanel]').count());
  },
};
for (const path of ['/', '/docs']) for (const width of [320, 390, 768, 1440]) for (const colorScheme of ['light', 'dark']) {
  checks[`${path} at ${width} in ${colorScheme}: width, shift, contrast`] = async () => {
    const context = { viewport: { width, height: 800 }, colorScheme };
    const p = await open(path, context);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'scrolls sideways');
    const shift = await p.evaluate(() => new Promise((ok) => {
      let sum = 0;
      new PerformanceObserver((l) => l.getEntries().forEach((e) => (sum += e.value))).observe({ type: 'layout-shift', buffered: true });
      setTimeout(() => ok(sum), 200);
    }));
    assert.ok(shift < 0.01, `layout shift ${shift}`);
    assert.deepEqual(await p.evaluate(contrast), []);
  };
}
/** Text under WCAG AA against the nearest solid background: 4.5, or 3 from 24 px. */
function contrast() {
  const rgb = (s) => { const v = s.match(/[\d.]+/g).map(Number); return { c: v.slice(0, 3), a: v[3] ?? 1 }; };
  const lum = (c) => c.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const bad = new Set(), walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const e = n.parentElement, s = getComputedStyle(e);
    if (!n.data.trim() || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || !/^rgb/.test(s.color)) continue;
    let b = e, bg = { a: 0 };
    while (b && bg.a < 1) { const v = getComputedStyle(b).backgroundColor; if (/^rgb/.test(v)) bg = rgb(v); b = b.parentElement; }
    if (bg.a < 1) continue;
    const [x, y] = [lum(rgb(s.color).c), lum(bg.c)].sort((i, j) => j - i), ratio = (x + 0.05) / (y + 0.05);
    if (ratio < (parseFloat(s.fontSize) >= 24 ? 3 : 4.5)) bad.add(`${n.data.trim().slice(0, 30)}: ${ratio.toFixed(2)}, ${s.color} on ${bg.c}`);
  }
  return [...bad];
}
let failed = 0;
// Four at a time: more only makes a busy machine miss the time limits.
const queue = Object.entries(checks);
await Promise.all([1, 2, 3, 4].map(async () => {
  for (let c = queue.shift(); c; c = queue.shift()) {
    const [name, f] = c;
    try { await f(); console.log('ok   ' + name); } catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.message.slice(0, 700)}`); }
  }
}));
await browser.close();
site.close();
process.exit(failed ? 1 : 0);
