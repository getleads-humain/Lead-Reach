// Cumulative work per automation target. Use an external browser under
// perf stat, so the client doesn't contribute to the instruction count.
// node tests/cdp/page-cost.mjs context|start|blank|realm|world [runs] [ws]
import assert from 'node:assert/strict';
import {Connection, withTimeout} from '../lab/cdp.mjs';

const [, , mode, count='60', url='ws://127.0.0.1:9222'] = process.argv;
const level = ['context','start','blank','realm','world'].indexOf(mode);
assert(level >= 0 && Number.isSafeInteger(+count) && +count > 0);
const c = await withTimeout(Connection.open(url), 10000, 'connecting');
try {
  await c.send('Browser.getVersion');
  for (let i=0; i<+count; i++) {
    await withTimeout(turn(), 10000, mode);
  }
  console.log(`${count} ${mode} turns completed`);
} finally { c.ws.close(); }

async function turn() {
  const {browserContextId} = await c.send('Target.createBrowserContext', {disposeOnDetach:true});
  if (level >= 1) {
    const {targetId} = await c.send('Target.createTarget', {browserContextId, url:'about:blank'});
    if (level >= 2) {
      const {sessionId} = await c.send('Target.attachToTarget', {targetId, flatten:true});
      const {frameTree} = await c.send('Page.getFrameTree', {}, sessionId);
      assert.equal(frameTree.frame.url, 'about:blank');
      if (level >= 3) {
        const params = {expression:'document.URL', returnByValue:true};
        if (level === 4) {
          const {executionContextId} = await c.send('Page.createIsolatedWorld',
            {frameId:frameTree.frame.id, worldName:'automation'}, sessionId);
          params.contextId = executionContextId;
        }
        const {result} = await c.send('Runtime.evaluate', params, sessionId);
        assert.equal(result.value, 'about:blank');
      }
    }
    await c.send('Target.closeTarget', {targetId});
  }
  await c.send('Target.disposeBrowserContext', {browserContextId});
}
