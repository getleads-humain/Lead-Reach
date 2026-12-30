import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {engines} from './record.mjs';
const f=n=>Number.isFinite(n)?String(+n.toPrecision(4)):'—';
const pair=(a,b)=>f(a)+' / '+f(b);
const med=(r,k)=>r?.[k]?.[0];
const row=(...values)=>'| '+values.join(' | ')+' |';
const series={automation3:'First 3',automation100:'100 runs',crawl933:'933 URLs'};
const spread=a=>a?.length?a.slice(0,3).map(f).join(' / '):'—';
const label={blood:'Blood',shell:'headless Chrome'};

export function render({commit,day,public:pub}){
  const rev=commit.slice(0,8);
  const a=['## '+rev+' · '+day,'',
    '[Public evidence](../results/epyc-'+rev+'/raw.jsonl) · [public spreads](../results/epyc-'+rev+'/results.md).',
    '','Public CDP demo. CPU is seconds for the entire trial. Ratios compare medians (headless Chrome ÷ Blood).',
    '',row('Task','Wait (both browsers)','Browser','Accepted / tried','ms','CPU s','Peak PSS MiB'),
    row('---','---','---','---:','---:','---:','---:')];
  for(const [key,name] of Object.entries(series)){
    const g=pub[key];
    for(const e of engines){
      const x=g?.[e];
      a.push(row(name,key==='crawl933'?'Navigate + link':'load + price & reviews',
        label[e],x?pair(x.accepted,3):'not run',spread(x?.ms),spread(x?.cpu),spread(x?.pss)));
    }
  }
  a.push('',row('Task','Time ×','PSS ×'),row('---','---:','---:'));
  for(const [key,name] of Object.entries(series)){
    const b=pub[key]?.blood,s=pub[key]?.shell;
    a.push(row(name,f(med(s,'ms')/med(b,'ms')),f(med(s,'pss')/med(b,'pss'))));
  }
  return a.join('\n');
}

export function book(entries){
  return ['# EPYC target history · provisional',
    'One dedicated 8-vCPU, 16 GiB Linux guest. Blood against chrome-headless-shell on the public demo. Paired, checked outputs only. Spreads: median / p10 / p90. The JSONL also records max, unpaired failures and steal checks. A dash is not zero.',
    'PSS is sampled across the browser tree. No sample proves a universal bound. Do not treat marginal differences between revisions as speedups.',
    ...entries.toReversed().map(render)].join('\n\n')+'\n';
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  process.stdout.write(book(fs.readFileSync(process.argv[2],'utf8').trim().split('\n').map(JSON.parse)));
