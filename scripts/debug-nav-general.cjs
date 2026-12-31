/* eslint-disable */
/* Test client-side navigation generally on the landing page. */
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  page.on('pageerror', (err) => console.log('PAGEERROR:', String(err).slice(0, 300)));
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') console.log(`[${m.type()}]`, m.text().slice(0, 200));
  });

  await page.goto('http://localhost:3000/', { waitUntil: 'networkidle', timeout: 90000 });

  // 1) header nav link (Features - same page anchor), skip.
  // 2) Try "Launch Platform" → /app
  const launch = page.getByRole('link', { name: /Launch Platform/i }).first();
  console.log('launch link:', await launch.getAttribute('href'));
  await launch.click();
  await page.waitForTimeout(2500);
  console.log('url after Launch Platform click:', page.url());

  // 3) try footer "Pricing" link
  await page.goto('http://localhost:3000/', { waitUntil: 'networkidle', timeout: 90000 });
  const pricing = page.getByRole('link', { name: 'Pricing', exact: true }).first();
  console.log('pricing link href:', await pricing.getAttribute('href'));
  await pricing.click();
  await page.waitForTimeout(2500);
  console.log('url after Pricing click:', page.url());

  // 4) now the wheel panel link again, with long wait
  await page.goto('http://localhost:3000/', { waitUntil: 'networkidle', timeout: 90000 });
  await page.getByRole('button', { name: /Learn — open/i }).click();
  await page.waitForTimeout(700);
  await page.locator('[role="dialog"] a[href="/learn"]').first().click();
  for (const ms of [500, 1500, 3000]) {
    await page.waitForTimeout(ms);
    console.log(`url after +${ms}ms:`, page.url());
  }
  const h1 = await page.textContent('h1');
  console.log('h1:', h1?.slice(0, 60));
  await page.screenshot({ path: '/tmp/render/nav-debug.png' });
  await browser.close();
})().catch((e) => { console.error('ERR', String(e).slice(0, 300)); process.exit(2); });
