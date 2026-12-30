// Startup target identity, first use, time origin and process boundaries.
// timeout 40 node tests/cdp/startup-blank.mjs BIN (Linux)
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {setTimeout as delay} from 'node:timers/promises';
import {Cdp} from './cases-protocol.mjs';

async function run(flags, deferred) {
  const b = spawn(process.argv[2], ['--remote-debugging-port=0', ...flags],
    {env:{...process.env,BLOOD_BROWSER_PAGE_FORK:'0'}});
  const children = () => fs.readFileSync(`/proc/${b.pid}/task/${b.pid}/children`, 'utf8')
    .trim().split(/\s+/).filter(Boolean);
  let c;
  try {
    for await (const line of createInterface({input:b.stderr})) {
      const match = /DevTools listening on (ws:\S+)/.exec(line);
      if (match) { c=await Cdp.open(match[1]); break; }
    }
    const pages = async () => (await c.send('Target.getTargets')).targetInfos.filter(t=>t.type==='page');
    const initial = await pages();
    assert.equal(initial.length,1);
    const {targetId} = initial[0];
    assert.equal(initial[0].url, 'about:blank');
    const attach = async () => (await c.send('Target.attachToTarget',{targetId,flatten:true})).sessionId;
    const first = await attach();
    await c.send('Target.detachFromTarget',{sessionId:first});
    const owner = await attach();
    const [primed] = children();
    assert(primed);
    const active = await c.page();
    const evaluate = async (id,expression) => (await c.send('Runtime.evaluate',
      {expression,returnByValue:true},id)).result.value;
    assert.equal(await evaluate(active.sessionId,'window.marker=27'),27);
    assert.equal((await pages()).length,2);
    if(deferred) assert.deepEqual(children(),[primed]);
    // The creation clock must not restart at the first page command.
    await delay(80);
    await c.send('Runtime.enable',{},owner);
    assert.equal(children().length,2);
    assert.deepEqual(await evaluate(owner,'[location.href,typeof window.marker,performance.now()>=60]'),
      ['about:blank','undefined',true]);
    assert.equal(await evaluate(active.sessionId,'window.marker'),27);
    assert((await pages()).some(t=>t.targetId===targetId));
    await c.send('Target.closeTarget',{targetId});
    assert.equal(await evaluate(active.sessionId,'window.marker'),27);
  } finally {
    c?.ws.terminate();
    if(b.exitCode===null&&!b.signalCode){const done=once(b,'exit');b.kill();await done;}
  }
}
await run([],true);
await run(['--process-per-page'],false);
console.log('startup blank: identity, detach, epoch, isolation and opt-out passed');
