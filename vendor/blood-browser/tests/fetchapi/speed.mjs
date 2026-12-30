// Local, sequential and cache-cold. Compare the same in-page time span,
// not CLI startup vs an existing Chrome process. Keep every failure.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { Browser, CHROME, withTimeout } from '../lab/cdp.mjs';
import { invoke } from '../lab/engine.mjs';
import { args, sleep } from '../lab/util.mjs';

const opts=args();
const repeat=Number(opts.repeat||7);
const limit=45000;
const tasks=opts.only?[opts.only]:['small','stream','json'];
const body=Buffer.alloc(50000000,97);
const tiny=Buffer.alloc(1024,120);
const data=Array.from({length:10000},(_,id)=>({id,payload:'x'.repeat(968)}));
const json=Buffer.from(JSON.stringify(data).padEnd(10000000));
if(json.length!==10000000) throw Error('incorrect fixture size');

// In every case consume all the bytes. The time includes verification.
function workload(task) {
  let chunks=0;
  function small() {
    const calls=[];
    for (let i=0;i<200;i++) {
      calls.push(fetch('/small?i='+i).then(r=>r.text()).then(s=>{
        if(s.length!==1024 || s[0]!=='x' || s[1023]!=='x') throw Error('small body');
        return s.length;
      }));
    }
    return Promise.all(calls).then(sizes=>{
      let n=0;
      for(let i=0;i<sizes.length;i++) n+=sizes[i];
      return n;
    });
  }
  async function stream() {
    const reader=(await fetch('/stream')).body.getReader();
    let n=0;
    for(;;) {
      const result=await reader.read();
      if(result.done) break;
      const v=result.value;
      if(v[0]!==97 || v[v.byteLength-1]!==97) throw Error('stream bytes');
      chunks++;
      n+=v.byteLength;
    }
    return n;
  }
  async function json() {
    const records=await (await fetch('/json')).json();
    let n=0;
    for(let i=0;i<records.length;i++) {
      const row=records[i];
      if(row.id!==i || row.payload.length!==968 || row.payload[967]!=='x') throw Error('JSON field');
      n+=row.id;
    }
    return n;
  }
  const start=performance.now();
  const work=task==='small'?small():task==='stream'?stream():json();
  work.then(n=>{window.measurement={ms:performance.now()-start,n,chunks};},
            e=>{window.measurement={error:String(e)};});
}
let hits;
const server=http.createServer((req,res)=>{
  res.setHeader('Cache-Control','no-store');
  const path=req.url.split('?')[0];
  if(path.startsWith('/run/')) {
    const task = path.slice(5);
    if (!['small','stream','json'].includes(task)) { res.writeHead(404); return res.end(); }
    res.setHeader('Content-Type','text/html');
    return res.end('<!doctype html><meta charset=utf-8><title>Fetch bench</title><script>('+workload.toString()+')('+JSON.stringify(task)+');</script>');
  }
  if(path==='/favicon.ico') {res.writeHead(204);return res.end();}
  if(!['/stream','/small','/json'].includes(path)){res.writeHead(404);return res.end();}
  hits++;
  if(path==='/small') return res.end(tiny);
  if(path==='/json'){res.setHeader('Content-Type','application/json');return res.end(json);}
  res.setHeader('Content-Length',body.length);
  let pos=0;
  function pump() {
    while(pos<body.length) {
      const start=pos;
      pos=Math.min(body.length,pos+65536);
      if(!res.write(body.subarray(start,pos))) {res.once('drain',pump);return;}
    }
    res.end();
  }
  pump();
});
server.keepAliveTimeout=20000;
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const meta={
  revision:opts.revision||execFileSync('git',['rev-parse','--short','HEAD'],{encoding:'utf8'}).trim(),
  blood:execFileSync('blood',['--version'],{encoding:'utf8'}).trim(),
  chrome:execFileSync(CHROME,['--version'],{encoding:'utf8'}).trim(),
  node:process.version,platform:os.platform(),kernel:os.release(),cpu:os.cpus()[0].model,
  cpus:os.availableParallelism(),memory:os.totalmem(),repeat
};
const expected={small:204800,stream:50000000,json:49995000};
const rows=[];
async function chrome(url,settings) {
  const b=await Browser.launch({args:['--disable-dev-shm-usage','--no-sandbox']});
  try {
    return await withTimeout((async()=>{
      const page=await b.page(settings);
      await page.send('Page.enable');
      const loaded=new Promise(ok=>page.on('Page.loadEventFired',ok));
      await page.send('Page.navigate',{url});
      await loaded;
      while(!await page.eval('!!window.measurement')) await sleep(20);
      return await page.eval('window.measurement');
    })(),limit,'benchmark');
  } finally {await b.close();}
}
async function measure(engine,task,round) {
  const url='http://127.0.0.1:'+server.address().port+'/run/'+task;
  const settings={width:1024,height:768,wait:'!!window.measurement'};
  const row={task,engine,round};
  hits=0;
  try {
    const value=engine==='chrome'?await chrome(url,settings):
      (await invoke({bin:opts.bin,timeout:limit},settings,url,'window.measurement')).value;
    if(!value || (task==='stream' && !(value.chunks>1)) || value.n!==expected[task] || !(value.ms>0) || hits!==(task==='small'?200:1)) {
      throw Error('verification failed: '+JSON.stringify(value));
    }
    Object.assign(row,value);
  } catch(e) {row.error=String(e.message).slice(0,200);}
  row.hits=hits;
  rows.push(row);
  console.error(JSON.stringify(row));
}
try {
  for (const task of tasks) {
    for(let i=0;i<repeat;i++) {
      for(const engine of (i%2?['chrome','blood']:['blood','chrome'])) await measure(engine,task,i);
    }
  }
} finally {server.closeAllConnections();server.close();}
const summary=[];
for (const task of tasks) {
  for(const engine of ['blood','chrome']) {
    const times=rows.filter(r=>r.task===task && r.engine===engine && !r.error).map(r=>r.ms).sort((a,b)=>a-b);
    const n=times.length;
    summary.push({task,engine,n,min:times[0],median:n?(times[(n-1)>>1]+times[n>>1])/2:null,max:times[n-1]});
  }
}
if(opts.out) fs.writeFileSync(opts.out,JSON.stringify({meta,rows,summary},null,2)+'\n');
console.log(JSON.stringify({meta,summary}));
if(rows.some(r=>r.error)) process.exitCode=1;
