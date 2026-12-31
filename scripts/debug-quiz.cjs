/* eslint-disable */
/* Debug quiz interaction flow. */
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const errors = [];
  page.on('pageerror', (err) => errors.push(String(err).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });

  await page.goto('http://localhost:3000/learn/llm-course', { waitUntil: 'networkidle', timeout: 90000 });
  console.log('page loaded, h1 =', await page.textContent('h1'));

  const start = page.getByRole('button', { name: 'Start quiz' }).first();
  console.log('start button visible:', await start.isVisible().catch(() => false));
  await start.click();
  await page.waitForTimeout(400);
  console.log('legend count:', await page.locator('legend').count());
  console.log('legend text:', (await page.locator('legend').first().textContent())?.slice(0, 60));

  for (let i = 0; i < 5; i++) {
    const radios = page.locator('fieldset button[role="radio"]');
    console.log(`Q${i + 1}: radios=${await radios.count()}`);
    await radios.first().click();
    await page.waitForTimeout(150);
    const nextBtn = page.getByRole('button', { name: 'Next', exact: true });
    const submitBtn = page.getByRole('button', { name: 'Submit', exact: true });
    if (await nextBtn.count()) {
      console.log(`Q${i + 1}: clicking Next`);
      await nextBtn.click();
    } else if (await submitBtn.count()) {
      console.log(`Q${i + 1}: clicking Submit`);
      await submitBtn.click();
    } else {
      console.log(`Q${i + 1}: NO BUTTON FOUND`);
    }
    await page.waitForTimeout(300);
  }
  await page.waitForTimeout(800);
  const resultCount = await page.locator('#quiz-result-heading, section[aria-labelledby="quiz-result-heading"]').count();
  console.log('result section count:', resultCount);
  const body = await page.textContent('body');
  console.log('has "scored":', /scored/.test(body), '| has Almost:', /Almost there/.test(body));
  console.log('localStorage:', await page.evaluate(() => localStorage.getItem('leadreach-learn-progress-v1')));
  console.log('errors:', errors.slice(0, 6));
  await browser.close();
})().catch((e) => { console.error('ERR', String(e).slice(0, 300)); process.exit(2); });
