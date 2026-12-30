// node tests/cdp/coverage-intervals.mjs BIN (Node 22+)
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { Connection } from '../lab/cdp.mjs';
import { serve } from './server.mjs';

const child = spawn(process.argv[2], ['--remote-debugging-port=0', 'about:blank']);
const timeout = setTimeout(() => child.kill(), 30000);
let c;
try {
  for await (const line of createInterface({ input: child.stderr })) {
    const match = /DevTools listening on (ws:\S+)/.exec(line);
    if (match) { c = await Connection.open(match[1]); break; }
  }
  assert.ok(c, 'No CDP endpoint');
  const { targetId } = await c.send('Target.createTarget', { url: 'about:blank' });
  const attach = async () => {
    const { sessionId } = await c.send('Target.attachToTarget', { targetId, flatten: true });
    await c.send('Profiler.enable', {}, sessionId);
    return (method, params) => c.send(method, params, sessionId);
  };
  const page = await attach();
  const run = async expression => {
    const { exceptionDetails } = await page('Runtime.evaluate', { expression });
    assert.equal(exceptionDetails, undefined);
  };
  const source = `/* 🩸 */ function render(n){return n+1}
function save(){window.saved=true}
function idle(){}
function* steps(){yield 1;yield 2}
render(1);var it=steps();it.next();
//# sourceURL=dashboard.js`;
  await run(source);

  const start = send => send('Profiler.startPreciseCoverage', { callCount: false, detailed: false });
  const hits = async (send, method = 'Profiler.takePreciseCoverage') => {
    const { result } = await send(method);
    const script = result.find(s => s.url === 'dashboard.js');
    assert.ok(script);
    const names = [];
    for (const { functionName, ranges, isBlockCoverage } of script.functions) {
      assert.equal(isBlockCoverage, false);
      const [{ count, startOffset, endOffset }] = ranges;
      assert.ok(count === 0 || count === 1);
      if (count) names.push(functionName);
      if (functionName === 'render') {
        assert.equal(source.slice(startOffset, endOffset), 'function render(n){return n+1}');
      }
    }
    return names;
  };
  // Restoring a page must not rewind a profiler session or reuse hits from
  // functions that only existed in the discarded branch.
  await page('Blood.checkpoint');
  await start(page);
  await run('render(2)');
  await page('Blood.restore');
  assert.deepEqual(await hits(page), ['render']);
  assert.deepEqual(await hits(page), []);
  await run('save(); function discarded(){} discarded()\n//# sourceURL=discarded.js');
  await page('Blood.restore');
  await run('function replacement(){}\n//# sourceURL=replacement.js');
  const restored = (await page('Profiler.takePreciseCoverage')).result;
  assert.ok(!restored.some(s => s.url === 'discarded.js'));
  const fresh = restored.find(s => s.url === 'replacement.js');
  assert.equal(fresh?.functions.find(f => f.functionName === 'replacement')?.ranges[0].count, 0);
  const kept = restored.find(s => s.url === 'dashboard.js');
  assert.deepEqual(kept.functions.filter(f => f.ranges[0].count).map(f => f.functionName), ['save']);
  await page('Blood.restore');
  assert.deepEqual(await hits(page), []);
  await page('Profiler.stopPreciseCoverage');

  await start(page);
  assert.deepEqual(await hits(page), []); // setup is outside the interval
  await run('render(2);render(3);save()');
  assert.deepEqual(await hits(page, 'Profiler.getBestEffortCoverage'), ['', 'render', 'save', 'steps']);
  assert.deepEqual(await hits(page), ['render', 'save']);
  await run('render(4)');
  assert.deepEqual(await hits(page), ['render']);
  assert.deepEqual(await hits(page), []);

  const other = await attach();
  await run('save()');
  await start(other);
  await run('[1, 2].map(render)');
  assert.deepEqual(await hits(other), ['render']);
  await other('Profiler.stopPreciseCoverage');
  await assert.rejects(hits(other), /not been started/);
  assert.deepEqual(await hits(page), ['render', 'save']);
  await run('it.next()');
  assert.deepEqual(await hits(page), ['steps']);
  await page('Profiler.disable');
  await assert.rejects(hits(page), /not been started/);
  await run('save()');
  await page('Profiler.enable');
  await start(page);
  assert.deepEqual(await hits(page), []);
  // An interval begun in the old document must include the new script's top level.
  await page('Page.enable');
  const loaded = new Promise(resolve => c.listeners.add(event => {
    if (event.method === 'Page.loadEventFired') resolve();
  }));
  const html = '<script>function warm(n){return n ? n * warm(n-1) : 1} function cold(){} warm(4);\n//# sourceURL=dashboard.js\n</script>';
  await page('Page.navigate', { url: 'data:text/html,' + encodeURIComponent(html) });
  await loaded;
  assert.deepEqual(await hits(page), ['', 'warm']);
  await run('warm(5)');
  assert.deepEqual(await hits(page), ['warm']);
  await page('Profiler.stopPreciseCoverage');

  // A service-worker session moves to the page's sleeping list on navigation.
  // Its interval must keep recording both the wake-up script and later work,
  // and stop must disable recording after it sleeps again.
  const server = await serve();
  try {
    const { targetId: workerPageId } = await c.send('Target.createTarget', { url: 'about:blank' });
    const workerPageSession = (await c.send('Target.attachToTarget', { targetId: workerPageId, flatten: true })).sessionId;
    const workerPage = (method, params) => c.send(method, params, workerPageSession);
    await workerPage('Page.enable');
    // A local page can finish loading before the navigate response arrives.
    const workerLoaded = new Promise(resolve => {
      const onLoad = event => {
        if (event.method !== 'Page.loadEventFired' || event.sessionId !== workerPageSession) return;
        c.listeners.delete(onLoad);
        resolve();
      };
      c.listeners.add(onLoad);
    });
    await workerPage('Page.navigate', { url: server.base + '/sw-app/' });
    await workerLoaded;
    await workerPage('Runtime.evaluate', { expression: "navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready)", awaitPromise: true });
    const { targetInfos } = await c.send('Target.getTargets');
    const sw = targetInfos.find(t => t.type === 'service_worker');
    assert.ok(sw, 'service worker target');
    const { sessionId: swSession } = await c.send('Target.attachToTarget', { targetId: sw.targetId, flatten: true });
    const worker = (method, params) => c.send(method, params, swSession);
    await worker('Profiler.enable');
    await worker('Profiler.startPreciseCoverage');
    await workerPage('Page.navigate', { url: 'about:blank' });
    // This command wakes it; startup and evaluation must be observed.
    await worker('Runtime.evaluate', { expression: 'function afterWake(){return 1} afterWake()\n//# sourceURL=sw-wake.js' });
    const { result: workerResult } = await worker('Profiler.takePreciseCoverage');
    const woke = workerResult.find(s => s.functions.some(f => f.functionName === 'afterWake'));
    assert.ok(woke?.functions.some(f => f.functionName === 'afterWake' && f.ranges[0].count === 1));
    await worker('Profiler.stopPreciseCoverage');
    await workerPage('Page.navigate', { url: server.base + '/sw-app/' });
    await workerPage('Page.navigate', { url: 'about:blank' });
    await assert.rejects(worker('Profiler.takePreciseCoverage'), /not been started/);
  } finally { server.close(); }
  console.log('Precise coverage intervals, warm calls, UTF-16 ranges, independent sessions and sleeping service workers passed');
} finally {
  clearTimeout(timeout);
  c?.ws.close();
  if (child.exitCode === null && !child.signalCode) {
    const done = once(child, 'exit');
    child.kill();
    await done;
  }
}
