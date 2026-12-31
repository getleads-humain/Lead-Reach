/**
 * Full-surface sweep: all 18 sidebar views + internal consoles.
 * Captures per-view console errors, failed requests, and content size.
 * Usage: node scripts/sweep-all-surfaces.cjs
 */
/* eslint-disable */
const { chromium } = require('playwright');

const VIEWS = [
  'ai-assistant', 'dashboard', 'prospect-discovery', 'icp', 'campaigns', 'leads',
  'lifecycle', 'data-enrichment', 'connectors', 'agents', 'workforce', 'tokens',
  'setter', 'booking', 'messaging', 'outreach', 'analytics', 'reports',
];
const PAGES = ['/knowledge', '/email-ops', '/ai-hub', '/comms-ops', '/settings', '/admin'];

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const consoleErrors = [];
  const failedRequests = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 200)); });
  page.on('requestfailed', (r) => {
    const u = r.url();
    if (u.includes('_rsc=') || u.includes('favicon')) return; // prefetch aborts are benign
    failedRequests.push(`${r.method()} ${u.slice(0, 120)} — ${r.failure()?.errorText}`);
  });

  // Login
  await page.goto('http://localhost:3000/login', { waitUntil: 'networkidle', timeout: 45000 });
  await page.locator('input[type="email"]').first().fill('audit.probe@leadreach.test');
  await page.locator('input[type="password"]').first().fill('Audit-Probe-2026!');
  await page.locator('button[type="submit"]').first().click();
  await page.waitForURL(/\/app|\/onboarding/, { timeout: 30000 }).catch(() => {});
  if (page.url().includes('/onboarding')) {
    await page.goto('http://localhost:3000/app', { waitUntil: 'networkidle' });
  }
  console.log('LOGIN →', page.url());

  // Sidebar views
  console.log('\n=== SIDEBAR VIEWS ===');
  for (const v of VIEWS) {
    const e0 = consoleErrors.length, f0 = failedRequests.length;
    const nav = page.locator(`[data-view="${v}"], button:has-text("${v}"), a[href*="${v}"]`).first();
    let switched = false;
    if (await nav.isVisible().catch(() => false)) {
      await nav.click().catch(() => {});
      switched = true;
    } else {
      // fallback via zustand store
      await page.evaluate(({ view }) => {
        const k = 'leadreach-store';
        const raw = localStorage.getItem(k);
        if (raw) { const s = JSON.parse(raw); s.state.activeView = view; localStorage.setItem(k, JSON.stringify(s)); }
        else localStorage.setItem(k, JSON.stringify({ state: { activeView: view }, version: 0 }));
      }, { view: v });
      await page.reload({ waitUntil: 'networkidle', timeout: 45000 });
      switched = true;
    }
    await page.waitForTimeout(3500);
    const text = (await page.textContent('body').catch(() => '')) || '';
    console.log(JSON.stringify({
      view: v, switched, textLen: text.trim().length,
      consoleErrors: consoleErrors.length - e0, failedRequests: failedRequests.length - f0,
    }));
  }

  // Internal consoles
  console.log('\n=== INTERNAL CONSOLES ===');
  for (const p of PAGES) {
    const e0 = consoleErrors.length, f0 = failedRequests.length;
    const resp = await page.goto('http://localhost:3000' + p, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => null);
    await page.waitForTimeout(2500);
    const text = (await page.textContent('body').catch(() => '')) || '';
    console.log(JSON.stringify({
      page: p, status: resp?.status(), finalUrl: page.url().slice(21, 60), textLen: text.trim().length,
      consoleErrors: consoleErrors.length - e0, failedRequests: failedRequests.length - f0,
    }));
  }

  console.log('\n=== CONSOLE ERRORS ===');
  [...new Set(consoleErrors)].slice(0, 20).forEach((e) => console.log('  •', e));
  console.log('\n=== FAILED REQUESTS ===');
  [...new Set(failedRequests)].slice(0, 25).forEach((e) => console.log('  •', e));

  await browser.close();
})();
