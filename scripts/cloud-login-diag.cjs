/* eslint-disable */
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text().slice(0, 150)); });
  page.on('requestfailed', (r) => logs.push('reqfail: ' + r.url().slice(0, 100) + ' ' + (r.failure()?.errorText || '')));
  page.on('response', (r) => { logs.push('resp' + r.status() + ': ' + r.url().slice(0, 110)); });
  await page.goto('https://leadreach-311u.zai-ai.site/login', { waitUntil: 'networkidle', timeout: 60000 });
  await page.locator('input[type="email"]').first().fill('audit.probe@leadreach.test');
  await page.locator('input[type="password"]').first().fill('Audit-Probe-2026!');
  await page.locator('button[type="submit"]').first().click();
  await page.waitForTimeout(10000);
  console.log('URL:', page.url());
  const txt = (await page.textContent('body')) || '';
  const alertMatch = txt.match(/(?:Invalid|error|failed|Error)[^<]{0,120}/i);
  console.log('alert-ish text:', alertMatch ? alertMatch[0] : '(none)');
  logs.filter(l => l.startsWith('resp') || l.includes('supabase') || l.includes('fail')).slice(-25).forEach((l) => console.log(l));
  await browser.close();
})().catch((e) => console.error('FAILED', e.message));
