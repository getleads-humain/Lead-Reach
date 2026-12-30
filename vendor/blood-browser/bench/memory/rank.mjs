// One cold process tree per page and action. Never log page content.
import fs from 'node:fs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {generate} from '../../tests/corpus/generate.mjs';
import {serve} from '../../tests/lab/server.mjs';
import {args,pairedSelection,pool} from '../../tests/lab/util.mjs';
import {bins,flags} from '../browsers.mjs';
import {dir,drain} from '../meter.mjs';

const a=args(process.argv.slice(2),['static']);
const jobs=Number(a.jobs||4);
const modes=(a.modes||'screenshot,markdown,text,links').split(',');
const reps=Number(a.reps||1);
const binary=a.bin||'out/blood-browser';
const only = a.only ? pairedSelection(a.only, 'only filter') : null;
const pages=generate().pages.filter(p=>!only || only.test(p.id)).slice(0,Number(a.limit||Infinity));
if (!a.out || !process.env.BB_CGROUP || !pages.length || jobs<1 || jobs>12) throw Error('Usage: bench/memory/run --bin PATH --out /tmp/FILE [--modes screenshot,markdown,text,links,probe,shell]');
const file=fs.openSync(a.out,'w',0o600);
// The caller's inspection is permitted with author scripts off. Read only
// the output object (not elapsed time or process metadata) in snapshot mode.
const snapshot=`(()=>{for(const t of document.getAnimations()){t.pause();t.currentTime=0}const a=document.querySelectorAll('*'),g=[],s=[];
const props='display position float visibility opacity color backgroundColor fontFamily fontSize fontWeight lineHeight whiteSpace direction textAlign width height marginTop marginLeft paddingTop paddingLeft transform overflow'.split(' ');
for(let i=0;i<a.length;i++){let e=a[i],r=e.getBoundingClientRect(),c=getComputedStyle(e),v=[];
g.push([r.x,r.y,r.width,r.height]);for(let j=0;j<props.length;j++)v.push(c[props[j]]);s.push(v)}
return [g,s]})()`;
const cpu=name=>Number(/^usage_usec (\d+)/m.exec(fs.readFileSync(dir(name)+'/cpu.stat','utf8'))[1]);
const server=await serve({port:18473});
const t0=performance.now();
let completed=0,errors=0;
async function measure(name,cmd,argv,mode) {
  const peak=fs.openSync(dir(name)+'/memory.peak','r+');
  try {
    fs.writeSync(peak,'0');
    const start=performance.now(), before=cpu(name);
    const child=spawn('/bin/sh',['-ec','echo 0 >"$0/cgroup.procs"; exec "$@"',dir(name),cmd,...argv],{stdio:['ignore','pipe','ignore']});
    const digest=crypto.createHash('sha256');
    let body='',n=0;const parts=[];
    child.stdout.on('data',d=>{
      n+=d.length;
      digest.update(d);
      if(mode==='probe' && n<16384) body+=d.toString();
      if(mode==='snapshot') {
        if(n>400*2**20)child.kill('SIGKILL');
        else parts.push(d);
      }
    });
    const timer=setTimeout(()=>{child.kill('SIGKILL');fs.writeFileSync(dir(name)+'/cgroup.kill','1')},45000);
    const [exit,signal]=await once(child,'close').finally(()=>clearTimeout(timer));
    const ms=+(performance.now()-start).toFixed(2),us=cpu(name)-before;
    const buf=Buffer.alloc(64);
    const high=Number(buf.toString('ascii',0,fs.readSync(peak,buf,0,64,0)));
    const r={ms,us,peak:high,exit,signal,n,hash:digest.digest('hex')};
    if(mode==='probe'&&exit===0) r.sample=JSON.parse(body);
    if(mode==='snapshot'&&exit===0) {
      try {
        const got=JSON.parse(Buffer.concat(parts));
        if(!Array.isArray(got.data.data?.[0]) || !Array.isArray(got.data.data?.[1]) ||
           typeof got.data.html!=='string' || typeof got.title!=='string' ||
           got.notes?.some(n=>/timed out|time limit|still loading|did not settle/i.test(n)))r.exit=-1;
        else r.hash=crypto.createHash('sha256').update(JSON.stringify([got.title,got.data])).digest('hex');
      } catch {r.exit=-1;}
    }
    return r;
  } finally { fs.closeSync(peak); await drain(name) }
}

async function one(p,slot,mode,bin) {
  const url=server.url(p), group='job'+slot;
  const opts=['--timeout','30000','--width',String(p.width),'--height',String(p.height),'--clock-ms','1735689600000','--seed','corpus','--wait-until',a.wait||'load'];
  if (p.dark) opts.push('--dark');
  if(a.static) {
    if(mode==='probe'||mode==='shell')throw Error('Use static with CLI output commands');
    opts.push('--no-js');
  }
  if (!a.static && p.wait) opts.push('--wait-function',p.wait);
  if (!a.static && p.category==='script') opts.push('--delay-ms','500');
  if (mode==='probe') return measure(group,a.probe||bin,[url,''+p.width,''+p.height,p.dark?'dark':'light','',p.wait||'',a.wait||'load','digest'],mode);
  if (mode==='shell') {
    const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'memory-rank-'));
    const output=tmp+'/screen.png';
    try {
      const fl=[...flags,'--no-sandbox','--incognito','--user-data-dir='+tmp+'/profile','--window-size='+p.width+','+p.height,'--screenshot='+output];
      if(p.dark) fl.push('--force-dark-mode');
      const r=await measure(group,bins.shell,[...fl,url],mode);
      r.n=fs.existsSync(output)?fs.statSync(output).size:0;
      delete r.hash;
      if(r.exit===0 && !r.n) r.exit=-1;
      return r;
    } finally { fs.rmSync(tmp,{recursive:true,force:true,maxRetries:3}) }
  }
  if(mode==='snapshot')return measure(group,bin,['render','--outputs','html,data','--script',snapshot,'--json',...opts,url],mode);
  if(mode==='full') return measure(group,bin,['screenshot','--full-page',...opts,url],mode);
  return measure(group,bin,[mode,...opts,url],mode);
}
try {
  for(let i=0;i<jobs;i++) fs.mkdirSync(dir('job'+i));
  await pool(pages,jobs,async(p,i,slot)=>{
    const row={id:p.id,input:p.hash,width:p.width,height:p.height};
    for(let rep=0;rep<reps;rep++) {
      let builds=a.against?[binary,a.against]:[binary];
      if((i+rep)%2) builds.reverse();
      for(const bin of builds) {
        const run={...row,rep,side:bin===binary?'base':'next'};
        for(const mode of modes) {
          run[mode]=await one(p,slot,mode,bin);
          if(run[mode].exit!==0) errors++;
        }
        fs.writeSync(file,JSON.stringify(run)+'\n');
      }
    }
    if(++completed%250===0) console.error(completed,'pages',Math.round((performance.now()-t0)/1000),'s');
  });
  console.log({completed,errors,seconds:+((performance.now()-t0)/1000).toFixed(2)});
} finally { await server.close(); fs.closeSync(file) }
