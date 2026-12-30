// Process lifetime and cross-context isolation. Linux, Node 24.
// timeout 300 node tests/cdp/reuse.mjs BIN [turns=128] [seed=17]
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import {createInterface} from 'node:readline';
import {setTimeout as delay} from 'node:timers/promises';
import {Cdp} from './cases-protocol.mjs';

const [, , bin, count='128', seed='17'] = process.argv;
let random = Number(seed) >>> 0;
const draw = () => (random = (Math.imul(random,1664525) + 1013904223) >>> 0);
const children = pid => fs.readFileSync(`/proc/${pid}/task/${pid}/children`,'utf8').trim().split(/\s+/).filter(Boolean).map(Number);
async function until(test) {
  for (let i=0; i<400; i++) { if (test()) return; await delay(10); }
  assert.fail('process tree did not settle');
}

// For the tests that require the very same PID, wait until the worker's
// main thread is reading the next OPEN header, not just for closeTarget
// (which returns before teardown). Leave the fuzz turns free to race it.
async function idle(pid) {
  await until(() => {
    const [call,fd,,len] = fs.readFileSync(`/proc/${pid}/syscall`,'utf8').trim().split(/\s+/);
    return Number(call)===(process.arch==='arm64'?63:0) && Number(fd)===0 && Number(len)===4;
  });
}

const leaks=[];
let hit=0;
const server=http.createServer((req,res)=>{
  if (req.url.startsWith('/leak')) leaks.push(req.url);
  if (req.url==='/cache') {
    res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'public,max-age=3600'});
    res.end(String(++hit));
  } else if (req.url==='/worker') {
    res.setHeader('Content-Type','application/javascript');
    res.end("postMessage('running');setTimeout(()=>fetch('/leak-worker'),1200)");
  } else {
    res.setHeader('Content-Type','text/html');
    res.end('<!doctype html><title>new</title><p>fresh</p>');
  }
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;

async function browser(flags,run) {
  const b=spawn(bin,['--remote-debugging-port=0','--no-first-page',...flags],
    {env:{...process.env,BLOOD_BROWSER_PAGE_FORK:'0'}});
  let c;
  try {
    const lines=createInterface({input:b.stderr});
    for await (const line of lines) {
      const m=/DevTools listening on (ws:\S+)/.exec(line);
      if (m) {
        assert.equal(children(b.pid).length,flags.includes('--process-per-page')?0:1,
          'virgin spare before connecting, none with the opt-out');
        c=await Cdp.open(m[1]); break;
      }
    }
    assert(c);
    await run(c,()=>children(b.pid));
  } finally {
    c?.ws.terminate();
    if (b.exitCode===null&&!b.signalCode) { const done=once(b,'exit'); b.kill(); await done; }
  }
}

async function open(c,ctx) {
  const {targetId}=await c.send('Target.createTarget',{browserContextId:ctx,url:'about:blank'});
  const {sessionId}=await c.send('Target.attachToTarget',{targetId,flatten:true});
  const send=(m,p)=>c.send(m,p,sessionId);
  const evalJs=async expression=>{
    const v=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    assert(!v.exceptionDetails,JSON.stringify(v.exceptionDetails)?.slice(0,400));
    return v.result.value;
  };
  await send('Page.enable');
  await send('Network.enable');
  const nav=await send('Page.navigate',{url:origin+'/'});
  assert(!nav.errorText);
  await c.wait('Page.loadEventFired',sessionId);
  return {send,evalJs,close:()=>c.send('Target.closeTarget',{targetId})};
}

