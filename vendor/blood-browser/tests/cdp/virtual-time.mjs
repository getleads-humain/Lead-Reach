// node tests/cdp/virtual-time.mjs BIN
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { withPage } from '../platform/browser.mjs';

await withPage('data:text/html,<p>ready', async ({ page, log, sessionId, send }) => {
  const policy = params => page('Emulation.setVirtualTimePolicy', params);
  const evaluate = async expression => {
    const { result, exceptionDetails } = await page('Runtime.evaluate', { expression, returnByValue: true });
    assert.equal(exceptionDetails, undefined);
    return result.value;
  };
  const expired = () => log.filter(e => e.method === 'Emulation.virtualTimeBudgetExpired');
  const { targetInfo } = await page('Target.getTargetInfo');
  await send('Target.attachToTarget', { targetId: targetInfo.targetId, flatten: true });
  for (const params of [
    { policy: 'pause', budget: 1 }, { policy: 'advance' }, { policy: 'advance', budget: -1 },
    { policy: 'advance', budget: 600001 }, { policy: 'pauseIfNetworkFetchesPending' },
    { policy: 'pause', initialVirtualTime: 1 },
  ]) await assert.rejects(policy(params));
  const { virtualTimeTicksBase } = await policy({ policy: 'pause' });
  assert.ok(Number.isFinite(virtualTimeTicksBase));
  const advance = async budget => {
    const before = expired().length;
    const result = await policy({ policy: 'advance', budget });
    assert.equal(result.virtualTimeTicksBase, virtualTimeTicksBase);
    assert.equal(expired().length, before + 1);
    assert.equal(expired().at(-1).sessionId, sessionId);
  };
  await evaluate(`
    var start = Date.now(), perf = performance.now(), hits = [], frames = 0;
    var mockRequest = () => hits.push(Date.now() - start);
    clearTimeout(setTimeout(mockRequest, 100));
    setTimeout(() => Promise.resolve().then(mockRequest), 300);
    requestAnimationFrame(() => frames++);
    var ticks = 0, interval = setInterval(() => {
      if (++ticks === 3) clearInterval(interval);
    }, 100);
    void 0
  `);
  const read = () => evaluate('[Date.now()-start, Math.round(performance.now()-perf), hits, ticks, frames]');
  // Pass the debounce boundary on the wall clock.
  await sleep(350);
  assert.deepEqual(await read(), [0, 0, [], 0, 0]);
  assert.equal(expired().length, 0);
  await advance(299);
  assert.deepEqual(await read(), [299, 299, [], 2, 1]);
  await advance(1);
  assert.deepEqual(await read(), [300, 300, [300], 3, 1]);
  await advance(1000);
  assert.deepEqual(await read(), [1300, 1300, [300], 3, 1]);

  await evaluate('function again() { setTimeout(again, 0) } again()');
  await assert.rejects(policy({ policy: 'advance', budget: 1 }), /before the budget expired/);
  assert.equal(expired().length, 3);
  assert.equal(await evaluate('Date.now()-start'), 1300);
});
console.log('bounded virtual time OK');

await withPage('data:text/html,<p>idle', async ({ page }) => {
  const policy = params => page('Emulation.setVirtualTimePolicy', params);
  const evaluate = async expression => (await page('Runtime.evaluate', { expression, returnByValue: true })).result.value;
  await policy({ policy: 'pause' });
  await evaluate(`
    var idleSamples = [];
    requestIdleCallback(d => {
      idleSamples.push(d.timeRemaining());
      for (let i = 0; i < 20000000 && d.timeRemaining() > 0; i++) Math.sqrt(i);
      idleSamples.push(d.timeRemaining());
    });
    void 0
  `);
  await policy({ policy: 'advance', budget: 1 });
  const samples = await evaluate('idleSamples');
  assert.equal(samples.length, 2);
  assert.ok(samples[0] > samples[1], `idle allowance did not fall: ${samples}`);
});
console.log('virtual time idle allowance OK');

await withPage('data:text/html,<p>popup', async ({ page }) => {
  const policy = params => page('Emulation.setVirtualTimePolicy', params);
  await policy({ policy: 'pause' });
  const { result } = await page('Runtime.evaluate', { expression: `open('about:blank', 'virtual-time-popup') === null`, returnByValue: true });
  assert.equal(result.value, true);
  await page('Runtime.evaluate', { expression: `window.popupSafe = 1`, returnByValue: true });
  const value = await page('Runtime.evaluate', { expression: `popupSafe`, returnByValue: true });
  assert.equal(value.result.value, 1);
  await policy({ policy: 'advance', budget: 1 });
});
console.log('virtual time popup safety OK');

await withPage('data:text/html,<p>throttle', async ({ page }) => {
  const policy = params => page('Emulation.setVirtualTimePolicy', params);
  await page('Emulation.setCPUThrottlingRate', { rate: 100 });
  await policy({ policy: 'pause' });
  await page('Runtime.evaluate', { expression: `setTimeout(() => { let x = 0; for (let i = 0; i < 25000000; i++) x += i; window.heavy = x }, 1); void 0` });
  const began = performance.now();
  await assert.rejects(policy({ policy: 'advance', budget: 1 }), /before the budget expired/);
  assert.ok(performance.now() - began < 3500, 'throttled virtual advance exceeded watchdog');
  await page('Emulation.setCPUThrottlingRate', { rate: 1 });
  await page('Runtime.evaluate', { expression: `window.normal = 0; setTimeout(() => window.normal = 1, 1); void 0` });
  await new Promise(r => setTimeout(r, 30));
  const after = await page('Runtime.evaluate', { expression: 'normal', returnByValue: true });
  assert.equal(after.result.value, 0);
});
console.log('virtual time throttle watchdog OK');

await withPage('data:text/html,<p>live-popup', async ({ page }) => {
  const policy = params => page('Emulation.setVirtualTimePolicy', params);
  const evaluate = async expression => (await page('Runtime.evaluate', { expression, returnByValue: true })).result.value;
  await evaluate(`window.livePopup = open('about:blank', 'live-virtual-popup'); livePopup !== null && !livePopup.closed`);
  assert.equal(await evaluate('livePopup !== null && !livePopup.closed'), true);
  await assert.rejects(policy({ policy: 'pause' }), /multiple windows/);
  await evaluate('livePopup.close(); livePopup.closed');
  assert.equal(await evaluate('livePopup.closed'), true);
  await sleep(30);
  await policy({ policy: 'pause' });
  await policy({ policy: 'advance', budget: 1 });
});
console.log('virtual time live popup close OK');
