// Service load test, not a Chromium comparison. Unmodified installed manual
// pages. Do not copy their contents or rendered output into benchmark logs.
import fs from 'node:fs';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {run,sha,writeJson,pool} from '../tests/lab/util.mjs';
import {decode} from '../tests/lab/png.mjs';
import {bins,connect} from './browsers.mjs';
import {drain,ticks,utilization} from './meter.mjs';
import {workload} from './warm.mjs';
import {report} from './report.mjs';

const paths=[
  ['nano/faq.html','nano'],
  ['libffi8/html/Arrays-Unions-Enums.html','Arrays'],
  ['trace-cmd/trace-cmd/trace-cmd.1.html','trace-cmd'],
  ['ocl-icd-libopencl1/html/libOpenCL.html','libOpenCL']
];

export function manuals(html,origin){
  return paths.map(([id,needle],i)=>{
    const data=fs.readFileSync('/usr/share/doc/'+id);
    html['manual'+i]=data;
    const pkg=id.split('/')[0];
    const version=execFileSync('dpkg-query',['-W',pkg],{encoding:'utf8'}).trim();
    return {id,needle,version,bytes:data.length,hash:sha(data),width:1280,height:720,url:origin+'/manual'+i};
  });
}

async function check(p,op,request){
  const r=await run(bins.blood,[op,p.url,'--json']);
  if(r.code!==0) throw Error('CLI error');
  const j=JSON.parse(r.stdout);
  if(j.status!==200 || j.notes.length) throw Error('HTTP '+j.status+', '+j.notes.length+' render notes');
  const expected=op==='markdown'?Buffer.from(j.content):Buffer.from(j.base64,'base64');
  if(op==='markdown'){
    if(expected.length<500 || !expected.toString().toLowerCase().includes(p.needle.toLowerCase())) throw Error('missing text');
  } else {
    const {w,h,data}=decode(expected);
    if(w!==p.width || h!==p.height || data.every((v,i)=>v===data[i%4])) throw Error('invalid or solid image');
  }
  if(!(await request(p,op)).equals(expected)) throw Error('worker differs from CLI');
  return expected;
}

export async function pressure(meta,out,tmp,meter,log) {
  log(meta);
  const gates=[],gold={};
  try {
    const request=await connect('blood',tmp);
    for(const p of meta.pages) {
      const row={id:p.id,pass:false};
      gates.push(row);
      try {
        const screenshot=await check(p,'screenshot',request);
        row.pass=true;
        row.png=sha(screenshot);
        gold[p.id]={screenshot};
        const markdown=await check(p,'markdown',request);
        row.md=sha(markdown);
        gold[p.id].markdown=markdown;
      } catch(e) {row[row.pass?'noMarkdown':'reason']=e.message.slice(0,120);}
    }
    writeJson(out+'/gates.json',gates);
    const t=ticks();
    for(const op of ['screenshot','markdown']){
      const pages=meta.pages.filter(p=>gold[p.id]?.[op]);
      if(!pages.length) throw Error('no valid '+op+' outputs');
      for(const c of [1,2,4,8,16,32]){
        for(let i=-1;i<meta.reps;i++){
          const items=workload(pages,c,Math.max(i,0),false);
          const results=[];
          const work=()=>pool(items,c,async(p,j)=>{results[j]=await request(p,op);});
          const stats=i<0?await work():(await meter.measure('blood',items.length,work)).stats;
          if(results.some((v,j)=>!v.equals(gold[items[j].id][op]))) throw Error('output changed; invalidate run');
          if(i>=0) log({cell:'pps manuals '+op+' ×'+c,name:'blood',i,c,pages:items.map(p=>p.id),
            bytes:results.reduce((a,b)=>a+b.length,0),...stats,pps:1000*items.length/stats.ms});
        }
      }
    }
    log({end:new Date().toISOString(),load:os.loadavg(),...utilization(t)});
    report(out);
  } finally {await drain('blood');}
}
