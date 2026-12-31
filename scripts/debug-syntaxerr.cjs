/* eslint-disable */
/* Capture the exact SyntaxError source on the landing page. */
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  page.on('pageerror', (err) => {
    console.log('PAGEERROR name:', err.name, '| message:', err.message.slice(0, 200));
    console.log('stack:', String(err.stack || '').slice(0, 600));
  });
  await page.goto('http://localhost:3000/', { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(4000);
  // try nav
  await page.getByRole('link', { name: 'Pricing', exact: true }).first().click().catch((e) => console.log('click err', String(e).slice(0, 100)));
  await page.waitForTimeout(2500);
  console.log('url:', page.url());
  await browser.close();
})().catch((e) => { console.error('ERR', String(e).slice(0, 300)); process.exit(2); });
