/* eslint-disable */
/* Trace what happens on panel link click - network level. */
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  page.on('request', (r) => {
    const u = r.url();
    if (u.includes('3000/') && !u.includes('_next/static')) {
      console.log('REQ', r.method(), u.replace('http://localhost:3000', ''));
    }
  });
  page.on('response', (r) => {
    const u = r.url();
    if (u.includes('3000/learn')) console.log('RES', r.status(), u.replace('http://localhost:3000', ''));
  });

  await page.goto('http://localhost:3000/', { waitUntil: 'networkidle', timeout: 90000 });
  await page.getByRole('button', { name: /Learn — open/i }).click();
  await page.waitForTimeout(700);

  // Try the university entrance link first
  const uni = page.locator('[role="dialog"] a[href="/learn"]').first();
  console.log('uni link count:', await uni.count());
  await uni.click();
  await page.waitForTimeout(3000);
  console.log('after uni click url:', page.url());
  await page.screenshot({ path: '/tmp/render/panel-nav-debug.png' });
  console.log('body has Course Catalog:', /Course Catalog|Learn AI/.test(await page.textContent('body') || ''));
  await browser.close();
})().catch((e) => { console.error('ERR', String(e).slice(0, 300)); process.exit(2); });
