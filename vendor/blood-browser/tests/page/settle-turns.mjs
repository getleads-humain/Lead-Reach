// Final-state check independent of fixed sleep heuristics. The fixtures
// publish their own final value, also checked with an explicit long wait.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import assert from 'node:assert/strict';
import http from 'node:http';
const exec=promisify(execFile),bin=process.argv[2];
const server=http.createServer((req,res)=>{
  const path=req.url;
  if(path==='/metrics')return;
  if(path==='/fail')return setTimeout(()=>res.destroy(),40);
  if(path==='/m.js'){
    res.setHeader('content-type','text/javascript');
    return setTimeout(()=>res.end('export default "done"'),70);
  }
  res.setHeader('content-type','text/plain');
  res.write('do');
  setTimeout(()=>res.end('ne'),path==='/slow'?330:50);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port+'/';
const cases={
  delayed:'setTimeout(()=>fetch("/slow").then(r=>r.text()).then(show),95)',
  async:'(async()=>{const r=await fetch("/slow");show(await r.text())})()',
  staged:'setTimeout(()=>{show("mounting");setTimeout(()=>fetch("/a").then(r=>r.text()).then(show),130)},120)',
  reader:'fetch("/slow").then(r=>r.body.getReader()).then(async r=>{let s="";while(true){const x=await r.read();if(x.done)break;s+=new TextDecoder().decode(x.value)}show(s)})',
  module:'fetch("/a").then(r=>r.text()).then(()=>import("/m.js")).then(m=>show(m.default))',
  frame:'requestAnimationFrame(()=>setTimeout(()=>show("done"),85))',
  nested:'setTimeout(()=>{const p=fetch("/a");setTimeout(()=>p.then(r=>r.text()).then(show),100)},10)',
  error:'fetch("/fail").catch(()=>setTimeout(()=>show("done"),65))',
  rejection:'addEventListener("unhandledrejection",e=>{e.preventDefault();show("done")});fetch("/fail")',
  timing:'new PerformanceObserver(x=>{if(x.getEntries().some(e=>e.name.endsWith("/slow")))show("done")}).observe({entryTypes:["resource"]});fetch("/slow")',
  ticks:'let n=0;const id=setInterval(()=>{if(++n===3){clearInterval(id);show("done")}},40)',
};
async function capture(js,long){
  const html='<p id="out">placeholder</p><script>const show=v=>document.getElementById("out").textContent=v;addEventListener("load",()=>{'+js+'})</script>';
  const args=['text',url,'--html',html,'--json','--timings','--timeout','4200'];
  if(long)args.push('--wait-until','networkidle');
  const {stdout}=await exec(bin,args,{timeout:6000});
  return JSON.parse(stdout);
}
try{
  for(const [name,js] of Object.entries(cases)){
    const short=await capture(js,false),long=await capture(js,true);
    assert.equal(short.content.trim(),'done',name+': '+short.content);
    assert.equal(short.content,long.content,name);
    console.log(name,'event wait ms',Math.round((short.timings['event wait']||0)/1000));
  }
  // An unrelated beacon has no script waiting on its response.
  const background=await capture('navigator.sendBeacon("/metrics","x");setTimeout(()=>show("done"),25)',false);
  assert.equal(background.content.trim(),'done');
  assert.ok(!background.notes.includes('page did not settle'));
  console.log('beacon event wait ms',Math.round((background.timings['event wait']||0)/1000));
  const detached=await capture('show("done");const e=document.createElement("b");setInterval(()=>{e.textContent="scratch";document.body.id="same"},25)',false);
  assert.equal(detached.content.trim(),'done');
  assert.ok(!detached.notes.includes('page did not settle') && detached.timings['settle span']<1100000);
  const unread=await capture('fetch("/metrics");show("done")',false);
  assert.equal(unread.content.trim(),'done');
  assert.ok((unread.timings['event wait']||0)<1000000);
  console.log('unread fetch event wait ms',Math.round((unread.timings['event wait']||0)/1000));
}finally{server.closeAllConnections();server.close()}
