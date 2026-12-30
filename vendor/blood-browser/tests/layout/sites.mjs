// Geometry-only run over the generated multi-section pages with real resources.
// Usage: SITE_PROBE=/tmp/site-probe node tests/layout/sites.mjs /tmp/geometry.json [site-news]
import fs from 'node:fs';
import {corpus} from '../corpus/corpus.mjs';
import {serve} from '../lab/server.mjs';
import {load,RECTS,STOP} from '../lab/cdp.mjs';
import {Pool,MAX_FULL} from '../lab/chrome.mjs';
import {pool,run} from '../lab/util.mjs';
const [, ,out,category='site'] = process.argv;
const pages=corpus({category});
const cache=out+'.chrome';
const saved=fs.existsSync(cache)?JSON.parse(fs.readFileSync(cache)):{};
const server=await serve(), chrome=new Pool();
const expr='JSON.stringify([document.documentElement.scrollWidth,document.documentElement.scrollHeight,JSON.parse('+RECTS+')])';
let all=[];
try {
  await pool(pages,4,async(p,i,slot)=>{
    const url=server.url(p);
    if(!saved[p.hash]) saved[p.hash]=await chrome.use(slot,async b=>{
      const page=await b.page(p);
      try {
        await load(page,url,{...p,quiet:5});
        await page.eval(STOP);
        return JSON.parse(await page.eval(expr));
      } finally {await page.close();}
    });
    try {
      const result=await run(process.env.SITE_PROBE||'/tmp/site-probe',[url,String(p.width),String(p.height),p.shot,expr],{timeout:25000});
      if(result.code!==0) throw Error(result.stderr||result.signal||'probe exit '+result.code);
      const [sw,sh,data]=JSON.parse(result.stdout);
      const got=typeof data==='string'?JSON.parse(data):data;
      if(!Array.isArray(got[2])) throw Error('missing geometry');
      all[i]={id:p.id,category:p.category,w:p.width,h:p.height,want:saved[p.hash],got,sw,sh,shot:p.shot};
    } catch(e) {console.error(p.id,e.message.slice(0,200));all[i]={id:p.id,category:p.category,w:p.width,h:p.height,want:saved[p.hash],got:[0,0,[]]};}
  });
} finally {
  await chrome.close();await server.close();
  fs.writeFileSync(cache,JSON.stringify(saved));
}
fs.writeFileSync(out,JSON.stringify(all));
const stats={};
for(const {category,want,got,sw,sh,shot,w,h} of all){
  const boxes=new Map(got[2].map(([key,...r])=>[key,r]));
  for(const name of [category,'total']){
    const s=stats[name]??={pages:0,shotSize:0,wrongSize:0,dy:0,boxes:0,wrong:0};
    s.pages++;
    if(sw!==w || sh!==(shot==='full'?Math.max(h,Math.min(want[1],MAX_FULL)):h))s.shotSize++;
    if(Math.abs(want[0]-got[0])>1 || Math.abs(want[1]-got[1])>1) s.wrongSize++;
    s.dy+=Math.abs(want[1]-got[1]);
    for(const [key,...r] of want[2]){
      s.boxes++;
      if(!boxes.has(key)||!r.every((v,k)=>Math.abs(v-boxes.get(key)[k])<=1))s.wrong++;
    }
  }
}
console.table(stats);
