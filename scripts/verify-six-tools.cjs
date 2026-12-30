#!/usr/bin/env node
/**
 * verify-six-tools.cjs — browser ground-truth audit of the six core tools.
 *
 * 1. Real login via /login UI (audit.probe@leadreach.test).
 * 2. Lands on /app; switches to each of the six views (dashboard,
 *    prospect-discovery, icp, campaigns, leads, agents) via the sidebar.
 * 3. For each view: waits for render, captures console errors, failed
 *    API requests, and checks for expected content anchors.
 * 4. Dumps cookies (correct supabase-ssr format) to /tmp/browser-cookies.json
 *    for the API-level probe.
 */
/* eslint-disable */
const { chromium } = require('playwright');

const VIEWS = [
  { key: 'dashboard', anchors: [/dashboard/i, /pipeline/i, /stat/i], label: 'Dashboard' },
  { key: 'prospect-discovery', anchors: [/discovery|prospect/i], label: 'Prospect Discovery' },
  { key: 'icp', anchors: [/icp|ideal customer|profile/i], label: 'ICP Builder' },
  { key: 'campaigns', anchors: [/campaign/i], label: 'Campaigns' },
  { key: 'leads', anchors: [/lead/i], label: 'Leads' },
  { key: 'agents', anchors: [/agent|workforce/i], label: 'Agents' },
];

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();

  const consoleErrors = [];
  const failedRequests = [];
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 160)); });
  page.on('requestfailed', r => failedRequests.push(`${r.method()} ${r.url().slice(0, 100)} ${r.failure()?.errorText}`));
  page.on('response', r => {
    if (r.status() >= 400) {
      failedRequests.push(`DETAIL4XX API ${r.status()} ${r.request().method()} ${r.url().slice(0, 120)}`);
    }
  });

  // ── 1. Login ──
  await page.goto('http://localhost:3000/login', { waitUntil: 'networkidle', timeout: 45000 });
  const emailInput = page.locator('input[type="email"]').first();
  await emailInput.fill('audit.probe@leadreach.test');
  await page.locator('input[type="password"]').first().fill('Audit-Probe-2026!');
  const signIn = page.locator('button:has-text("Sign"), button:has-text("Log"), button[type="submit"]').first();
  await signIn.click();
  try {
    await page.waitForURL(/\/(app|onboarding)/, { timeout: 30000 });
  } catch {
    console.log('LOGIN FAILED — url:', page.url());
    console.log('page text head:', (await page.textContent('body').catch(() => '')).slice(0, 300));
    await browser.close();
    process.exit(1);
  }
  console.log('LOGIN OK →', page.url());
  if (page.url().includes('onboarding')) {
    // complete onboarding quickly if it's a form, else reload /app
    const hasField = await page.locator('input').count();
    if (hasField > 0) {
      const inputs = page.locator('input:visible');
      const n = await inputs.count();
      for (let i = 0; i < n; i++) {
        await inputs.nth(i).fill('Audit').catch(() => {});
        if (i > 3) break;
      }
      const next = page.locator('button:has-text("Next"), button:has-text("Finish"), button:has-text("Complete"), button[type="submit"]').first();
      for (let i = 0; i < 5; i++) {
        if (!(await next.isVisible().catch(() => false))) break;
        await next.click().catch(() => {});
        await page.waitForTimeout(800);
      }
    }
    await page.goto('http://localhost:3000/app', { waitUntil: 'networkidle', timeout: 45000 });
  }
  await page.waitForTimeout(3000);
  console.log('AT /app →', page.url());

  // ── 2. Visit each view ──
  const report = [];
  for (const v of VIEWS) {
    const beforeErr = consoleErrors.length;
    const beforeReq = failedRequests.length;
    // navigate via sidebar button (aria/role or text)
    const nav = page.locator(`[data-view="${v.key}"], button:has-text("${v.label}"), a:has-text("${v.label}")`).first();
    let switched = false;
    if (await nav.isVisible().catch(() => false)) {
      await nav.click();
      switched = true;
    } else {
      // fallback: set the zustand store via localStorage rehydrate
      await page.evaluate(({ key, view }) => {
        const raw = localStorage.getItem(key);
        if (raw) {
          const s = JSON.parse(raw);
          s.state.activeView = view;
          localStorage.setItem(key, JSON.stringify(s));
        } else {
          localStorage.setItem(key, JSON.stringify({ state: { activeView: view }, version: 0 }));
        }
      }, { key: 'leadreach-store', view: v.key });
      await page.reload({ waitUntil: 'networkidle', timeout: 45000 });
      switched = true;
    }
    await page.waitForTimeout(4000);
    const text = (await page.textContent('body').catch(() => '')) || '';
    const anchorHit = v.anchors.some(a => a.test(text));
    const blank = text.trim().length < 200;
    report.push({
      view: v.label,
      switched,
      anchorHit,
      blank,
      textLen: text.trim().length,
      newConsoleErrors: consoleErrors.length - beforeErr,
      newFailedRequests: failedRequests.length - beforeReq,
      headline: text.trim().slice(0, 120).replace(/\s+/g, ' '),
    });
  }

  console.log('\n=== VIEW REPORT ===');
  for (const r of report) {
    console.log(JSON.stringify(r));
  }
  console.log('\n=== CONSOLE ERRORS (first 10) ===');
  consoleErrors.slice(0, 10).forEach(e => console.log('  •', e));
  console.log('\n=== FAILED REQUESTS (first 15) ===');
  failedRequests.slice(0, 15).forEach(e => console.log('  •', e));

  // ── 3. Dump cookies for API probes ──
  const cookies = await ctx.cookies();
  require('fs').writeFileSync('/tmp/browser-cookies.json', JSON.stringify(cookies, null, 2));
  console.log('\ncookies dumped:', cookies.map(c => c.name).join(', '));

  await page.screenshot({ path: '/tmp/last-view.png', fullPage: false });
  await browser.close();
})().catch(e => { console.error('CRASH', e); process.exit(1); });
