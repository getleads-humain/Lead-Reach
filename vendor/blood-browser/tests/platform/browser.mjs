import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';

// Run only our loopback fixtures, using a fresh browser profile each time.
export async function withPage(origin, test, launchFlags = []) {
const flags = process.argv[2] === 'chrome' ? ['--headless=new','--no-sandbox','--disable-gpu'] : [];
const exe = flags.length ? '/usr/bin/google-chrome' : process.argv[2];
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'platform-cdp-'));
const proc = spawn(exe, [...flags,...launchFlags,'--remote-debugging-port=0', '--user-data-dir=' + dir, 'about:blank'],
                   {stdio:['ignore', 'ignore', 'pipe']});
let ws;
try {
  const url = await new Promise((ok, no) => {
    let output = '';
    proc.stderr.on('data', chunk => {
      output += chunk;
      const link = output.match(/DevTools listening on (ws:\/\/\S+)/);
      if (link) ok(link[1]);
    });
    proc.once('exit', () => no(Error(output.slice(-300))));
    proc.once('error', no);
  });
  ws = new WebSocket(url);
  await once(ws,'open');
  const log = [];
  let seq = 0;
  ws.onmessage = e => log.push(JSON.parse(e.data));
  async function until(fn, label) {
    for(let i = 0; i < 500; i++) {
      const match = log.find(fn);
      if(match) return match;
      await new Promise(r=>setTimeout(r,10));
    }
    throw Error('waiting for ' + label + ': ' + JSON.stringify(log.slice(-4)));
  }
  async function send(method, params={}, sessionId) {
    const id = ++seq;
    ws.send(JSON.stringify({id,method,params,sessionId}));
    const m = await until(x=>x.id===id, method);
    if(m.error) throw Error(method + ': ' + m.error.message);
    return m.result;
  }
  const { targetId } = await send('Target.createTarget',{url:'about:blank'});
  const { sessionId } = await send('Target.attachToTarget',{targetId,flatten:true});
  const page = (m,v) => send(m,v,sessionId);
  const event = (method, sid=sessionId) => until(x=>x.sessionId===sid && x.method===method,method);
  await page('Page.enable');
  await page('Page.navigate',{url:origin+'/'});
  await event('Page.loadEventFired');
  await test({send,page,event,sessionId,until,log});
} finally {
  ws?.close();
  proc.kill();
  fs.rmSync(dir,{recursive:true,force:true,maxRetries:3});
}
}
