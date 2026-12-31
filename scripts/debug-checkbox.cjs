/* eslint-disable */
/* Get the full React console error + test checkbox in isolation. */
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') {
      console.log(`[${m.type()}] ${m.text().slice(0, 500)}\n---`);
    }
  });
  page.on('pageerror', (err) => console.log('PAGEERROR:', String(err).slice(0, 400), '\n---'));

  await page.goto('http://localhost:3000/learn/llm-course', { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(1500);

  const cb = page.locator('li button[role="checkbox"]').first();
  console.log('checkbox count:', await page.locator('li button[role="checkbox"]').count());
  await cb.click();
  await page.waitForTimeout(800);
  console.log('aria-checked:', await cb.getAttribute('aria-checked'));
  console.log('localStorage:', await page.evaluate(() => localStorage.getItem('leadreach-learn-progress-v1')));
  await browser.close();
})().catch((e) => { console.error('ERR', String(e).slice(0, 300)); process.exit(2); });
