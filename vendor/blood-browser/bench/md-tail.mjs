// Fixed replay assignment; no page identifiers, content or per-job times
// leave this process. Rank by median service time, not one unlucky stall.
import {args,pool} from '../tests/lab/util.mjs';
import {inputs} from './md-input.mjs';
import {service} from './md-profile.mjs';
const a=args(),jobs=Number(a.jobs||6);
const median=xs=>xs.toSorted((x,y)=>x-y)[1];
const spread=xs=>Math.max(...xs)-Math.min(...xs);
function summarize(name,groups) {
  const keys=new Set(groups.flat(1).flatMap(x=>Object.keys(x)));
  const result={};
  for(const key of keys){
    if(!/^(?:cascade |forced |probe |solve |style |layout$|script$|idle wait$|total$|markdown$|sheet index$|style$)/.test(key))continue;
    const totals=[0,1,2].map(i=>groups.reduce((s,x)=>s+(x[i][key]||0),0)/1e6);
    const counts=[0,1,2].map(i=>groups.filter(x=>key in x[i]).length);
    result[key]=[median(totals),spread(totals),median(counts),spread(counts)];
  }
  console.log(JSON.stringify({name,pages:groups.length,result}));
}
async function run(){
  if(!a.bin||!Number.isInteger(jobs)||jobs<1||jobs>32)throw Error();
  const {pages,load,close}=await inputs(a,jobs);
  const groups=pages.map(()=>[]);
  try{
    for(let i=0;i<3;i++){
      const client=await service(a.bin,jobs);
      try{
        await pool(Array.from({length:jobs},(_,k)=>k),jobs,async slot=>{
          for(let j=slot;j<pages.length;j+=jobs){
            const r=await (await client.request('markdown',{...load(pages[j],slot),timings:true,json:true})).json();
            if(!r.timings?.total||r.status>=400)throw Error();
            groups[j].push(r.timings);
          }
        });
      } finally {await client.close();}
    }
    const cost=x=>median(x.map(t=>t.total));
    groups.sort((x,y)=>cost(y)-cost(x));
    summarize('all',groups);
    summarize('tail',groups.slice(0,Math.ceil(groups.length/10)));
  }finally{await close();}
}
run().catch(()=>{console.error('incomplete timing sample');process.exitCode=2;});
