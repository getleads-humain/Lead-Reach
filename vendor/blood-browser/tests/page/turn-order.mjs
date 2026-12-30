// One slow turn may straddle a readiness deadline. Never lose an earlier
// scheduled timer just because a previous handler took longer on this run.
// Run: node tests/page/turn-order.mjs PATH
import assert from 'node:assert/strict';
import http from 'node:http';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const bin=process.argv[2],exec=promisify(execFile);
const server=http.createServer((req,res)=>{
  res.setHeader('content-type','text/plain');
  setTimeout(()=>res.end(req.url.slice(1)),req.url==='/a'?50:1);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port+'/';
async function run(js,{replay=false,fixed=false,trace=false}={}){
  const html='<p id="out">pending</p><script>const busy=ms=>{const t=performance.now();while(performance.now()-t<ms){}};const report=x=>document.querySelector("#out").textContent=x;addEventListener("load",()=>{'+js+'})</script>';
  const args=['text',url,'--html',html,'--json','--timings','--timeout','4200','--settle-ms','1400'];
  if(fixed)args.push('--seed','test','--clock-ms','1800000000000');
  const {stdout}=await exec(bin,args,{timeout:6500,env:{...process.env,BLOOD_REPLAY_IO:replay?'1':'0',BLOOD_LOAD_TRACE:trace?'1':'0'}});
  const result=JSON.parse(stdout);
  return [result.content.trim(),Object.keys(result.timings).filter(k=>k.startsWith('turn.'))];
}
try {
  const slow=await run('setTimeout(()=>busy(260),0);setTimeout(()=>report("ready"),75);');
  assert.equal(slow[0],'ready');
  assert.equal(slow[1].length,0);
  const late=await run('setTimeout(()=>busy(260),0);setTimeout(()=>report("too late"),235);');
  assert.equal(late[0],'pending');
  const parallel='const seen=[];for(const u of ["a","b"])fetch("/"+u).then(r=>r.text()).then(s=>{seen.push(s);report(seen.join(""))});busy(180)';
  const ordered=await run(parallel,{replay:true,fixed:true,trace:true});
  assert.equal(ordered[0],'ab');
  assert.ok(ordered[1].some(k=>k.includes('.fetch-head.')));
  assert.ok(ordered[1].some(k=>k.includes('.mutation.')));
  // A genuinely outstanding fetch is not a dependency of another.
  const unblocked=await run(parallel.replace('busy(180)',''),{replay:true,fixed:true});
  assert.equal(unblocked[0],'ba');
  const observations=await run('const d=document.querySelector("#out");const obs=new MutationObserver(()=>{obs.disconnect();report("observed")});obs.observe(d,{attributes:true});requestAnimationFrame(()=>requestIdleCallback(()=>d.id="out"))',{trace:true});
  assert.equal(observations[0],'observed');
  for(const name of ['frame','idle','mutation-observer']) assert.ok(observations[1].some(k=>k.includes('.'+name+'.')),name);
  console.log('turns: due and future timers, ready replies, real network wait, observers, frames and idle passed');
}finally{server.closeAllConnections();server.close()}
