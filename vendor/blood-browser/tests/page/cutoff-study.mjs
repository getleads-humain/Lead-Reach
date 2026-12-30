// Aggregate-only offline attribution. Run on a machine that has the
// recordings, passing three scorer output directories: load, settled,
// settled with more time. Keep every other setting and the scorer fixed.
// No page keys, URLs, text, stack traces or pictures go to stdout.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
const dirs=process.argv.slice(2);
const inc=(c,k)=>c[k]=(c[k]||0)+1;
function cutoff(r) {
  const sources=['frame','script','platform','event','network','timer','jobs','callback','idle','microtask','other'];
  for(const scope of ['job','script','settle'])for(const name of sources){
    const k='cutoff '+scope+' '+name;
    if(k in (r.timings||{}))return k;
  }
  for(const name of ['queued','data','frames','intervals','tasks','other']){
    const k='cutoff waiting settle '+name;
    if(k in (r.timings||{}))return k;
  }
  if(r.notes?.includes('page did not settle'))return 'stopped without trace';
  if(r.notes?.some(v=>/script execution timed out/i.test(v)))return 'script timeout without loader stop';
  return 'not reproduced';
}
function read(dir){
  const rs=fs.readFileSync(path.join(dir,'results.jsonl'),'utf8').trim().split('\n').map(l=>JSON.parse(l));
  const map=new Map(rs.map(r=>[r.key,r]));
  if(!rs.length||rs.length!==map.size||rs.some(r=>!/^[0-9a-f]{12}$/.test(r.key)))throw Error();
  return map;
}
function compare(rows,field){
  const scores=rows.map(r=>r.s[field]);
  const best=Math.max(scores[1],scores[2]);
  return best>scores[0]+.02?'later closer':best<scores[0]-.02?'earlier closer':'within .02';
}
function main(){
  if(dirs.length!==3)throw Error();
  const data=dirs.map(read);
  const keys=[...data[0].keys()];
  if(data.some(d=>d.size!==keys.length||keys.some(k=>!d.has(k))))throw Error();
  const report={pages:keys.length,failed:0,passes:dirs.map(()=>({content:0,visual:0})),cutoffs:{},dominant:{},effect:{},pixels:{},look:{},text:{},markdown:{}};
  for(const key of keys){
    const rows=data.map(d=>d.get(key));
    if(rows.some(r=>r.outcome!=='done')){report.failed++;continue}
    const t=rows[1].timings||{};
    const tasks=['frame','timer','idle','platform','network','callback','event','script','microtask'].map(k=>'task '+k);
    const top=tasks.reduce((x,y)=>(t[x]||0)>=(t[y]||0)?x:y);
    inc(report.dominant,t[top]?top:'unmeasured');
    inc(report.cutoffs,cutoff(rows[1]));
    for(const k of ['content','visual'])rows.forEach((r,i)=>{if(r.pass[k])report.passes[i][k]++});
    for(const k of ['pixels','look','text','md'])inc(report[k==='md'?'markdown':k],compare(rows,k));
    const same=['txt','md','png'].every(ext=>new Set(dirs.map(d=>createHash('sha256').update(fs.readFileSync(path.join(d,'pages',key,'got.'+ext))).digest('hex'))).size===1);
    const pass=rows.map(r=>r.pass);
    const effect=same?'identical':['content','visual'].some(k=>!pass[0][k]&&(pass[1][k]||pass[2][k]))?'later gains':
      ['content','visual'].some(k=>pass[0][k]&&!pass[1][k])?'earlier better':
      !pass[0].content||!pass[0].visual?'no recovery':'same passes';
    inc(report.effect,effect);
  }
  console.log(JSON.stringify(report));
  if(report.failed)process.exitCode=1;
}
try{main()}catch{console.error('Expected three complete, matching private scorer directories');process.exitCode=2}
