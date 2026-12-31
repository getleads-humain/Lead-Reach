/* eslint-disable */
/* Isolate: does client-side navigation fail everywhere, and what is the SyntaxError? */
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const errors = [];
  page.on('pageerror', (err) => {
    errors.push(String(err.stack || err).slice(0, 400));
  });

  // 1. From /about → /pricing
  await page.goto('http://localhost:3000/about', { waitUntil: 'networkidle', timeout: 90000 });
  await page.getByRole('link', { name: 'Pricing', exact: true }).first().click();
  await page.waitForTimeout(2500);
  console.log('from /about, pricing click →', page.url());

  // 2. From /faq → /about
  await page.goto('http://localhost:3000/faq', { waitUntil: 'networkidle', timeout: 90000 });
  await page.getByRole('link', { name: 'About' }).first().click();
  await page.waitForTimeout(2500);
  console.log('from /faq, about click →', page.url());

  // 3. From /learn → /learn/llm-course (internal)
  await page.goto('http://localhost:3000/learn', { waitUntil: 'networkidle', timeout: 90000 });
  await page.locator('article h3 a').first().click();
  await page.waitForTimeout(2500);
  console.log('from /learn, course card click →', page.url());

  console.log('\nPAGE ERRORS (' + errors.length + '):');
  errors.forEach((e) => console.log('---\n', e));
  await browser.close();
})().catch((e) => { console.error('ERR', String(e).slice(0, 300)); process.exit(2); });
