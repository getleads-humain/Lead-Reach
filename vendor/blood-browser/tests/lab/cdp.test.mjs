import assert from 'node:assert/strict';
import test from 'node:test';
import { Browser, Connection } from './cdp.mjs';

for (const step of ['Target.createTarget', 'Target.attachToTarget']) {
  test(`dispose the new context when ${step} fails`, async () => {
    const browser = new Browser(), failure = new Error(step), disposed = [];
    browser.conn = {
      async send(method, params) {
        if (method === step) throw failure;
        if (method === 'Target.createBrowserContext') return { browserContextId: 'new' };
        if (method === 'Target.createTarget') return { targetId: 'tab' };
        if (method === 'Target.disposeBrowserContext') {
          disposed.push(params.browserContextId);
          throw new Error('already gone');
        }
      },
    };
    await assert.rejects(browser.page({ width: 800, height: 600 }), (error) => error === failure);
    assert.deepEqual(disposed, ['new']);
  });
}

test('failed sends leave only in-flight commands waiting for a response', async () => {
  const socket = { send() {} };
  const conn = new Connection(socket);
  const first = conn.send('Browser.getVersion');
  const circular = {};
  circular.self = circular;
  await assert.rejects(conn.send('Runtime.evaluate', circular), TypeError);
  socket.send = () => { throw new Error('send failed'); };
  await assert.rejects(conn.send('Page.enable'), /send failed/);
  assert.equal(conn.waiting.size, 1);
  socket.onmessage({ data: JSON.stringify({ id: 1, result: { product: 'test' } }) });
  assert.deepEqual(await first, { product: 'test' });
  assert.equal(conn.waiting.size, 0);
});
