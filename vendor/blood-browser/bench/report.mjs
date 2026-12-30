import fs from 'node:fs';
import {pathToFileURL} from 'node:url';

export function spread(values) {
  if(!values.length || !values.every(Number.isFinite)) throw Error('missing measurement');
  const a=values.toSorted((x,y)=>x-y);
  return [.5,.1,.9].map(q=>{
    const i=q*(a.length-1), j=Math.floor(i);
    return a[j]+(i-j)*(a[Math.ceil(i)]-a[j]);
  });
}
function fmt(a) { return a.map(x=>+x.toPrecision(4)).join(' / '); }
// Also enforce pairing when regenerating from archived results. Never report
// an incomplete cell, an unmatched batch, or an ungated corpus measurement.
function validate(meta,rows,gates) {
  const ok=new Set(gates.filter(g=>g.pass).map(g=>g.id));
  const noMarkdown=new Set(gates.filter(g=>g.noMarkdown).map(g=>g.id));
  const jobs=new Map();
  const sweep=['--manuals','--service-load','--pilot','--throughput'].includes(meta.mode);
  const full=meta.mode==='--full';
  const clients=[1,2,4,8,16,32];
  const subject=meta.mode==='--manuals'?'manuals':'corpus';
  for(const row of rows.filter(r=>r.cell)) {
    const {name,cell,i,pages,c}=row;
    const valid=pages?.length ? pages.every(id=>{
      const key=id==='small'?'service control':id;
      return ok.has(key) && (!cell.split(' ').includes('markdown') || !noMarkdown.has(key));
    })
      : cell.startsWith('cold ') && ok.has(cell.slice(5));
    if(!valid) throw Error('ungated '+cell);
    if(!Number.isInteger(i) || i<0 || i>=meta.reps) throw Error('bad repetition '+cell);
    if(full) {
      const n=pages?.length||1;
      if(!(row.ms>0 && row.samples>0 && row.pssMiB>0 && row.rssMiB>0 && row.peakMiB>0 &&
          row.cpuSec>=0 && Math.abs(row.perPageCpuSec-row.cpuSec/n)<=1e-10)) throw Error('bad accounting '+cell);
      if(!cell.startsWith('cold ') && !cell.startsWith('pps ') &&
        (n!==1 || c!==1 || !['screenshot '+pages[0],'markdown '+pages[0]].includes(cell))) throw Error('wrong page '+cell);
    }
    if(sweep || (full && cell.startsWith('pps '))) {
      const expected=[...ok].filter(id=>!full || id.includes('/')).filter(id=>!cell.includes('markdown') || !noMarkdown.has(id));
      const n=pages?.length;
      if(!n || n<2*c || n%expected.length || !clients.includes(c) ||
         expected.some(id=>pages.filter(x=>x===id).length!==n/expected.length))
        throw Error('unbalanced workload '+cell);
      if(!Number.isFinite(row.cpuSec) || !(row.ms>0) ||
          Math.abs(row.perPageCpuSec-row.cpuSec/n)>1e-10 ||
          Math.abs(row.pps-1000*n/row.ms)>1e-8) throw Error('bad accounting '+cell);
    }
    const key=cell+' #'+i;
    if(!jobs.has(key)) jobs.set(key,{pages,c,names:new Set()});
    const group=jobs.get(key);
    if(group.c!==c || JSON.stringify(group.pages)!==JSON.stringify(pages) || group.names.has(name))
      throw Error('unpaired '+key);
    group.names.add(name);
  }
  if(sweep || full) for(const op of ['screenshot','markdown']){
    if(op==='markdown' && ![...ok].some(id=>!noMarkdown.has(id))) continue;
    for(const c of clients) for(let i=0;i<meta.reps;i++){
      const label='pps '+subject+' '+op+' ×'+c+' #'+i;
      if(!jobs.has(label)) throw Error('missing batch '+label);
    }
  }
  for(const [key,{names}] of jobs) {
    const expected=['--manuals','--service-load'].includes(meta.mode)?['blood']:['blood','chrome','shell'];
    if(names.size!==expected.length || !expected.every(n=>names.has(n))) throw Error('incomplete '+key);
  }
}

