// node tests/cdp/run.mjs --browser PATH --lib storage-replication --jobs 1
import { createServer } from 'node:http';
export const cases = [];
const t = (name, fn) => cases.push({ name, fn });

t('localStorage retains a peer write while another tab is blocked in script', async ({ page, context, eq }) => {
  let entered, release;
  const waiting = new Promise(resolve => { entered = resolve; });
  const site = createServer((req, res) => {
    if (req.url === '/gate') { release = () => { if (!res.writableEnded) res.end('go'); }; entered(); return; }
    res.setHeader('content-type', 'text/html');
    res.end('<title>storage</title>');
  });
  await new Promise(resolve => site.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${site.address().port}`;
  try {
    const peer = await context.newPage();
    await page.goto(origin); await peer.goto(origin);
    for (const p of [page, peer]) await p.evaluate(() => {
      // Open the storage area in both tabs before the first peer mutation.
      void localStorage.length;
      window.storageEvents = [];
      addEventListener('storage', e => storageEvents.push([e.key, e.newValue]));
    });
    const slow = page.evaluate(() => {
      const request = new XMLHttpRequest();
      request.open('GET', '/gate', false); request.send();
      localStorage.slow = 'one';
    });
    await waiting;
    await peer.evaluate(() => { localStorage.quick = 'two'; });
    release(); await slow;
    for (const p of [page, peer]) {
      await p.waitForFunction(() => localStorage.slow === 'one' && localStorage.quick === 'two');
      await p.waitForFunction(() => localStorage.key(0) === 'quick' && localStorage.key(1) === 'slow');
      eq(await p.evaluate(() => Object.keys(localStorage)), ['quick', 'slow']);
    }
    await page.waitForFunction(() => storageEvents.length === 1);
    await peer.waitForFunction(() => storageEvents.length === 1);
    eq(await page.evaluate(() => storageEvents), [['quick', 'two']]);
    eq(await peer.evaluate(() => storageEvents), [['slow', 'one']]);
    const beforeClear = await context.newPage(); await beforeClear.goto(origin);
    eq(await beforeClear.evaluate(() => Object.keys(localStorage)), ['quick', 'slow']);
    await page.evaluate(() => { storageEvents = []; localStorage.same = 'first'; });
    await peer.waitForFunction(() => localStorage.same === 'first' && storageEvents.length === 2);
    await peer.evaluate(() => { storageEvents = []; localStorage.same = 'last'; });
    await page.waitForFunction(() => localStorage.same === 'last' && storageEvents.length === 1);
    eq(await page.evaluate(() => storageEvents), [['same', 'last']]);
    eq(await peer.evaluate(() => storageEvents), []);
    await peer.evaluate(() => localStorage.removeItem('quick'));
    for (const p of [page, peer]) {
      await p.waitForFunction(() => localStorage.quick === undefined);
      eq(await p.evaluate(() => localStorage.slow), 'one');
    }
    await page.evaluate(() => localStorage.clear());
    await peer.waitForFunction(() => localStorage.length === 0);
    await beforeClear.waitForFunction(() => localStorage.length === 0);
    const fresh = await context.newPage(); await fresh.goto(origin);
    eq(await fresh.evaluate(() => localStorage.length), 0);
  } finally {
    release?.();
    site.closeAllConnections();
    await new Promise(resolve => site.close(resolve));
  }
});
