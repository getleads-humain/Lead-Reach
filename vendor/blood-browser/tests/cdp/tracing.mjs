// timeout 60 node tests/cdp/tracing.mjs BIN
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { serve } from './server.mjs';
import { Cdp } from './cases-protocol.mjs';

async function run(flags, check) {
  const child = spawn(process.argv[2], flags);
  const clients = [];
  try {
    const lines = createInterface({ input: child.stderr });
    for await (const line of lines) {
      const match = /DevTools listening on (ws:\S+)/.exec(line);
      if (!match) continue;
      for (let i = 0; i < 2; ++i) clients.push(await Cdp.open(match[1]));
      await check(...clients);
      return;
    }
    assert.fail('No CDP endpoint');
  } finally {
    for (const client of clients) client.ws.terminate();
    if (child.exitCode === null && !child.signalCode) {
      const done = once(child, 'exit');
      child.kill();
      await done;
    }
  }
}

const start = page => page.send('Tracing.start', { categories: 'devtools.timeline' });
const end = page => page.send('Tracing.end');

await run(['--remote-debugging-port=0', '--no-first-page'], async (a, b) => {
  const first = await a.page();
  const second = await b.page();
  const other = await a.page();
  await first.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
  await first.send('Runtime.evaluate', {
    expression: `window.worker = new Worker(URL.createObjectURL(new Blob(['onmessage = () => {}'], {type: 'text/javascript'}))); void 0`,
  });
  const worker = (await first.wait('Target.attachedToTarget')).params;
  assert.equal(worker.targetInfo.type, 'worker');
  await assert.rejects(a.send('Tracing.start', {}, worker.sessionId), { code: -32601 });
  // The registration survives navigation; its target can be asleep.
  const server = await serve();
  try {
    await other.send('Page.enable');
    await other.send('Page.navigate', { url: server.base + '/sw-app/' });
    await other.wait('Page.loadEventFired');
    const registration = await other.send('Runtime.evaluate', {
      expression: "navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready)",
      awaitPromise: true,
    });
    assert.ok(!registration.exceptionDetails);
    const { targetInfos } = await a.send('Target.getTargets');
    const sw = targetInfos.find(t => t.type === 'service_worker');
    assert.ok(sw);
    const attached = await a.send('Target.attachToTarget', { targetId: sw.targetId, flatten: true });
    await other.send('Page.navigate', { url: 'about:blank' });
    await assert.rejects(a.send('Tracing.start', {}, attached.sessionId), { code: -32601 });
  } finally { server.close(); }
  // An unsupported target must not take the reservation.
  const pending = start(first);
  await assert.rejects(start(other), /already been started/);
  await pending;
  await assert.rejects(start(second), /already been started/);
  await assert.rejects(end(second), /not started/);
  await assert.rejects(start(first), /already been started/);
  await end(first);
  await start(second);

  await b.send('Target.detachFromTarget', { sessionId: second.sessionId });
  const { sessionId } = await b.send('Target.attachToTarget', { targetId: second.targetId, flatten: true });
  await b.send('Tracing.start', {}, sessionId);
  await b.send('Target.closeTarget', { targetId: second.targetId });
  await start(other);
  await other.send('Inspector.enable');
  other.send('Page.crash').catch(() => {});
  await other.wait('Inspector.targetCrashed');
  await start(first);
  await end(first);
});

await run(['serve', '--cdp', '--port=0'], async (a, b) => {
  const first = await a.page();
  const second = await b.page();
  await Promise.all([start(first), start(second)]);
  await assert.rejects(start(await a.page()), /already been started/);
  await Promise.all([end(first), end(second)]);
});
console.log('Tracing ownership: shared clients, detach, close, crash and private clients passed');