async function isolation(c,kids) {
  const [virgin]=kids();
  await idle(virgin);
  let last=0,reused=0,streak=0,high=0,blob='';
  const seen=new Set();
  for(let i=0;i<Number(count);i++) {
    const {browserContextId:ctx}=await c.send('Target.createBrowserContext');
    const page=await open(c,ctx);
    const live=kids();
    assert.equal(live.length,1,`turn ${i} children ${live}`);
    const pid=live[0];
    if(i===0) assert.equal(pid,virgin,'first page must use the prepared worker');
    if(last===pid){reused++;streak++;}else{streak=1;seen.add(pid);}
    high=Math.max(streak,high);
    assert(streak<=64);
    last=pid;
    const value=String(draw()), mode=draw()>>>24;
    const clean=await page.evalJs(`[typeof window.secret,typeof Object.prototype.secret,typeof Array.prototype.secret,
      localStorage.getItem('k'),sessionStorage.getItem('k'),document.cookie,document.title,
      typeof window.ports,typeof window.child,document.fonts.size,window.name,document.body.textContent]`);
    assert.deepEqual(clean,['undefined','undefined','undefined',null,null,'','new','undefined','undefined',0,'','fresh'], 'turn '+i);
    assert.deepEqual(await page.evalJs(`[typeof Document.prototype.createElement,
      typeof WebAssembly.Memory.prototype.old,new WebAssembly.Memory({initial:1}).buffer.byteLength]`),
      ['function','undefined',65536],'bootstrap tables turn '+i);
    const was=hit;
    const body=await page.evalJs("fetch('/cache').then(r=>r.text())");
    assert.equal(body,String(was+1),'HTTP cache crossed contexts');
    assert.equal(await page.evalJs("fetch('/cache').then(r=>r.text())"),body,'fixture must really cache');
    assert.deepEqual(await page.evalJs("caches.keys()"),[],'CacheStorage survived');
    assert.equal(await page.evalJs("caches.open('private').then(()=>caches.has('private'))"),true);
    const marker=await page.evalJs(`(()=>{
      window.secret=Object.prototype.secret=Array.prototype.secret='${value}';
      delete Document.prototype.createElement;
      WebAssembly.Memory.prototype.old=secret;
      window.name='old'; document.title='dirty';document.body.textContent='old';
      localStorage.setItem('k',secret);sessionStorage.setItem('k',secret);document.cookie='k='+secret;
      if(${i===0||!!(mode&1)}){const font=new FontFace('PrivateFace','local(Arial)');document.fonts.add(font);}
      if(${i===0||!!(mode&2)}){window.ports=new MessageChannel();ports.port1.onmessage=()=>fetch('/leak-port');
        setTimeout(()=>ports.port2.postMessage('delayed'),1200);}
      if(${i===0||!!(mode&4)})setTimeout(()=>fetch('/leak-timer'),1200);
      window.blob=URL.createObjectURL(new Blob([secret]));
      return [document.cookie,localStorage.getItem('k'),document.fonts.size,blob];
    })()`);
    assert.deepEqual(marker.slice(0,3),['k='+value,value,i===0||mode&1?1:0]);
    if(i===0) {
      assert.equal(await page.evalJs("new Promise(r=>{const pair=new MessageChannel();pair.port1.onmessage=e=>r(e.data);pair.port2.postMessage(secret)})"),value);
    }
    if(i===0 || mode&8) {
      assert.equal(await page.evalJs("new Promise(r=>{window.child=new Worker('/worker');child.onmessage=e=>r(e.data)})"),'running');
    }
    if (i===0) {
      blob=marker[3];
      assert.equal(await page.evalJs('fetch(blob).then(r=>r.text())'),value);
    }
    if (i===1) {
      assert.equal(pid,[...seen][0],'the dirty worker must actually be reused');
      assert.equal(await page.evalJs(`fetch(${JSON.stringify(blob)}).then(r=>r.ok,()=>false)`),false);
    }
    await page.close();
    await c.send('Target.disposeBrowserContext',{browserContextId:ctx});
    if(i===0)await idle(pid);
    await delay(i<2?60:8);
  }
  await delay(1250);
  assert.deepEqual(leaks,[]);
  assert(reused>=Math.max(1,(Number(count)-2)*0.9),`only ${reused} reuses`);
  if(Number(count)>=130) assert(high===64,'counted worker retirement');
  console.log({turns:+count,seed:+seed,reused,processes:seen.size,longest:high});
}

// Keep both contexts alive. Cookies and local storage must follow the
// context in the front, not the process or its previous assignment.
async function alternate(c,kids) {
  const contexts=await Promise.all([0,1].map(()=>c.send('Target.createBrowserContext')));
  const previous=[null,null];
  let pid;
  for(let turn=0;turn<32;turn++) {
    const index=turn%2;
    const page=await open(c,contexts[index].browserContextId);
    if (!turn) [pid]=kids();
    assert.deepEqual(kids(),[pid]);
    const old=previous[index];
    const value=String(draw());
    const got=await page.evalJs(`(()=>{
      const a=[localStorage.getItem('value'),document.cookie,sessionStorage.length,typeof window.fromLast];
      document.cookie='v=${value}';localStorage.setItem('value','${value}');sessionStorage.setItem('test','old');
      window.fromLast=true;return a;
    })()`);
    assert.deepEqual(got,[old,old===null?'':'v='+old,0,'undefined']);
    previous[index]=value;
    await page.close();
    await idle(pid);
    await delay(30);
  }
  for(const ctx of contexts)await c.send('Target.disposeBrowserContext',ctx);
  console.log('Alternating two live contexts on one PID: passed');
}

async function retire(c,kids) {
  for(const action of ['error','exception','timeout','hang','crash','memory']){
    const p=await open(c);
    const [pid]=kids();assert(pid);
    if(action==='error') await assert.rejects(p.send('Page.unknownMethod'));
    if(action==='exception') assert((await p.send('Runtime.evaluate',{expression:"throw Error('test')"})).exceptionDetails);
    if(action==='timeout') await assert.rejects(p.send('Runtime.evaluate',{expression:'for(;;){}',timeout:10}));
    if(action==='memory') assert.equal(await p.evalJs('window.buf=new Uint8Array(105*1024*1024);buf.fill(3);buf[10]'),3);
    if(action==='hang') void p.evalJs('while(true){}').catch(()=>{});
    if(action==='crash') process.kill(pid,'SIGKILL'); else await p.close();
    await until(()=>!kids().includes(pid));
  }
  const both=await Promise.all([open(c),open(c)]);
  assert.equal(kids().length,2);
  await Promise.all(both.map(p=>p.close()));
  console.log('error, exception, timeout, hang, crash, memory and parallel pages passed');
}
try {
  await browser([],isolation);
  await browser([],alternate);
  await browser([],retire);
  await browser(['--process-per-page'],async(c,kids)=>{
    const p=await open(c);
    await p.close();
    await until(()=>kids().length===0);
    console.log('process-per-page passed');
  });
} finally { server.close(); }
