// Prioritize lost or added DOM content separately from timeouts and
// reference errors. No text, script source or stack frames on stdout.
import fs from 'node:fs';
import {root} from './chrome.mjs';
import {readJson,writeJson} from '../lab/util.mjs';
import {extra} from './compare.mjs';

export function gaps(r){
  if(r.dice==null)return {};
  if(!r.ref||!r.got)return {lost:Math.max(0,r.ref-2),added:Math.max(0,r.got-2)};
  const pad=Math.min(3,r.ref,r.got)-1;
  const common=Math.round(r.dice*(r.ref+r.got-2*pad)/2);
  return {lost:Math.max(0,r.ref-pad-common),added:Math.max(0,r.got-pad-common)};
}
if(process.argv[1]===new URL(import.meta.url).pathname){
  const dir=root+'/'+process.argv[2];
  const rows=readJson(dir+'/results.json'),issues=[],causes=new Map();
  const bands=['none','<250 KiB','<1 MiB','<3 MiB','3 MiB+'].map(label=>
    ({label,pages:0,textFailures:0,extra:0,timeouts:0}));
  for(const r of rows){
    const archive=readJson(root+'/pages/'+r.id+'/index.json');
    let bytes=0;
    for(const entry of archive.resources){
      if(entry.kind==='Script'&&entry.status===200) bytes+=fs.statSync(root+'/bytes/'+entry.body).size;
    }
    const band=bands[bytes===0?0:bytes<250*1024?1:bytes<1048576?2:bytes<3145728?3:4];
    band.pages++;
    if(r.failure||r.soft||r.chromeTimeout||!r.equal)band.textFailures++;
    if(r.extra)band.extra++;
    if(r.timeout)band.timeouts++;
    if(!r.failure&&!r.soft&&!r.chromeTimeout&&!r.extra&&r.equal)continue;
    const {id,key}=r;
    const {lost,added}=gaps(r);
    const got=readJson(dir+'/'+id+'/got.json',null);
    const ref=readJson(root+'/refs/'+id+'-'+key+'/ref.json',null);
    const flags=new Set();
    if(r.chromeTimeout||r.referenceFailure)flags.add('reference');
    if(r.soft)flags.add('settle cutoff');
    if(r.timeout)flags.add(r.failure.includes('quiet')?'idle':r.failure.includes('images')?'images/fonts':'load/process');
    if(got&&ref?.errors)for(const e of extra(ref.errors,got.errors)){
      const api=e.match(/^ReferenceError: ([a-zA-Z_$][a-zA-Z0-9_$]{0,40}) is not defined/);
      const group=api?'missing '+api[1]:e.startsWith('TypeError: Not a function')?'not callable':
        e.startsWith('RangeError: JavaScript heap')?'heap limit':e.includes('Script execution timed out')?'script deadline':
        e.startsWith('TypeError: Failed to fetch')?'fetch failed':
        e.startsWith('Error: Invariant: Expected document.currentScript')?'currentScript':
        e.match(/^\w{0,30}Error\b/)?.[0]||'other';
      flags.add(group);
    }
    const size=(lost||0)+(added||0);
    for(const group of flags){
      const a=causes.get(group)||{group,pages:0,volume:0,unequal:0};
      a.pages++;a.volume+=size;if(r.equal===false)a.unequal++;
      causes.set(group,a);
    }
    issues.push({id,textFail:!r.equal||!!r.failure||!!r.soft||!!r.chromeTimeout,lost,added,size,dice:r.dice,extra:r.extra,flags:[...flags],phase:got?.phase,
      active:got?.active,pending:got?.pending,backlog:got?.backlog,
      scriptMs:got?Math.round((got.us[got.stages.indexOf('script')]||0)/1000):null});
  }
  issues.sort((a,b)=>b.size-a.size);
  const groups=[...causes.values()].sort((a,b)=>b.pages-a.pages);
  writeJson(dir+'/impact.json',{issues,groups,bands});
  console.table(bands);
  console.table(groups);
  console.table(issues.slice(0,14).map(({id,lost,added,extra,flags})=>({id,lost,added,extra,flags:flags.join(', ')})));
  console.table([0,1,100,1000].map((lo,i)=>{
    const hi=[1,100,1000,Infinity][i];
    const xs=issues.filter(r=>r.textFail&&r.lost!=null&&r.size>=lo&&r.size<hi);
    return {lo,hi,pages:xs.length,volume:xs.reduce((s,r)=>s+r.size,0)};
  }));
}
