#!/usr/bin/env node
// What a run says, in Markdown: rates by category, what changed since another run, and the
// failures grouped by cause. Reads results.json of any suite, from a runner or from tools/fleet.
//
//   tests/run report RESULTS... [--baseline RESULTS] [--causes [--kind harness] [--top 30]] [--save FILE]
//
// --save joins shards into one file, to be the next run's baseline.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { args, readJson, writeJson } from './util.mjs';

/** All rows of a run, whether it was one process or a fleet of shards. */
export function open(files) {
  const parts=files.flatMap(f=>{
    if(fs.statSync(f).isDirectory()) f=path.join(f,'results.json');
    const r=readJson(f);
    return r.shards||[r];
  });
  // A suite of tens of thousands of variants lists only its failures, with totals by category.
  const rows=parts.flatMap(p=>p.results||p.failures);
  if(new Set(rows.map(r=>r.id+' '+(r.mode||r.kind||''))).size!==rows.length) throw Error('the same test twice: are these shards of one run?');
  if(!parts[0].results) {
    const totals={};
    for(const p of parts) for(const [k,c] of Object.entries({'**All**':p,...p.categories})) {const t=totals[k]??={total:0,passed:0}; t.total+=c.total; t.passed+=c.passed;}
    return {...parts[0],rows,totals};
  }
  return {...parts[0],rows};
}
const pct=(a,b)=>b?(100*a/b).toFixed(1)+'%':'';
const table=(head,rows)=>['| '+head.join(' | ')+' |','|'+head.map((_,i)=>i?'---:':'---').join('|')+'|',...rows.map(r=>'| '+r.join(' | ')+' |')].join('\n');
const groups=(rows,f)=>{const m=new Map(); for(const r of rows) {const k=f(r); if(!m.has(k)) m.set(k,[]); m.get(k).push(r);} return [...m].sort((a,b)=>a[0]<b[0]?-1:1);};
const sum=(rows,k)=>rows.reduce((n,r)=>n+(r[k]||0),0), n=(rows,f)=>rows.filter(f).length;

export function categories(run) {
  if(run.totals) return table(['Directory','Variants','Pass','Rate'],Object.entries(run.totals).sort((a,b)=>a[0]<b[0]?-1:1).map(([k,c])=>[k,c.total,c.passed,pct(c.passed,c.total)]));
  if(run.rows.some(r=>r.kind)) return groups(run.rows,r=>r.kind).map(([kind,rows])=>{
    const harness=kind==='harness', line=(name,x)=>[name,x.length,n(x,r=>r.pass),pct(n(x,r=>r.pass),x.length),
      ...(harness?[sum(x,'total'),pct(sum(x,'passed'),sum(x,'total'))]:[n(x,r=>r.blank)]),n(x,r=>r.status==='crash'),n(x,r=>r.status==='timeout')];
    return '### '+{harness:'testharness.js files',ref:'Reftests',crash:'Crash tests'}[kind]+'\n\n'+table(['Area','Files','Pass','Rate',...(harness?['Subtests','Subtest rate']:['Blank on both sides']),'Crash','Timeout'],
      [line('**All**',rows),...groups(rows,r=>r.category).map(([k,x])=>line(k,x))]);
  }).join('\n\n');
  const checks=run.rows.some(r=>r.checks)?['visual','text','rects','title','errors']:[];
  const line=(name,x)=>[name,x.length,n(x,r=>r.pass),pct(n(x,r=>r.pass),x.length),...checks.map(k=>pct(n(x,r=>r.checks?.[k]),x.length)),n(x,r=>r.status==='crash'),n(x,r=>r.status==='timeout')];
  return table(['Category','Total','Pass','Rate',...checks,'Crash','Timeout'],[line('**All**',run.rows),...groups(run.rows,r=>r.category.replace(/^(site|app)-.*/,'$1')).map(([k,x])=>line(k,x))]);
}

/** A message without what differs from test to test, so equal causes read the same. */
export const cause=m=>String(m).split('\n')[0].replace(/https?:\/\/[^\s)]+/g,'URL').replace(/\b0x[0-9a-f]+\b/gi,'N').replace(/-?\b\d+(\.\d+)?(e[+-]?\d+)?\b/gi,'N')
  .replace(/^(Uncaught|Unhandled rejection:?) /,'').replace(/^.*?((?:\w*Error|blood trap): )/,'$1').replace(/^assert_\w+: (.{0,60}).*?(expected|got).*$/,(m,a)=>m.slice(0,110)).slice(0,170).trim();

/** Causes by how many files show them, each with its shortest example. */
export function causes(rows) {
  const m=new Map();
  for(const r of rows) {
    if(r.pass) continue;
    const said=new Set([r.message,...(r.notes||[]).filter(x=>/Error/.test(x)),...(r.failures||[]).map(f=>f.message)].filter(Boolean).map(cause));
    if(!said.size) said.add(r.status+' without a message');
    for(const c of said) {
      const e=m.get(c)||{cause:c,files:0,example:r.id};
      e.files++; if(r.id.length<e.example.length) e.example=r.id;
      m.set(c,e);
    }
  }
  return [...m.values()].sort((a,b)=>b.files-a.files);
}

if(process.argv[1]===fileURLToPath(import.meta.url)) {
  const a=args(undefined,['causes']);
  if(!a._.length) throw Error('which results?');
  const run=open(a._);
  // --save may replace the very file we are comparing against.
  const before=a.baseline ? open([a.baseline]) : null;
  if(a.kind) run.rows=run.rows.filter(r=>r.kind===a.kind);
  if(a.category) run.rows=run.rows.filter(r=>r.category.startsWith(a.category));
  if(a.save && run.totals) {const {'**All**':all,...categories}=run.totals; writeJson(a.save,{...run,rows:undefined,totals:undefined,shard:undefined,...all,categories,failures:run.rows});}
  else if(a.save) writeJson(a.save,{...run,rows:undefined,shard:undefined,categories:undefined,total:run.rows.length,passed:n(run.rows,r=>r.pass),results:run.rows});
  console.log(run.suite+' at `'+run.commit+'`'+(run.wpt?', WPT `'+run.wpt.slice(0,10)+'`':'')+'\n');
  if(a.causes) console.log(table(['Cause','Files','Example'],causes(run.rows).slice(0,+(a.top||30)).map(c=>['`'+c.cause.replace(/[|`]/g,' ')+'`',c.files,c.example])));
  else console.log(categories(run));
  if(before) {
    const id=r=>r.id+' '+(r.mode||'');
    if(run.totals) {
      const failed=new Map(before.rows.map(r=>[id(r),r])), now=new Set(run.rows.map(id)), fresh=run.rows.filter(r=>!failed.has(id(r)));
      console.log('\nSince the baseline: '+[...failed.keys()].filter(k=>!now.has(k)).length+' failures are gone, '+fresh.length+' are new.');
      for(const r of fresh.slice(0,+(a.top||30))) console.log('- new '+id(r)+': '+r.message.split('\n')[0].slice(0,160));
      process.exit(0);
    }
    const old=new Map(before.rows.map(r=>[r.id,r])), both=run.rows.filter(r=>old.has(r.id));
    const lost=both.filter(r=>old.get(r.id).pass && !r.pass), won=both.filter(r=>!old.get(r.id).pass && r.pass);
    console.log('\nSince the baseline: '+won.length+' newly pass, '+lost.length+' no longer do, '+(run.rows.length-both.length)+' are new.');
    for(const r of lost.slice(0,+(a.top||30))) console.log('- lost '+r.id+': '+String(r.message||r.failures?.[0]?.message||r.status).split('\n')[0].slice(0,160));
  }
}
