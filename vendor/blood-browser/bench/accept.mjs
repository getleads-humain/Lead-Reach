// Final-run checks are additional to the ordinary paired checks, not a way
// of turning partial quick results into full results.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {sha,sleep} from '../tests/lab/util.mjs';
import {ticks,utilization} from './meter.mjs';
import {automationTable} from './automation.mjs';
import {names} from './browsers.mjs';
import {ids} from './pages.mjs';
import {report} from './report.mjs';

const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const lines=file=>fs.readFileSync(file,'utf8').trim().split('\n').map(JSON.parse);

export function gateCounts(gates,lab){
  assert.equal(lab.suite,'compare-blood');
  const pages=gates.filter(g=>g.id.includes('/'));
  assert.deepEqual(pages.map(g=>g.id).sort(),ids.toSorted());
  for(const g of pages){
    const row=lab.results.find(r=>r.id===g.id);
    assert.ok(row && !['reference','error'].includes(row.status),'lab failure '+g.id);
    if(!g.pass) {assert.ok(g.reason && !g.reason.startsWith('preflight:'),g.id+' '+g.reason);continue;}
    for(const n of names) assert.ok(!g.checks[n].markdownError,g.id+' '+n+' Markdown error');
    assert.ok(row.pass && Object.values(row.checks).every(Boolean));
    for(const n of names) assert.ok(g.checks[n].visual>=.99);
    if(!g.noMarkdown){
      assert.ok(g.audit.referenceChars>0 && !g.audit.reason);
      const pairs=names.flatMap((n,i)=>names.slice(i+1).map(other=>n+'/'+other));
      assert.deepEqual(Object.keys(g.audit.pairs).sort(),pairs.sort(),'wrong Markdown pairs for '+g.id);
      assert.ok(Object.values(g.audit.pairs).every(t=>t>=.95));
      for(const n of names) assert.ok(g.audit.checks[n].visible>=.95 && g.audit.checks[n].chars>0);
    }
  }
  const eligible=pages.filter(g=>g.pass);
  const counts={screenshot:eligible.length,markdown:eligible.filter(g=>!g.noMarkdown).length};
  assert.ok(counts.markdown>0,'no qualifying Markdown mix');
  return counts;
}

export function cleanEnd(end){
  assert.ok(end?.end && Number.isFinite(end.steal) && end.steal>=0 && end.steal<=.01,'incomplete run or excess CPU steal');
}

function accept(dir,revision,full){
  const hash=sha(fs.readFileSync('out/blood-browser'));
  function same(meta) {
    assert.equal(meta.commit,revision);
    assert.equal(meta.binary,hash);
    assert.equal(meta.dirty,false);
  }
  const audit=dir+'/audit';
  same(read(audit+'/manifest.json'));
  console.log('audit',gateCounts(read(audit+'/gates.json'),read(audit+'/compare.json')));
  if(!full) return;
  const path=dir+'/full';
  const gates=read(path+'/gates.json');
  const counts=gateCounts(gates,read(path+'/compare.json'));
  for(const id of ['blank','small','service control']) assert.ok(gates.find(g=>g.id===id && g.pass && !g.noMarkdown),id);
  const [meta,...rows]=lines(path+'/raw.jsonl');
  same(meta);
  assert.equal(meta.mode,'--full');
  assert.equal(meta.reps,20);
  cleanEnd(rows.at(-1));
  assert.ok(!rows.some(r=>'profileError' in r));
  for(const g of gates.filter(g=>g.pass && g.id!=='service control')){
    const observations=rows.filter(r=>r.stages && r.id===g.id);
    assert.deepEqual(observations.map(r=>r.i),Array.from({length:20},(_,i)=>i),g.id+' stages');
  }
  const summary=report(path);
  const labels=['cold blank','cold small'];
  for(const op of ['screenshot','markdown']){
    labels.push(op+' small');
    for(const g of gates.filter(g=>g.id.includes('/') && g.pass && (op!=='markdown'||!g.noMarkdown))) labels.push(op+' '+g.id);
    for(const c of [1,2,4,8,16,32]) labels.push('pps corpus '+op+' ×'+c);
  }
  for(const n of names) for(const label of labels) assert.ok(summary.cells[label+' | '+n],label);
  for(const name of ['automation','webdriver']){
    const base=(name==='automation'?path:dir+'/webdriver')+'/'+name;
    const [header,...data]=lines(base+'.jsonl');
    same(header);
    cleanEnd(data.pop());
    assert.equal(data.length,60);
    automationTable(data,20,name==='automation'?undefined:['connect','session','tab','flow','total']);
    const checks=read(base+'-gates.json');
    assert.deepEqual(checks.map(g=>g.name).sort(),names.toSorted());
    assert.ok(checks.every(c=>c.visual>=.99));
  }
  const fixed=lines(dir+'/fixed.jsonl');
  cleanEnd(fixed.at(-1));
  assert.equal(fixed[0].n,30);
  assert.equal(fixed[0].commit,revision);
  assert.deepEqual(fixed[0].binary,[hash]);
  console.log('complete, pending review',counts);
}

if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const [mode,dir,rev]=process.argv.slice(2);
  if(mode==='idle'){
    for(let i=0;i<110;i++){
      const before=ticks();
      await sleep(10000);
      const {busy,steal}=utilization(before);
      const load=parseFloat(fs.readFileSync('/proc/loadavg','utf8'));
      if(load<=2 && busy<.10 && steal<=.01) process.exit(0);
    }
    throw Error('host did not become idle');
  } else {
    assert.ok(['audit','candidate'].includes(mode));
    accept(dir,rev,mode==='candidate');
  }
}
