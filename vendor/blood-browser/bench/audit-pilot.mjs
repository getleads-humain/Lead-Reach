// Run from the old checkout with its original flags and reference cache.
// Audit the 24 screenshot-qualified IDs frozen in the archive; no timings.
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {audit} from './markdown.mjs';
import {textSimilarity} from '../tests/lab/score.mjs';
const root=pathToFileURL(process.cwd()+'/').href;
const {names,connect,bins}=await import(root+'bench/browsers.mjs');
const {drain}=await import(root+'bench/meter.mjs');
const {select,words}=await import(root+'bench/pages.mjs');
const {refDir,references}=await import(root+'tests/lab/chrome.mjs');
const {serve}=await import(root+'tests/lab/server.mjs');
const {commit,sha}=await import(root+'tests/lab/util.mjs');
const read=f=>JSON.parse(fs.readFileSync(new URL('./results/pilot/'+f,import.meta.url)));
const eligible=read('gates.json').filter(r=>r.pass);
const service=await serve();
const lab=read('compare.json');
const pages=select(service,false).filter(p=>eligible.some(r=>r.id===p.id));
const temp=fs.mkdtempSync('/tmp/bb-audit-');
const drivers={},results=[];
try {
  const refs=await references(pages,service.url,{jobs:3});
  if(refs.chrome!==lab.chrome || refs.fonts!==lab.fonts || refs.failed.length) throw Error('reference mismatch');
  for(const name of names) drivers[name]=await connect(name,temp);
  for(const p of pages){
    if(!lab.results.some(x=>x.id===p.id&&x.hash===p.hash)) throw Error('changed page '+p.id);
    const outputs={};
    for(const n of names) outputs[n]={markdown:await drivers[n](p,'markdown')};
    const gold=fs.readFileSync(refDir(p,lab.chrome,lab.fonts)+'/ref.txt','utf8');
    const old=names.every(n=>words(outputs[n].markdown)&&
      textSimilarity(words(outputs[n].markdown),words(outputs.chrome.markdown))>=.95);
    results.push({id:p.id,old,...audit(gold,outputs)});
  }
  console.log(JSON.stringify({commit:commit(),binary:sha(fs.readFileSync(bins.blood)),results},null,1));
} finally {
  for(const n of names) await drain(n);
  fs.rmSync(temp,{recursive:true,force:true,maxRetries:5});
  await service.close();
}
