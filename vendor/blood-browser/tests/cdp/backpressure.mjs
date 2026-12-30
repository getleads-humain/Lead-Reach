// node tests/cdp/backpressure.mjs BIN
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright-core';

const server = await chromium.launchServer({ executablePath: process.argv[2] });
const deadline = setTimeout(() => server.kill(), 8000);
try {
  const browser = await chromium.connect(server.wsEndpoint());
  const page = await browser.newPage();
  // Leave a second command too large for the socket while the worker is building a large reply.
  const body = 'z'.repeat(512 * 1024);
  const first = page.evaluate((size) => {
    const start = Date.now();
    while (Date.now() - start < 200) {}
    return 'z'.repeat(size);
  }, body.length);
  await sleep(40);
  const second = page.evaluate((text) => text.length, body);
  const [reply, length] = await Promise.all([first, second]);
  assert.equal(reply.length, body.length);
  assert.equal(length, body.length);
  assert.equal(await page.evaluate(() => 21 * 2), 42);
  console.log(JSON.stringify({ sent: length, received: reply.length, responsive: true }));
} finally {
  clearTimeout(deadline);
  await server.close();
}
