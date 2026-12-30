// Check standalone reductions in fresh contexts through the same HTTP+CLI path
// as compare. Show ink extents to localize differences even on a tiny case.
import {serve} from './server.mjs';
import {capture,Pool} from './chrome.mjs';
import {withTimeout} from './cdp.mjs';
import {invoke,checkBinary,probe} from './engine.mjs';
import {decode} from './png.mjs';
import {visual} from './score.mjs';
import {args,LAB,readJson,pool,commit,writeFile} from './util.mjs';

const a=args();
checkBinary(a);
const cases=readJson(a.file||LAB+'/minima.json');
const names=Object.keys(cases).filter(id=>!a.only || id.includes(a.only));
const p={width:1280,height:720,shot:'viewport',quiet:50};
function ink(png) {
  const {w,h,data}=decode(png);
  let l=w,r=0,t=h,b=0,n=0;
  for(let i=0;i<data.length;i+=4) {
    if(data[i]>=244 && data[i+1]>=244 && data[i+2]>=244) continue;
    const x=(i/4)%w, y=Math.floor(i/(w*4));
    l=Math.min(l,x); r=Math.max(r,x); t=Math.min(t,y); b=Math.max(b,y); n++;
  }
  return n ? {pixels:n,box:[l,t,r,b]} : {pixels:0};
}

const server=await serve({mounts:[(_q,res,url)=>{
  const id=url.pathname.slice(1);
  if(!Object.hasOwn(cases,id)) return false;
  res.writeHead(200,{'content-type':'text/html; charset=utf-8'});
  res.end((id.startsWith('quirks')?'':'<!doctype html>')+cases[id]);
  return true;
}]});
const browsers=new Pool(), results=[];
try {
  await pool(names,+(a.jobs||2),async(id,i,slot)=>{
    const url=server.origin+'/'+id;
    const row=results[i]={id};
    try {
      const c=await browsers.use(slot,b=>withTimeout(capture(b,url,p),30000,id));
      const got=await invoke(a,p,url);
      Object.assign(row,visual(c.png,got.png),{chrome:ink(c.png),blood:ink(got.png)});
      if(got.errors.length) row.errors=got.errors;
      const seen=(await invoke(a,p,url,probe)).value, mine=new Map((seen.rects||[]).map(r=>[r[0],r.slice(1)]));
      if(seen.text!==c.text) row.text=[c.text,seen.text];
      const off=c.meta.rects.filter(([k,...r])=>!mine.has(k) || r.some((x,i)=>Math.abs(x-mine.get(k)[i])>1));
      if(off.length) row.rects=off.slice(0,4).map(([k,...r])=>[k,r,mine.get(k)]);
      if(a.out) {
        writeFile(a.out+'/'+i+'-ref.png',c.png);
        writeFile(a.out+'/'+i+'.png',got.png);
      }
    } catch(e) {row.error=String(e);}
  });
} finally {await browsers.close();await server.close();}
console.log(JSON.stringify({commit:commit(),results}));
