// Isolation and cost of worlds, over the raw protocol. node worlds.mjs --browser PATH|chrome
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { Cdp } from './cases-protocol.mjs';
const which = process.argv[process.argv.indexOf('--browser') + 1];
const chrome = which === 'chrome';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'world-'));
const child = spawn(chrome ? '/usr/bin/google-chrome' : which, [...(chrome ? ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-lcd-text', '--font-render-hinting=slight'] : []), '--remote-debugging-port=0', `--user-data-dir=${dir}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const ws = await new Promise((yes, no) => { let t = ''; child.stderr.on('data', d => { t += d; const m = t.match(/listening on (ws:\S+)/); if (m) yes(m[1]); }); child.on('exit', () => no(new Error(t))); });
const cdp = await Cdp.open(ws);
const send = (m, p = {}, s) => cdp.send(m, p, s);
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId: s } = await send('Target.attachToTarget', { targetId, flatten: true });
await send('Page.enable', {}, s); await send('Runtime.enable', {}, s);
const { frameTree } = await send('Page.getFrameTree', {}, s);
const ev = async (expression, contextId) => { const r = await send('Runtime.evaluate', { expression, contextId, returnByValue: true }, s); return r.exceptionDetails ? 'threw ' + r.exceptionDetails.exception?.description : r.result.value; };
await ev('window.page = 1; Array.prototype.map = () => "evil"');
const first = [], next = [], idle = [];
for (let i = 0; i < 40; i++) {
  let t = performance.now();
  const { executionContextId } = await send('Page.createIsolatedWorld', { frameId: frameTree.frame.id, worldName: 'w' + i }, s);
  const a = await ev('typeof page + [1].map(x => x + 1)', executionContextId);
  first.push(performance.now() - t);
  if (a !== 'undefined2') throw new Error('not isolated: ' + a);
  t = performance.now(); await ev('1', executionContextId); next.push(performance.now() - t);
}
const mid = l => l.sort((x, y) => x - y)[l.length >> 1].toFixed(3);
console.log(JSON.stringify({ browser: which, create_and_first_eval_ms: mid(first), later_eval_ms: mid(next) }));
child.kill('SIGKILL'); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); process.exit(0);
