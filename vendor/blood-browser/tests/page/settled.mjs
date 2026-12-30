// One-shot wait regression + differential benchmark. No live URLs.
// node tests/page/settled.mjs /path/to/blood-browser [samples]
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import http from 'node:http';
import { promisify } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';
const bin = process.argv[2] || 'out/browser';
const samples = +(process.argv[3] || 5);
const exec = promisify(execFile);
const listen = server => new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
const median = values => values.sort((a,b) => a-b)[Math.floor(values.length/2)];
const calls = new Map();
const site = http.createServer((req, res) => {
  const path = req.url;
  calls.set(path, (calls.get(path) || 0) + 1);
  if (path === '/long') return;
  if (path === '/events') {
    res.writeHead(200, {'content-type':'text/event-stream'});
    res.write('data: live\n\n');
    return;
  }
  if (path === '/mod.js') {
    res.setHeader('content-type','text/javascript');
    setTimeout(() => res.end('export const text="imported"'), 65);
    return;
  }
  res.setHeader('content-type','text/plain');
  setTimeout(() => res.end(path.slice(1)), path === '/slow' ? 450 : 45);
});
const base = 'http://127.0.0.1:' + await listen(site);
const probe = http.createServer();
const api = 'http://127.0.0.1:' + await listen(probe);
await new Promise(r=>probe.close(r));
const service = spawn(bin, ['serve','--port',api.split(':').pop(),'--workers','1'], {stdio:'ignore'});
const page = script => '<p id="out">placeholder</p><script>const node=document.querySelector("#out"); addEventListener("load",()=>{'+script+'})</script>';
const once = page('setTimeout(()=>fetch("/finished").then(r=>r.text()).then(t=>node.textContent=t),80)');
const chain = page('fetch("/one").then(r=>r.text()).then(t=>{node.textContent=t;return fetch("/two")}).then(r=>r.text()).then(t=>node.textContent+="-"+t)');
const polling = page('function poll(){fetch("/tick").then(r=>r.text()).then(t=>{node.textContent=t;poll()})}poll()');
const cases = {
  static: '<p>plain</p>',
  scripted: '<p>plain</p><script>document.title="synchronous"</script>',
  once, chain, polling,
};
async function job(html, wait, settle=1300, extra=[]) {
  const start = performance.now();
  const args = ['text',base,'--html',html,'--json','--timeout','5000','--settle-ms',String(settle),...extra];
  if (wait) args.push('--wait-until',wait);
  const {stdout} = await exec(bin,args,{timeout:8500});
  return {...JSON.parse(stdout),ms:performance.now()-start};
}
try {
  for (let i=0;i<100;i++) {
    if (await fetch(api+'/ready').then(r=>r.ok,()=>false)) break;
    await sleep(50);
  }
  assert.match((await job(once,'load')).content,/placeholder/);
  assert.match((await job(once,'domcontentloaded')).content,/placeholder/);
  assert.match((await job(once,'settled')).content,/finished/);
  assert.match((await job(chain)).content,/one-two/);
  assert.match((await job(page('fetch("/slow").then(r=>r.text()).then(t=>node.textContent=t)'))).content,/slow/);
  assert.match((await job(page('const x=new XMLHttpRequest();x.onload=()=>node.textContent=x.responseText;x.open("GET","/xhr");x.send()'))).content,/xhr/);
  assert.match((await job(page('import("/mod.js").then(m=>node.textContent=m.text)'))).content,/imported/);
  assert.match((await job(page('requestAnimationFrame(()=>setTimeout(()=>node.textContent="frame",70))'))).content,/frame/);
  const stages = page('setTimeout(()=>{node.textContent="mounting";setTimeout(()=>fetch("/second").then(r=>r.text()).then(t=>node.textContent=t),130)},120)');
  assert.match((await job(stages)).content,/second/);
  // An existing caption can still be empty after the page goes quiet.
  const late = '<nav>Menu</nav><p id="caption"></p><script>setTimeout(() => { document.querySelector("#caption").textContent = "Evening walk" }, 700)</script>';
  const caption = await job(late, null, 3000, [
    '--selector', '#caption',
    '--wait-function', 'document.querySelector("#caption")?.innerText.trim().length > 0',
  ]);
  assert.equal(caption.content, 'Evening walk');
  assert.ok(!caption.notes.includes('page did not settle'));
  const quiet = await job(page('setTimeout(()=>node.textContent="later",10000)'));
  assert.ok(!quiet.notes.includes('page did not settle') && quiet.content.includes('placeholder'));
  const sse = await job(page('new EventSource("/events");node.textContent="usable"'));
  assert.ok(sse.content.includes('usable') && !sse.notes.includes('page did not settle') && sse.ms < 1200, JSON.stringify(sse));
  const open = await job(page('fetch("/events");node.textContent="usable"'));
  assert.ok(open.content.includes('usable') && !open.notes.includes('page did not settle') && open.ms < 1200, JSON.stringify(open));
  const long = await job(page('fetch("/long");node.textContent="usable"'),null,3800);
  assert.ok(long.content.includes('usable') && !long.notes.includes('page did not settle') && long.ms < 3400, JSON.stringify(long));
  const response = await fetch(api+'/v1/text',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({url:base,html:once,json:true,timeout_ms:4000}),signal:AbortSignal.timeout(6000)});
  assert.equal(response.status,200);
  assert.match((await response.json()).content,/finished/);
  console.log('EventSource, fetch stream, silent long poll ms:', ...[sse,open,long].map(x=>Math.round(x.ms)));
  for (const [name,html] of Object.entries(cases)) {
    const load=[], auto=[], deltas=[];
    for (let i=0;i<samples;i++) {
      const explicit=await job(html,'load',500);
      const current=await job(html,null,500);
      if (name==='polling') assert.ok(current.notes.includes('page did not settle') && current.content.includes('tick') && current.ms<1800);
      else assert.ok(!current.notes.includes('page did not settle'));
      if (name==='once') assert.ok(current.content.includes('finished'));
      if (name==='chain') assert.ok(current.content.includes('one-two'));
      load.push(explicit.ms); auto.push(current.ms); deltas.push(current.ms-explicit.ms);
    }
    console.log(name, 'median load / default / paired delta ms', ...[load,auto,deltas].map(x=>median(x).toFixed(1)));
  }
  assert.ok(calls.get('/tick')>1);
  // Compare candidate quiet windows against actual delayed application work.
  for (const delay of [100,150,180,220,260]) {
    const r=await job(page('setTimeout(()=>fetch("/ready").then(r=>r.text()).then(t=>node.textContent=t),'+delay+')'));
    console.log('timer',delay,r.content.trim(),Math.round(r.ms)+'ms');
  }
  console.log('settled checks passed');
} finally {
  service.kill();
  site.closeAllConnections();
  site.close();
}
