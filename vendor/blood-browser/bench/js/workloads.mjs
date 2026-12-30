// From the repo root: npm ci --prefix tests/cdp && npm ci --prefix bench/color-animation
// node bench/js/workloads.mjs /path/to/main /path/to/candidate /path/to/full-chrome [rounds]
// Optional MODES=direct,keys,prepared,sorted,indexed. Local production React. One JSON record per trial; times are ms.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import http from 'node:http';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

const {chromium}=createRequire(new URL('../../tests/cdp/package.json',import.meta.url))('playwright-core');
const here=new URL('../color-animation/',import.meta.url);
const {build}=createRequire(new URL('package.json',here))('esbuild');
const [main,candidate,chrome,rounds='6']=process.argv.slice(2);
assert(chrome && Number.isSafeInteger(+rounds) && +rounds>0);
const seed=0x9a173e05;
function rng(x) {
  return lim=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return Math.floor(x/4294967296*lim)};
}
const names=['East','West','South','North','Market','Pier','Falls','Plaza','Park','Airport','Bay','Hill'];
const queries=['east','park','north','pier','market','west','bay','plaza'];
const records=n=>{
 const rnd=rng(seed);
 return Array.from({length:n},(_,id)=>({
  id,from:names[rnd(names.length)],to:names[rnd(names.length)],base:rnd(9000)+1000,discount:rnd(26)
 }));
};
const limit=32;
function reference(n,q){
 const all=records(n).filter(t=>t.from.toLowerCase()===q||t.to.toLowerCase()===q);
 const cost=t=>Math.floor((t.base*(100-t.discount)+50)/100);
 all.sort((a,b)=>cost(a)-cost(b)||a.id-b.id);
 return [String(all.length)+' trips / '+all.reduce((a,t)=>a+cost(t),0),
   all.slice(0,limit).map(t=>t.id+' '+t.from+' to '+t.to+' / '+cost(t))];
}
// Keep the full bundle constant across the direct and prepared-key controls.
const source=`
 import React from 'react';
 import {createRoot} from 'react-dom/client';
 import {flushSync} from 'react-dom';
 const {rows,indexed}=window;
 function price(r){return Math.round(r.base*(100-r.discount)/100)}
 function project(r){return {id:r.id,title:r.from+' to '+r.to,net:price(r)}}
 function compare(a,b){return a.net-b.net || a.id-b.id}
 const start=performance.now();

 const variant=window.variant;
 const keys=variant==='keys'?rows.map(r=>(r.from+' to '+r.to).toLowerCase()):null;
 const list=['prepared','sorted','indexed'].includes(variant)?rows.map(r=>{
    const v=project(r);
    return {trip:v,key:v.title.toLowerCase()}
 }):null;
 if(variant==='sorted'||indexed)list.sort((a,b)=>compare(a.trip,b.trip));
 window.indexMs=performance.now()-start;
 function search(q){
  if(indexed){
    const hits=[];
    let sum=0,count=0;
    for(const entry of list){
      if(entry.key.includes(q)){
        const t=entry.trip;count++;sum+=t.net;if(hits.length<32)hits.push(t);
      }
    }
    return {count,sum,hits};
  }
  let matches;
  if(list)matches=list.filter(e=>e.key.includes(q)).map(e=>e.trip);
  else if(keys)matches=rows.filter((r,i)=>keys[i].includes(q)).map(project);
  else matches=rows.filter(r=>(r.from+' to '+r.to).toLowerCase().includes(q)).map(project);
  if(variant!=='sorted')matches.sort(compare);
  return {count:matches.length,sum:matches.reduce((v,t)=>v+t.net,0),hits:matches.slice(0,32)};
 }
 let began=0;
 function Catalog(){
    const [q,setQuery]=React.useState('hill');
    const t=performance.now();
    const {count,sum,hits}=search(q);
    const searchMs=performance.now()-t;
    React.useLayoutEffect(()=>{
      window.checkpoint=[q,searchMs,performance.now()-began];
    });
    return <main><label>Route<input type="text" value={q} onChange={e=>{
      began=performance.now();setQuery(e.target.value)
    }}/></label>
    <output>{count+' trips / '+sum}</output>
    <ol>{hits.map(item=><li key={item.id}>{item.id+' '+item.title+' / '+item.net}</li>)}</ol>
    </main>;
 }
 began=performance.now();
 const root=createRoot(document.querySelector('div'));
 flushSync(()=>root.render(<Catalog/>));
`;
const {outputFiles}=await build({stdin:{contents:source,loader:'jsx',resolveDir:fileURLToPath(here)},
  bundle:true,write:false,minify:true,define:{'process.env.NODE_ENV':'"production"'}});
const n=20000;
const modes=(process.env.MODES||'direct,keys').split(',');
assert(modes.every(m=>['direct','keys','prepared','sorted','indexed'].includes(m)));
const files=new Map([['/app.js',outputFiles[0].text]]);
for(const mode of modes){
  files.set('/'+mode,`<!doctype html><meta charset=utf-8><title>Catalog</title>
   <style>body{font:16px sans-serif}li{padding:4px}</style>
   <div></div><script>window.rows=${JSON.stringify(records(n))};window.indexed=${mode==='indexed'};window.variant="${mode}"</script><script src="/app.js"></script>`);
}
const answers=new Map(['hill',...queries].map(q=>[q,reference(n,q)]));
const site=http.createServer((req,res)=>{
  if(!files.has(req.url))return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':req.url.endsWith('.js')?'text/javascript':'text/html','Cache-Control':'no-store'});
  res.end(files.get(req.url));
});
site.listen(0,'127.0.0.1');
await once(site,'listening');

async function trial(browser,mode) {
  const page=await browser.newPage();
  const cdp=await page.context().newCDPSession(page);
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  async function check(query) {
    const {result}=await cdp.send('Runtime.evaluate',{returnByValue:true,expression:
      '[window.checkpoint,document.querySelector("output").textContent,Array.from(document.querySelectorAll("li"),x=>x.textContent),window.indexMs]'});
    const [stamp,summary,texts]=result.value;
    assert.equal(stamp[0],query);
    assert.deepEqual([summary,texts],answers.get(query));
    assert.deepEqual(errors,[]);
    return stamp[1];
  }
  const start=performance.now();
  const response=await page.goto('http://127.0.0.1:'+site.address().port+'/'+mode);
  const goto=performance.now()-start;
  assert.equal(response.status(),200);
  await check('hill');
  const field=page.getByLabel('Route');
  let fill=0,search=0;
  for(const query of queries) {
    const t=performance.now();
    await field.fill(query);
    fill+=performance.now()-t;
    search+=await check(query);
  }
  const total=performance.now()-start;
  await page.close();
  return {mode,goto,search,fill,total};
}

const namesById={m:'main',b:'candidate',c:'chrome'};
const paths={m:main,b:candidate,c:chrome};
const orders=['mbc','bcm','cmb','cbm','bmc','mcb'];
try {
  for(let round=0;round<+rounds;round++) {
    for(const id of orders[round%orders.length]) {
      const browser=await chromium.launch({executablePath:resolve(paths[id]),headless:true,chromiumSandbox:true,
        args:['--enable-automation','--no-proxy-server','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
      try {
        for(const mode of round%2?modes.slice().reverse():modes) {
          console.log(JSON.stringify({round,engine:namesById[id],...await trial(browser,mode)}));
        }
      } finally {await browser.close()}
    }
  }
} finally {site.close()}
