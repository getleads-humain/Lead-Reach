/* eslint-disable @typescript-eslint/no-require-imports -- playwright uses CommonJS require */
/* Screenshot key learn pages for visual verification. */
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const shots = [
    ['/learn', 'learn-home'],
    ['/learn/llm-course', 'learn-llm-course'],
    ['/learn/agents-course', 'learn-agents-course'],
    ['/', 'landing-wheel'],
    ['/about', 'about-wheel'],
  ];
  for (const [path, name] of shots) {
    try {
      await page.goto('http://localhost:3000' + path, { waitUntil: 'networkidle', timeout: 90000 });
      await page.waitForTimeout(2500);
      await page.screenshot({ path: `/tmp/render/${name}.png`, fullPage: false });
      console.log('OK', name);
    } catch (e) {
      console.log('FAIL', name, e.message.slice(0, 100));
    }
  }
  // Scroll course page to syllabus area
  try {
    await page.goto('http://localhost:3000/learn/llm-course', { waitUntil: 'networkidle', timeout: 90000 });
    await page.evaluate(() => document.querySelector('section[aria-labelledby="syllabus-heading"]')?.scrollIntoView());
    await page.waitForTimeout(800);
    await page.screenshot({ path: '/tmp/render/learn-syllabus.png' });
    console.log('OK learn-syllabus');
  } catch (e) {
    console.log('FAIL syllabus', e.message.slice(0, 100));
  }
  await browser.close();
})();
