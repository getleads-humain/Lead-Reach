// Linux only. Distinguish the prepared launch path from falling back to
// exec. Check the process boundary, not just JavaScript object identity.
// timeout 40 node tests/cdp/page-fork.mjs BIN
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import fs from 'node:fs';
import {createInterface} from 'node:readline';
import {setTimeout as delay} from 'node:timers/promises';
import {Cdp} from './cases-protocol.mjs';

const read = p => fs.readFileSync(p, 'utf8');
const children = pid => read(`/proc/${pid}/task/${pid}/children`).trim().split(/\s+/).filter(Boolean).map(Number);
async function until(test) {
  for (let i = 0; i < 500; ++i) {
    if (test()) return;
    await delay(10);
  }
  assert.fail('process tree did not settle');
}

const front = spawn(process.argv[2], ['--remote-debugging-port=0', '--no-first-page'],
                    {env: {...process.env, BLOOD_BROWSER_PAGE_FORK:'1'}});
let c;
try {
  const lines = createInterface({input:front.stderr});
  for await (const line of lines) {
    const m = /DevTools listening on (ws:\S+)/.exec(line);
    if (m) { c = await Cdp.open(m[1]); break; }
  }
  assert(c);
  const [launcher] = children(front.pid);
  assert(launcher, 'no launcher');
  assert.equal(fs.readdirSync(`/proc/${launcher}/task`).length, 1);
  const evaluate = async (p, expression) => (await p.send('Runtime.evaluate', {expression,returnByValue:true})).result.value;
  const close = p => c.send('Target.closeTarget', {targetId:p.targetId});
  const first = await c.page();
  assert.equal(await evaluate(first, 'window.flag=19;document.title="private";flag'),19);
  const next = await c.page();
  assert.equal(await evaluate(next, 'typeof flag+":"+document.title'), 'undefined:');
  assert.deepEqual(children(front.pid), [launcher]);
  const [a,b] = children(launcher);
  assert(a && b && a !== b);
  assert.notEqual(await evaluate(first,'Math.random()'), await evaluate(next,'Math.random()'));
  // An unresponsive page cannot pin the front, another page or its slot.
  void evaluate(first, 'for(;;){}').catch(() => {});
  await close(first);
  await until(() => !fs.existsSync(`/proc/${a}`));
  assert.equal(await evaluate(next, '1+2'), 3);
  await close(next);
  await until(() => children(launcher).length === 0);
  // Close targets even before they have sent a single frame.
  for (let i = 0; i < 4; ++i) {
    const tabs = await Promise.all(Array.from({length:16}, () => c.send('Target.createTarget',{url:'about:blank'})));
    await Promise.all(tabs.map(close));
  }
  const last = await c.page();
  assert.equal(await evaluate(last, 'typeof flag'), 'undefined');
  await until(() => children(launcher).length === 1);
  await close(last);
  await until(() => children(launcher).length === 0);
  process.kill(launcher, 'SIGKILL');
  await until(() => children(front.pid).length === 0);
  const fallback = await c.page();
  assert.equal(await evaluate(fallback,'document.URL'),'about:blank');
  assert.equal(children(front.pid).length, 1);
  await close(fallback);
  console.log('Prepared page process, isolation, teardown and fallback: passed');
} finally {
  c?.ws.terminate();
  if (front.exitCode === null && !front.signalCode) { const done=once(front,'exit'); front.kill(); await done; }
}
