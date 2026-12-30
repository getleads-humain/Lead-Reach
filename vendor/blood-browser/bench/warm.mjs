import fs from 'node:fs';
import {pool,writeJson} from '../tests/lab/util.mjs';
import {preflight} from './pages.mjs';
import {names,connect} from './browsers.mjs';
import {drain} from './meter.mjs';

export const order=i=>names.slice(i%3).concat(names.slice(0,i%3));

export function workload(pages,c,i,quick) {
  const n=pages.length*Math.ceil((quick?c:2*c)/pages.length);
  return Array.from({length:n},(_,j)=>pages[(i+j)%pages.length]);
}

export async function warm({pages,lab,out,tmp,quick,reps,meter,log,gates,saturation=false,serviceOnly=false,latencyOnly=false}) {
  const drivers={},expected={},eligible={screenshot:[],markdown:[]};
  try {
    for(const n of names) drivers[n]=await connect(n,tmp);
    for(const p of pages) {
      const {gate,outputs}=await preflight(p,drivers,p.id==='small'?null:lab);
      if(p.id==='small') gate.id='service control';
      else gates.splice(gates.findIndex(x=>x.id===p.id),1);
      gates.push(gate);
      if(!gate.pass) continue;
      expected[p.id]=outputs;
      eligible.screenshot.push(p);
      if(!gate.noMarkdown) eligible.markdown.push(p);
    }
    writeJson(out+'/gates.json',gates);
    if(!quick && !latencyOnly && reps>0 && (!eligible.screenshot.some(p=>p.id!=='small') ||
        !eligible.markdown.some(p=>p.id!=='small'))) throw Error('no eligible corpus mix; see gates.json');
    if(serviceOnly) {
      // Same gates as comparative runs. No competing browsers (or
      // idle shared mappings) during this longer service-only sweep.
      for(const n of ['chrome','shell']) await drain(n);
    }
    let rows=[];
    async function batch(cell,op,c,items,i) {
      for(const name of (serviceOnly?['blood']:order(i+3))) {
        const results=[];
        const work=()=>pool(items,c,async(p,j)=>{results[j]=await drivers[name](p,op);});
        let stats;
        if(i<0) await work();
        else ({stats}=await meter.measure(name,items.length,work));
        const bad=items.find((p,j)=>!results[j].equals(expected[p.id][name][op]));
        if(bad) throw Object.assign(Error('unstable '+bad.id+' '+op+' '+name),{unstable:bad,why:name+' gave another '+op+' than before, in '+cell+' #'+i});
        if(i>=0) rows.push({cell,name,i,c,pages:items.map(p=>p.id),bytes:results.reduce((a,b)=>a+b.length,0),
          ...stats,...(cell.startsWith('pps')?{pps:1000*items.length/stats.ms}:{})});
      }
    }
    // A page that any browser can't repeat to the byte is no fair work for one of them, whoever it was: it leaves for all
    // three, with its rows, and gates.json says why. What it was part of is measured again without it.
    async function stable(work) {
      for(;;) try { return await work(); } catch(e) {
        const id=e.unstable?.id, gate=gates.find(g=>g.id===id);
        if(!id?.includes('/') || gates.filter(g=>g.unstable).length>=3) throw e;
        Object.assign(gate,{pass:false,unstable:true,reason:'not repeatable: '+e.why});
        for(const op in eligible) eligible[op]=eligible[op].filter(p=>p.id!==id);
        rows=rows.filter(r=>!r.pages.includes(id));
        writeJson(out+'/gates.json',gates);
        console.log('dropped '+id+': '+e.why);
      }
    }
    const ops=['screenshot','markdown'];
    // Each preflight has already rendered each page and both outputs once.
    for(const op of (saturation?[]:ops)) for(const p of eligible[op].slice()) await stable(async()=>{
      if(eligible[op].includes(p)) for(let i=0;i<reps;i++) await batch(op+' '+p.id,op,1,[p],i);
    });
    // Every batch holds every page, so without one of them all sweeps start again.
    if(!latencyOnly) await stable(async()=>{ for(const op of ops) {
      // Never mix the small control with actual corpus observations.
      const corpus=eligible[op].filter(p=>p.id!=='small');
      const mix=corpus.length?corpus:eligible[op];
      const label=corpus.length?'corpus':'control only';
      if(!mix.length) continue;
      for(const c of (quick?[1,4]:[1,2,4,8,16,32])) {
        for(let i=-1;i<reps;i++) {
          const items=workload(mix,serviceOnly?Math.max(16,c):c,Math.max(i,0),quick);
          await batch('pps '+label+' '+op+' ×'+c,op,c,items,i);
        }
      }
    } });
    for(const row of rows) log(row);
  } finally {
    for(const n of names) await drain(n);
    fs.rmSync(tmp,{recursive:true,force:true,maxRetries:5});
  }
}
