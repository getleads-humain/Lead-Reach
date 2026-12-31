/* eslint-disable */
/* Debug hub panel link navigation. */
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const errors = [];
  page.on('pageerror', (err) => errors.push(String(err).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });

  await page.goto('http://localhost:3000/', { waitUntil: 'networkidle', timeout: 90000 });
  await page.getByRole('button', { name: /Learn — open/i }).click();
  await page.waitForTimeout(600);
  const dialogCount = await page.locator('[role="dialog"]').count();
  console.log('dialog count:', dialogCount);
  const navLinks = await page.locator('[role="dialog"] nav a').count();
  console.log('nav links:', navLinks);
  if (navLinks) {
    const first = page.locator('[role="dialog"] nav a').first();
    console.log('first link text:', (await first.textContent())?.trim().slice(0, 40));
    console.log('first link href:', await first.getAttribute('href'));
    await first.click();
    await page.waitForTimeout(2500);
    console.log('url now:', page.url());
  }
  console.log('errors:', errors.slice(0, 5));
  await browser.close();
})().catch((e) => { console.error('ERR', String(e).slice(0, 300)); process.exit(2); });