export function report(out) {
  const [meta,...rows]=fs.readFileSync(out+'/raw.jsonl','utf8').trim().split('\n').map(JSON.parse);
  const gates=JSON.parse(fs.readFileSync(out+'/gates.json','utf8'));
  const end=rows.at(-1);
  if(!end?.end) throw Error('unfinished run');
  validate(meta,rows,gates);
  const contended=end.steal===undefined || end.steal>.01;
  const failed=gates.filter(p=>!p.pass);
  const corpus=gates.filter(p=>p.id.includes('/'));
  const md=[
    '# '+(meta.quick?'Provisional quick run':meta.mode==='--latency'?'Provisional latency run':['--manuals','--service-load'].includes(meta.mode)?'Provisional service only':meta.mode==='--pilot' || meta.mode==='--throughput'?'Provisional throughput':'Provisional full run')+' · '+meta.date,
    '',meta.commit+' · '+meta.cpu+' × '+meta.cores+' · Linux '+meta.kernel,
    '',Object.entries(meta.versions).map(([k,v])=>k+': '+v).join(' · '),
    ...(meta.mode==='--manuals'?['','Service load diagnostic only. CLI and worker consistency, not Chromium equivalence.']:[]),
    '',contended?'**Contended or unknown VM steal: discard for comparisons.**':'',
    'Initial load: '+meta.start.load.join(', ')+'. During measurement: '+(end.steal===undefined?'unknown':(100*end.steal).toFixed(1)+'%')+' steal.',
    '',corpus.filter(p=>!p.pass).length+' of '+corpus.length+' corpus pages excluded (see gates.json); startup and service controls are separate.',
    ...(!corpus.some(p=>p.pass)?['**No eligible corpus pages. Control diagnostics only.**']:[]),
    ...gates.filter(p=>p.noMarkdown).map(p=>'- '+p.id+': screenshot only; Markdown excluded ('+p.noMarkdown+')'),
    ...failed.map(p=>'- '+p.id+': '+p.reason.replace(/\s+/g,' ')),
    '', 'Blood and Chromium: wait for load. Median / p10 / p90. Peaks in MiB. Rows marked pps show pages/s, others ms.',
    ...(meta.turndown?['Warm Markdown: Blood built-in vs injected Turndown '+meta.turndown+'.']:[]),
    '', '| Cell | Engine | n | ms or pages/s | CPU s/page | PSS | RSS | cgroup |',
    '|---|---|---:|---:|---:|---:|---:|---:|'
  ];
  const cells={},stagesUs={};
  for (const [key,xs] of Object.entries(Object.groupBy(rows.filter(r=>r.cell),r=>r.cell+' | '+r.name))) {
    if(xs.length!==meta.reps) throw Error('incomplete '+key);
    const metrics=[xs[0].pps?'pps':'ms','perPageCpuSec','pssMiB','rssMiB','peakMiB'];
    const values=metrics.map(m=>spread(xs.map(x=>x[m])));
    cells[key]=Object.fromEntries(metrics.map((m,i)=>[m,values[i][0]]));
    md.push('| '+key+' | '+xs.length+' | '+values.map(fmt).join(' | ')+' |');
  }
  if(rows.some(r=>r.stages)) md.push('','## Blood diagnostics only (load, not gated) · µs','','| Page | Stage | n | Median / p10 / p90 |','|---|---|---:|---:|');
  for(const [id,xs] of Object.entries(Object.groupBy(rows.filter(r=>r.stages),r=>r.id))) {
    stagesUs[id]={};
    for(const k of new Set(xs.flatMap(x=>Object.keys(x.stages)))) {
      const observed=xs.filter(x=>Object.hasOwn(x.stages,k));
      const values=spread(observed.map(x=>x.stages[k]));
      stagesUs[id][k]=values[0];
      md.push('| '+id+' | '+k+' | '+observed.length+' | '+fmt(values)+' |');
    }
  }
  for(const row of rows.filter(x=>x.profileError)) md.push('','Incomplete profile: '+row.id+' ('+row.profileError+')');
  fs.writeFileSync(out+'/results.md',md.join('\n')+'\n');
  return {date:meta.date,commit:meta.commit,contended,excluded:failed.length,cells,stagesUs};
}
if(import.meta.url===pathToFileURL(process.argv[1]).href) report(process.argv[2]);
