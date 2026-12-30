import {spread} from '../report.mjs';

// Headless Chromium (chrome-headless-shell) and Chrome with a real window, under Xvfb.
// BB_DEMO_ENGINES=blood,shell leaves out the one with a window.
export const engines=(process.env.BB_DEMO_ENGINES||'blood,shell,chrome').split(',');
export const order=i=>engines.slice(i).concat(engines.slice(0,i));
export function verdict(kind,n,code,stdout,stderr){
  if(kind==='crawl'){
    const urls=Number(/Crawler results[^\n]*urls=(\d+)/.exec(stderr)?.[1]||0);
    const visits=[...stderr.matchAll(/\bfetch url=(\S+)/g)].map(m=>m[1]);
    const distinct=new Set(visits).size;
    // The upstream crawler logs fetcher errors but can still return 0.
    return {ok:code===0&&urls===n&&visits.length===n&&distinct===n&&!/\bERROR\b/.test(stderr),
      urls,visits:visits.length,distinct};
  }
  const runs=Number(/total runs (\d+)/.exec(stdout)?.[1]||0);
  const duration=Number(/total duration \(ms\) (\d+)/.exec(stdout)?.[1]);
  return {ok:code===0&&runs===n&&duration>0,runs,duration};
}
export function table(meta,rows) {
  const lines=['# Provisional public demo · '+meta.date,'',meta.commit+' · '+meta.cpu+' × '+meta.cores+' · Linux '+meta.kernel,
    '',meta.versions.join(' · '),'','Demo '+meta.demo+'; crawl fixture '+meta.site+'. Loopback only. Pool 1. New browser each round.',
    '','Median / p10 / p90 of three rounds. Browser cgroup CPU seconds and peak MiB during the complete client command. Automation time is the upstream internal timer; client wall includes driver startup. Invalid rows have no timing.',
    '','|Task|Browser|Wait (same for all)|Passed / tried|Time ms|Client wall ms|CPU s|PSS|RSS|cgroup|',
    '|---|---|---|---|---|---|---|---|---|---|'];
  for(const [kind,count] of meta.tasks) for(const name of engines) {
    const rs=rows.filter(r=>r.kind===kind&&r.count===count&&r.name===name);
    const ok=rs.filter(r=>r.ok&&!r.discard);
    const cols=[kind+' ×'+count,name,kind==='crawl'?'Navigate + ≥1 link':'load + price & reviews',
      ok.length+' / '+rs.length];
    const valid=ok.length===3&&rs.length===3&&[0,1,2].every(i=>ok.some(r=>r.round===i));
    for(const key of [kind==='crawl'?'ms':'duration','ms','cpuSec','pssMiB','rssMiB','peakMiB'])
      cols.push(valid?spread(ok.map(r=>r[key])).map(v=>+v.toPrecision(5)).join(' / '):'—');
    lines.push('| '+cols.join(' | ')+' |');
  }
  return lines.join('\n')+'\n';
}
