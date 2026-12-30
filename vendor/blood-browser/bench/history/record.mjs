// Run on the measurement host. Read the public demo's aggregate rows only;
// never export free-form fields or unvalidated windows.
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {spread} from '../report.mjs';

const check=b=>{if(!b)throw Error('invalid benchmark evidence');};
function number(v){check(Number.isFinite(v)&&v>=0);return v;}
const hostKeys='before during after'.split(' ');
export const engines=['blood','shell'];
export function steal(w){
  if(w?.rejected) return null;
  const values=hostKeys.map(k=>number(w?.[k]?.steal));
  check(values.every(v=>v<=.01));
  return values.map(v=>+(v*100).toFixed(4));
}

export function demo(rows){
  const out={};
  for(const [kind,count] of [['automation',3],['automation',100],['crawl',933]]){
    const group=out[kind+count]={};
    for(const e of engines){
      const xs=rows.filter(r=>r.kind===kind&&r.count===count&&r.name===e);
      const accepted=xs.filter(x=>x.ok&&!x.discard&&steal(x));
      const r=group[e]={started:xs.filter(x=>x.reason!=='busy').length,passed:xs.filter(x=>x.ok).length,accepted:accepted.length};
      if(accepted.length!==3)continue;
      check(xs.length===3&&accepted.map(x=>x.round).sort().join()==='0,1,2');
      for(const [label,key] of Object.entries({ms:kind==='crawl'?'ms':'duration',cpu:'cpuSec',pss:'pssMiB',rss:'rssMiB',peak:'peakMiB'}))
        r[label]=spread(accepted.map(x=>number(x[key]))).map(v=>+v.toPrecision(6));
    }
  }
  return out;
}

export function record(publicRows){
  const [m,...rows]=publicRows;
  check(!m.smoke&&!m.dirty&&m.cores===8&&m.cpu.includes('EPYC'));
  check(/^[0-9a-f]{40}$/.test(m.commit)&&Number.isFinite(Date.parse(m.date)));
  check(rows.pop()?.end&&rows.length>0);
  return {commit:m.commit,day:new Date(m.date).toISOString().slice(0,10),cores:m.cores,public:demo(rows)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const rows=fs.readFileSync(process.argv[2]+'/raw.jsonl','utf8').trim().split('\n').map(JSON.parse);
    console.log(JSON.stringify(record(rows)));
  }catch{console.error('No valid public run to export');process.exitCode=2;}
}
