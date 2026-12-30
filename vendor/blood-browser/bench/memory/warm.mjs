// One long-running service (one worker) or one shell (one tab at a time)
// per sweep. Account for the entire tree, not only the active renderer.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {generate} from '../../tests/corpus/generate.mjs';
import {serve} from '../../tests/lab/server.mjs';
import {args,pairedSelection,sha,sleep} from '../../tests/lab/util.mjs';
import {Browser,Connection,load,STOP,withTimeout} from '../../tests/lab/cdp.mjs';
import {launch,drain,dir} from '../meter.mjs';
import {bins,flags} from '../browsers.mjs';

const a=args();
const shell=a.modes==='shell';
if(!process.env.BB_CGROUP || !a.out || (!shell&&!a.bin))throw Error('Use bench/memory/run --warm --bin PATH --out PATH [--modes shell]');
const only = a.only ? pairedSelection(a.only, 'only filter') : null;
const pages=generate().pages.filter(p=>!only || only.test(p.id)).slice(0,Number(a.limit||Infinity));
if(!pages.length)throw Error('empty corpus');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'bb-warm-'));
const server=await serve({port:18473});
const dest=fs.openSync(a.out,'w',0o600);
const group=dir('warm');
fs.mkdirSync(group);
const cpu=()=>Number(/^usage_usec (\d+)/m.exec(fs.readFileSync(group+'/cpu.stat','utf8'))[1]);
const service='http://127.0.0.1:18474';
async function connect() {
  const cmd=shell?[bins.shell,...flags,'--user-data-dir='+tmp,'--remote-debugging-port=0','about:blank']:
    [a.bin,'serve','--port','18474','--workers','1','--timeout','60000','--memory-mb','2048','--allow-private-networks'];
  const proc=launch('warm',cmd);
  if(!shell) {
    proc.stderr.resume();
    for(let i=0;i<200;i++){
      if(proc.exitCode!==null)break;
      try{const r=await fetch(service+'/health',{signal:AbortSignal.timeout(1000)});await r.text();if(r.ok)return null}catch{}
      await sleep(50);
    }
    throw Error('service startup');
  }
  let tail='';
  const ready=Promise.withResolvers();
  proc.stderr.on('data',d=>{
    tail=(tail+d).slice(-4096);
    const m=/DevTools listening on (ws:\S+)/.exec(tail);
    if(m)ready.resolve(m[1]);
  });
  proc.once('exit',()=>ready.reject(Error('shell stopped')));
  const b=new Browser();
  b.conn=await Connection.open(await withTimeout(ready.promise,10000,'shell startup'));
  return b;
}
async function shot(b,p) {
  const {width,height,dark=false,wait=''}=p, url=server.url(p);
  if(shell){
    const t=await b.page(p);
    try {
      const r=await load(t,url,{width,height,dark,wait,quiet:0,limit:30000});
      if(!r.settled)throw Error('not loaded');
      if(p.category==='script')await sleep(500);
      await t.eval(STOP);
      const data=await t.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,optimizeForSpeed:true});
      return Buffer.from(data.data,'base64');
    } finally {await t.close()}
  }
  const opts={url,width,height,dark,timeout_ms:30000,wait_until:'load',clock_ms:1735689600000,seed:'corpus'};
  if(wait)opts.wait_function=wait;
  if(p.category==='script')opts.delay_ms=500;
  const r=await fetch(service+'/v1/screenshot',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(opts),signal:AbortSignal.timeout(35000)});
  if(!r.ok)throw Error('failed response');
  return Buffer.from(await r.arrayBuffer());
}

let done=0,errors=0;
const start=performance.now();
try {
  // Avoid charging only one of two binaries to its measuring cgroup.
  // Counters still include any subsequently faulted file pages.
  fs.readFileSync(shell?bins.shell:a.bin);
  const b=await connect();
  await shot(b,pages[0]);
  for (const p of pages){
    const fd=fs.openSync(group+'/memory.peak','r+');
    try{
      fs.writeSync(fd,'0');
      const before=cpu(),begin=performance.now();
      const buf=await withTimeout(shot(b,p),40000,'screenshot').catch(()=>null);
      const ms=+(performance.now()-begin).toFixed(2),us=cpu()-before;
      const raw=Buffer.alloc(64);
      const peak=Number(raw.toString('ascii',0,fs.readSync(fd,raw,0,64,0)));
      const stat=fs.readFileSync(group+'/memory.stat','utf8');
      const anonEnd=Number(/^anon (\d+)/m.exec(stat)[1]);
      const fileEnd=Number(/^file (\d+)/m.exec(stat)[1]);
      const ok=buf&&buf.toString('latin1',1,4)==='PNG'&&buf.readUInt32BE(16)===p.width&&buf.readUInt32BE(20)===p.height;
      if(!ok)errors++;
      const row={id:p.id,input:p.hash,width:p.width,height:p.height,rep:0,side:'base',
        [shell?'shell':'screenshot']:{ms,us,peak,anonEnd,fileEnd,exit:ok?0:1,n:buf?.length||0,hash:ok?sha(buf):null}};
      fs.writeSync(dest,JSON.stringify(row)+'\n');
      if(++done%250===0)console.log(done,errors);
    } finally {fs.closeSync(fd)}
  }
} finally {
  await drain('warm'); await server.close(); fs.closeSync(dest);
  fs.rmSync(tmp,{recursive:true,force:true,maxRetries:3});
}
console.log({done,errors,seconds:+((performance.now()-start)/1000).toFixed(2)});
