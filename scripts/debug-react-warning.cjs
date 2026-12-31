/* eslint-disable */
/* Capture the full "state update on component that hasn't mounted" warning. */
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  page.on('console', (m) => {
    const t = m.text();
    if (/hasn't mounted yet|unmounted|setState/i.test(t)) {
      console.log('=== CONSOLE', m.type(), '===');
      console.log(t.slice(0, 1500));
    }
  });
  page.on('pageerror', (err) => {
    if (/SyntaxError/.test(err.message)) {
      console.log('=== PAGEERROR ===');
      console.log(String((err.stack || err.message)).slice(0, 600));
    }
  });

  await page.goto('http://localhost:3000/learn/llm-course', { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(6000);
  console.log('done course page');
  await page.goto('http://localhost:3000/learn', { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(4000);
  console.log('done learn page');
  await browser.close();
})().catch((e) => { console.error('ERR', String(e).slice(0, 300)); process.exit(2); });
