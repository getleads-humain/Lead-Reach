/* eslint-disable */
/* Verify cloud site knowledge base with real login */
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.goto('https://leadreach-311u.zai-ai.site/login', { waitUntil: 'networkidle', timeout: 60000 });
  await page.locator('input[type="email"]').first().fill('audit.probe@leadreach.test');
  await page.locator('input[type="password"]').first().fill('Audit-Probe-2026!');
  await page.locator('button[type="submit"]').first().click();
  await page.waitForTimeout(8000);
  console.log('URL after submit:', page.url());
  const err = await page.textContent('body').catch(() => '');
  console.log('body head:', err.slice(0, 400).replace(/\\s+/g, ' '));
  console.log('LOGIN →', page.url());

  const stats = await page.evaluate(async () => {
    const r = await fetch('/api/knowledge?action=stats');
    return { status: r.status, body: await r.json() };
  });
  console.log('KNOWLEDGE STATS:', stats.status, JSON.stringify(stats.body).slice(0, 300));

  await page.goto('https://leadreach-311u.zai-ai.site/knowledge', { waitUntil: 'networkidle', timeout: 60000 });
  const text = (await page.textContent('body')) || '';
  console.log('PAGE /knowledge textLen:', text.trim().length);
  console.log('mentions documents:', /document|Document/.test(text), '| mentions 2[0-9][0-9]:', /2[5-9][0-9]/.test(text));
  await browser.close();
})().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
