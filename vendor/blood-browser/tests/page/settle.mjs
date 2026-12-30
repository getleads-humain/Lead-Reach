// Local CLI/service integration. node tests/page/settle.mjs /path/to/blood-browser
import assert from 'node:assert/strict';
import http from 'node:http';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';
const bin = process.argv[2] || 'out/blood-browser';
const listen = server => new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
const marker = 'page did not settle';
const retries = '<p>snapshot</p><script>function retry(){Promise.resolve().then(retry)}retry()</script>';
const calls = new Map();
const fixture = http.createServer((req, res) => {
  calls.set(req.url, (calls.get(req.url) || 0) + 1);
  switch (req.url) {
    case '/hang': return;
    case '/price': return setTimeout(() => res.end('USD 19'), 3000);
    case '/during-advance': return setTimeout(() => res.end('advanced'), 120);
    case '/two': return;
    case '/mod.js': res.setHeader('content-type','text/javascript'); return setTimeout(() => res.end('export default "module"'), 3000);
    case '/mod-fast.js': res.setHeader('content-type','text/javascript'); return res.end('export default "module-fast"');
    case '/slow.css':
      return setTimeout(() => { res.setHeader('content-type','text/css'); res.end('p{color:green}'); }, 500);
    case '/tick': res.setHeader('cache-control','no-store'); res.end('ok'); return;
    default: res.writeHead(404); res.end();
  }
});
const base = 'http://127.0.0.1:' + await listen(fixture);
const portProbe = http.createServer();
const port = await listen(portProbe);
await new Promise(r => portProbe.close(r));
const service = spawn(bin, ['serve','--port',String(port),'--workers','1'], {stdio:'ignore'});
const api = 'http://127.0.0.1:' + port;
try {
  for (let i=0; i<80; i++) {
    if (await fetch(api+'/ready').then(r=>r.ok,()=>false)) break;
    await sleep(50);
  }
  async function job(cmd, html, ...args) {
    const start = performance.now();
    const {stdout} = await promisify(execFile)(bin, [cmd,base,'--html',html,'--settle-ms','150','--timeout','3200','--json',...args],{timeout:5500});
    const result = JSON.parse(stdout), ms = performance.now()-start;
    console.log(cmd, Math.round(ms)+'ms', result.notes);
    return {...result,ms};
  }
  async function defaultJob(html, ...args) {
    const start = performance.now();
    const {stdout} = await promisify(execFile)(bin, ['text',base,'--html',html,'--timeout','6000','--json',...args],{timeout:8500});
    const result = JSON.parse(stdout), ms = performance.now()-start;
    console.log('default text', Math.round(ms)+'ms', result.notes);
    return {...result,ms};
  }
  for (const cmd of ['markdown','screenshot','text','html']) {
    const o = await job(cmd,retries);
    assert.equal(o.notes.filter(s=>s===marker).length,1);
    assert.ok(o.ms<2400);
    if (cmd==='screenshot') assert.ok(o.base64.startsWith('iVBOR'));
    else assert.ok(o.content.includes('snapshot'));
  }
  for (const script of ['setInterval(()=>{},2)','function f(){requestAnimationFrame(f)}f()',
    'function poll(){fetch("/tick").then(poll)}poll()']) {
    const o = await job('markdown','<p>ready</p><script>'+script+'</script>','--wait-until','networkidle0');
    assert.ok(o.notes.includes(marker) && o.content.includes('ready') && o.ms<2400);
  }
  assert.ok(calls.get('/tick')>1);
  // Exact issue fixture: default settled wait, no custom timing flags.
  const pending = await defaultJob('<p>Loading</p><script>fetch("/price").then(r=>r.text()).then(t=>document.querySelector("p").textContent=t)</script>');
  assert.ok(pending.content.includes('Loading') && pending.ms >= 1800 && pending.ms < 2800);
  assert.ok(pending.notes.includes('returned with 1 request pending'));
  const done = await defaultJob('<p>Loading</p><script>fetch("/tick").then(r=>r.text()).then(t=>document.querySelector("p").textContent=t)</script>');
  assert.ok(done.content.includes('ok') && !done.notes.some(note => note.includes('request pending')));
  // Retain a short explicit cutoff check independently.
  const shortPending = await job('text','<p>Loading</p><script>fetch("/price").then(r=>r.text()).then(t=>document.querySelector("p").textContent=t)</script>');
  assert.ok(shortPending.notes.includes('page did not settle'));
  assert.ok(shortPending.notes.includes('returned with 1 request pending'));
  const doneShort = await job('text','<p>Loading</p><script>fetch("/tick").then(r=>r.text()).then(t=>document.querySelector("p").textContent=t)</script>');
  assert.ok(doneShort.content.includes('ok') && !doneShort.notes.some(note => note.includes('request pending')));
  const plural = await job('text','<p>Loading</p><script>fetch("/hang").then(()=>{});fetch("/two").then(()=>{})</script>');
  assert.ok(plural.notes.includes('returned with 2 requests pending'));
  const modulePending = await defaultJob('<p>Loading</p><script>import("/mod.js").then(m=>document.querySelector("p").textContent=m.default)</script>');
  assert.ok(modulePending.content.includes('Loading'));
  assert.ok(modulePending.notes.includes('returned with 1 request pending'));
  const moduleDone = await defaultJob('<p>Loading</p><script>import("/mod-fast.js").then(m=>document.querySelector("p").textContent=m.default)</script>');
  assert.ok(moduleDone.content.includes('module-fast') && !moduleDone.notes.some(note => note.includes('request pending')));
  const advanced = await defaultJob('<p>Loading</p><script>setTimeout(()=>fetch("/during-advance").then(r=>r.text()).then(t=>document.querySelector("p").textContent=t),20)</script>','--advance-ms','250');
  assert.ok(advanced.content.includes('advanced'));
  assert.ok(!advanced.notes.some(note => note.includes('request pending')));
  const plain = await promisify(execFile)(bin, ['text',base,'--html','<p>Loading</p><script>fetch("/price").then(()=>{})</script>'],{timeout:5000});
  assert.ok(plain.stdout.includes('Loading'));
  assert.match(plain.stderr, /returned with 1 request pending/);
  const servicePending = await fetch(api+'/v1/text',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({url:base,html:'<p>Loading</p><script>fetch("/price").then(()=>{})</script>',timeout_ms:6000,json:false}),signal:AbortSignal.timeout(8500)});
  assert.equal(servicePending.status,200);
  assert.equal(await servicePending.text(),'Loading');
  assert.match([...servicePending.headers].filter(([name])=>name==='x-blood-note').map(([,value])=>value).join(','), /returned with 1 request pending/);
  const parallelHtml = '<p>Loading</p><script>fetch("/hang").then(()=>{});fetch("/two").then(()=>{})</script>';
  const plainPlural = await promisify(execFile)(bin, ['text',base,'--html',parallelHtml],{timeout:5000});
  assert.equal(plainPlural.stdout.trim(),'Loading');
  assert.match(plainPlural.stderr, /returned with 2 requests pending/);
  const servicePlural = await fetch(api+'/v1/text',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({url:base,html:parallelHtml,timeout_ms:6000,json:false}),signal:AbortSignal.timeout(8500)});
  assert.equal(servicePlural.status,200);
  assert.equal(await servicePlural.text(),'Loading');
  assert.match([...servicePlural.headers].filter(([name])=>name==='x-blood-note').map(([,value])=>value).join(','), /returned with 2 requests pending/);
  const fakePending = 'returned with 9 requests pending';
  const deceptive = `<p>Loading</p><script>console.error(${JSON.stringify(fakePending)});fetch("/price").then(()=>{})</script>`;
  const deceptivePlain = await promisify(execFile)(bin, ['text',base,'--html',deceptive],{timeout:5000});
  assert.match(deceptivePlain.stderr, /returned with 1 request pending/);
  assert.doesNotMatch(deceptivePlain.stderr, /returned with 9 requests pending/);
  const deceptiveService = await fetch(api+'/v1/text',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({url:base,html:deceptive,timeout_ms:6000,json:false}),signal:AbortSignal.timeout(8500)});
  assert.equal(deceptiveService.status,200);
  assert.equal(deceptiveService.headers.get('x-blood-note'),'returned with 1 request pending');
  const zeroDeceptive = '<p>ok</p><script>console.error("returned with 9 requests pending")</script>';
  const zeroPlain = await promisify(execFile)(bin, ['text',base,'--html',zeroDeceptive],{timeout:5000});
  assert.doesNotMatch(zeroPlain.stderr, /returned with 9 requests pending/);
  const zeroService = await fetch(api+'/v1/text',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({url:base,html:zeroDeceptive,timeout_ms:6000,json:false}),signal:AbortSignal.timeout(8500)});
  assert.equal(zeroService.status,200);
  assert.equal(zeroService.headers.get('x-blood-note'),null);
  const serviceDone = await fetch(api+'/v1/text',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({url:base,html:'<p>Loading</p><script>fetch("/tick").then(r=>r.text()).then(t=>document.querySelector("p").textContent=t)</script>',timeout_ms:6000,json:false}),signal:AbortSignal.timeout(8500)});
  assert.equal(serviceDone.status,200);
  assert.equal(await serviceDone.text(),'ok');
  assert.equal(serviceDone.headers.get('x-blood-note'),null);
  const css = await job('screenshot','<link rel="stylesheet" href="/slow.css"><p>slow</p>');
  assert.ok(css.ms>=470 && !css.notes.includes(marker));
  const hang = await job('screenshot','<p>loaded</p><img src="/hang">');
  assert.ok(calls.has('/hang') && hang.ms>=2800 && !hang.notes.includes(marker));
  for (const json of [true,false]) {
    const r = await fetch(api+'/v1/markdown',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({html:retries,settle_ms:150,timeout_ms:3200,json}),signal:AbortSignal.timeout(5500)});
    assert.equal(r.status,200);
    assert.equal(r.headers.get('x-blood-note'),marker);
    if (json) assert.ok((await r.json()).notes.includes(marker));
    else assert.ok((await r.text()).includes('snapshot'));
  }
  console.log('CLI and service settle checks passed');
} finally {
  service.kill();
  fixture.closeAllConnections();
  fixture.close();
}
