// Run in a checkout with the pilot version of the lab and its reference cache.
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
const root=pathToFileURL(process.cwd()+'/tests/').href;
const {serve}=await import(root+'lab/server.mjs');
const {corpus}=await import(root+'corpus/corpus.mjs');
const {invoke,probe}=await import(root+'lab/engine.mjs');
const {decode}=await import(root+'lab/png.mjs');
const {refDir,references}=await import(root+'lab/chrome.mjs');
const {visual}=await import(root+'lab/score.mjs');
const read=f=>JSON.parse(fs.readFileSync(new URL('./results/pilot/'+f+'.json',import.meta.url)));
const lab=read('compare'),failures=read('gates').filter(g=>!g.pass);
const pages=corpus();
const server=await serve();
try {
 const refs=await references(pages.filter(p=>failures.some(g=>g.id===p.id)),server.url,{jobs:3});
 if(refs.chrome!==lab.chrome || refs.fonts!==lab.fonts || refs.failed.length) throw Error('reference mismatch');
for(const g of failures) {
 const p=pages.find(x=>x.id===g.id), url=server.url(p);
 const dir=refDir(p,lab.chrome,lab.fonts);
 if(!fs.existsSync(dir+'/ref.json')){console.log('missing',g.id);continue;}
 const r=JSON.parse(fs.readFileSync(dir+'/ref.json'));
 const a={bin:process.argv[2]||'out/blood-browser'};
 if(!lab.results.some(x=>x.id===p.id&&x.hash===p.hash)) throw Error('changed page '+p.id);
 const raw=await invoke(a,p,url,probe);
 const seen=raw.value??raw;
 const table=new Map(seen.rects.map(r=>[r[0],r.slice(1)]));
 const off=r.rects.filter(([k,...v])=>!table.has(k)||v.some((x,i)=>Math.abs(x-table.get(k)[i])>1));
 const got=await invoke(a,p,url);
 const src=fs.readFileSync(dir+'/ref.png');
 const score=visual(src,got.png);
 const out={id:p.id,viewport:[p.width,p.height,p.shot],off:off.length,total:r.rects.length,examples:off.slice(0,4).map(([k,...v])=>[k,v,table.get(k)]),score};
 if(g.reason.includes('load-time')){
  const load={...p,category:'test',wait:undefined,shot:'viewport'};
  const q=await invoke(a,load,url,probe), t=q.value??q;
  const png=(await invoke(a,load,url)).png;
  const settled=(await invoke(a,{...p,shot:'viewport'},url)).png;
  out.lengths=[t.text.length,seen.text.length,r.rects.length];
  out.loadVsWait=visual(settled,png).visual;
  out.sizes=[[decode(src).w,decode(src).h],[decode(png).w,decode(png).h]];
 }
 console.log(JSON.stringify(out));
}
} finally {await server.close()}
