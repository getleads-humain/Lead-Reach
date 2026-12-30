// Page time in one-shot settlement: gaps between timers are jumped over, answers of the network are waited for. No live URLs.
import {execFile} from 'node:child_process';
import assert from 'node:assert/strict';
import {promisify} from 'node:util';
import http from 'node:http';
const exec=promisify(execFile),bin=process.argv[2];
const server=http.createServer((req,res)=>setTimeout(()=>res.end('loaded'),100));
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const page=`<script>
 const t=Date.now(), p=performance.now(), origin=performance.timeOrigin;
 const order=[];
 addEventListener('load',()=>{
   setTimeout(()=>order.push('early'),30);
   setTimeout(()=>{order.push('later');requestAnimationFrame(()=>{
     order.push('frame');
     fetch('/a').then(r=>r.text()).then(text=>order.push(text));
   })},110);
 })
</script>`;
async function run(mode,extra=[]){
 const argv=['render',base,'--html',page,'--outputs','data','--script',
  '[order,Date.now()-t,performance.now()-p,performance.timeOrigin-origin]',
  '--wait-until',mode,'--timings','--json',...extra];
 const {stdout}=await exec(bin,argv,{timeout:8000});
 const r=JSON.parse(stdout),[order,wall,clock,drift]=r.data.data;
 assert.deepEqual(order,['early','later','frame','loaded']);
 assert.ok(wall>=200 && clock>=200 && Math.abs(clock-wall)<4 && Math.abs(drift)<1);
 const advance=(r.timings['virtual advance']||0)/1000,wait=(r.timings['event wait']||0)/1000;
 assert.ok(wait>=75,'the actual HTTP exchange must still run');
 return {advance,wait};
}
try{
 const normal=await run('settled'),alias=await run('settled-virtual'),explicit=await run('settled',['--delay-ms','20']);
 // 110 ms to the later timer, a frame after it, and the quiet window where a delay follows.
 for(const r of [normal,alias,explicit])assert.ok(r.advance>40 && r.advance<=800);
 console.log('idle clock ms',normal,alias,explicit);
}finally{server.closeAllConnections();server.close()}
