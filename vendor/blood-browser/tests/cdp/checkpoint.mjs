// node tests/cdp/checkpoint.mjs BIN
import assert from 'node:assert/strict';
import path from 'node:path';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ executablePath: path.resolve(process.argv[2]) });
try {
  const page = await browser.newPage();
  const session = await page.context().newCDPSession(page);
  const restore = () => session.send('Blood.restore');
  await assert.rejects(restore, /checkpoint/);
  await page.setContent('<button>Seed</button>');
  await page.evaluate(() => {
    const button = document.querySelector('button');
    const bytes = new Uint8Array([7]);
    let count = 0;
    button.onclick = () => {
      bytes[0] += ++count;
      button.textContent = count + ':' + bytes[0];
    };
  });
  await session.send('Blood.checkpoint');
  const other = await page.context().newCDPSession(page);
  await assert.rejects(other.send('Blood.restore'), /checkpoint/);
  await other.detach();
  const branches = [];
  for (const n of [3, 1, 2]) {
    await restore();
    const result = await page.evaluate((n) => {
      const button = document.querySelector('button');
      const labels = [button.textContent];
      for (let i = 0; i < n; i++) {
        button.click();
        labels.push(button.textContent);
      }
      return labels.join(',');
    }, n);
    branches.push(result);
  }
  assert.deepEqual(branches, ['Seed,1:8,2:10,3:13', 'Seed,1:8', 'Seed,1:8,2:10']);
  await page.goto('data:text/html,<p>new document</p>');
  await assert.rejects(restore, /checkpoint/);
  // Keep one idle callback pending until the checkpoint command reaches the page.
  await Promise.all([
    session.send('Runtime.evaluate', {
      expression: `window.idle = null;
        window.until = Date.now() + 100;
        requestIdleCallback(function again(deadline) {
          if (Date.now() < until) requestIdleCallback(again, {timeout: 300});
          else window.idle = [deadline.didTimeout, deadline.timeRemaining()];
        }, {timeout: 300})`,
    }),
    session.send('Blood.checkpoint'),
  ]);
  await page.waitForTimeout(400);
  await restore();
  await page.waitForFunction(() => window.idle !== null, null, { timeout: 3000 });
  const idle = await page.evaluate(() => window.idle);

  await page.route('http://localhost/checkpoint', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<p>db</p>' }),
  );
  await page.goto('http://localhost/checkpoint');
  await page.evaluate(async () => {
    const open = indexedDB.open('inventory', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('items');
    window.db = await new Promise((resolve, reject) => {
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    window.item = (value) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('items', value ? 'readwrite' : 'readonly');
        const store = tx.objectStore('items');
        if (value) store.put(value, 'key');
        const read = store.get('key');
        tx.oncomplete = () => resolve(read.result);
        tx.onabort = () => reject(tx.error);
      });
    await item('before');
  });
  await session.send('Blood.checkpoint');
  await restore();
  assert.equal(await page.evaluate(() => item('after')), 'after');
  const rejected = await restore().then(
    () => false,
    (e) => /IndexedDB/.test(e.message),
  );
  const persisted = await page.evaluate(() => item());
  console.log(
    JSON.stringify({
      branches,
      idle,
      rejected,
      persisted,
      crossSession: 'rejected',
      afterNavigation: 'rejected',
    }),
  );
  assert.equal(rejected, true);
  assert.equal(persisted, 'after');
  assert.equal(idle[0], false);
  assert.ok(idle[1] > 0);
  await session.send('Blood.checkpoint');
  await restore();
  assert.equal(await page.evaluate(() => item()), 'after');

  // Checkpoint a page without scripts straight after navigation. Playwright
  // first injects its helpers in the branch, so they are missing from the
  // restored heap: restore must replace the contexts that held them.
  const plain = await browser.newPage();
  const ps = await plain.context().newCDPSession(plain);
  await plain.route('http://localhost/plain', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<input id=i value=init>' }),
  );
  await plain.goto('http://localhost/plain');
  await ps.send('Blood.checkpoint');
  await plain.fill('#i', 'typed');
  await plain.evaluate(() => setTimeout(() => (window.fired = true), 50));
  await plain.waitForFunction(() => window.fired, null, { timeout: 3000 });
  const contexts = [];
  await ps.send('Runtime.enable');
  ps.on('Runtime.executionContextCreated', (e) => contexts.push(e.context.id));
  await ps.send('Blood.restore');
  assert.equal(contexts.length > 0, true);
  assert.equal(await plain.inputValue('#i', { timeout: 3000 }), 'init');
  await plain.fill('#i', 'again', { timeout: 3000 });
  await plain.evaluate(() => setTimeout(() => (window.fired = true), 50));
  await plain.waitForFunction(() => window.fired, null, { timeout: 3000 });
  await ps.send('Blood.restore');
  assert.equal(await plain.inputValue('#i', { timeout: 3000 }), 'init');
  await ps.send('Blood.begin');
  await assert.rejects(ps.send('Blood.checkpoint'), /\(observation\)/);
  await ps.send('Blood.end');

  // Layout and media queries in the copy were computed for its viewport.
  const size = plain.viewportSize();
  await ps.send('Blood.checkpoint');
  await plain.setViewportSize({ width: 900, height: 600 });
  await assert.rejects(ps.send('Blood.restore'), /viewport/);
  await plain.setViewportSize(size);
  await plain.emulateMedia({ colorScheme: 'dark' });
  await assert.rejects(ps.send('Blood.restore'), /media/);
  await plain.emulateMedia({ colorScheme: 'light' });
  await ps.send('Blood.restore');
  assert.deepEqual(await plain.evaluate(() => [innerWidth, innerHeight]), [size.width, size.height]);
} finally {
  await browser.close();
}
