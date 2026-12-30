// Playwright and Puppeteer against a running container: node tests/docs/oneline.mjs WS_URL
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const need = createRequire(new URL('../cdp/package.json', import.meta.url));
const { chromium } = need('playwright-core');
const puppeteer = (m => m.default ?? m)(await import(need.resolve('puppeteer-core')));
const page1 = 'data:text/html,<title>Tea</title><button onclick="this.textContent=1">0</button>';
const first = await chromium.connectOverCDP(process.argv[2]);
const p = await first.newPage();
await p.goto(page1); await p.locator('button').click();
assert.equal(await p.locator('button').textContent(), '1');
assert((await p.screenshot()).length > 500);
await first.close();
const second = await puppeteer.connect({ browserWSEndpoint: process.argv[2] });
const q = await second.newPage();
await q.goto(page1); assert.equal(await q.title(), 'Tea');
await q.close(); await second.disconnect();
console.log('Playwright and Puppeteer: ok');
