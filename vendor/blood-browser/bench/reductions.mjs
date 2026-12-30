// Run from the revision under test. Import *that checkout's* lab, including
// the matching text-antialiasing policy. No synthetic scores for the timing run.
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
const lab=pathToFileURL(process.cwd()+'/tests/lab/').href;
const {serve}=await import(lab+'server.mjs');
const {capture,Pool}=await import(lab+'chrome.mjs');
const {probe,invoke}=await import(lab+'engine.mjs');
const {visual}=await import(lab+'score.mjs');
const {decode}=await import(lab+'png.mjs');
const {commit,sha,run}=await import(lab+'util.mjs');
const cases=JSON.parse(fs.readFileSync(new URL('./reductions.json',import.meta.url)));
const bin=process.argv[2]||'out/blood-browser';
const server=await serve({mounts:[(_q,res,url)=>{
  const id=url.pathname.slice(1);
  if(id==='late-feed') {
    res.writeHead(200,{'content-type':'application/json'});
    setTimeout(()=>res.end(JSON.stringify(['One','Two'])),100);
    return true;
  }
  if(!Object.hasOwn(cases,id)) return false;
  res.writeHead(200,{'content-type':'text/html;charset=utf-8'});
  res.end((id.startsWith('quirks')?'':'<!doctype html>')+cases[id]);
  return true;
}]});
const pool=new Pool(),results=[];
function border(png){
  const {w,h,data}=decode(png),lines=[];
  for(let y=0;y<h;y++){
    let count=0;
    for(let i=y*w*4;i<(y+1)*w*4;i+=4) if(data[i]===136 || data[i]===204 || data[i]===229) count++;
    if(count>200) lines.push(y);
  }
  return lines;
}
try {
  for(const id of Object.keys(cases)) {
    const p={width:id==='article-image'?1440:390,height:220,shot:'viewport',id,quiet:180};
    const url=server.origin+'/'+id;
    const c=await pool.use(0,b=>capture(b,url,p));
    const a=await invoke({bin},p,url);
    const seen=(await invoke({bin},p,url,probe)).value;
    const row={id,visual:visual(c.png,a.png).visual,changed:visual(c.png,a.png).changed};
    const rects=new Map(seen.rects.map(r=>[r[0],r.slice(1)]));
    row.geometry=c.meta.rects.flatMap(([k,...v])=>{
      const r=rects.get(k);
      return r && v.every((x,j)=>Math.abs(x-r[j])<=1)?[]:[[k,v,r]];
    });
    if(id.startsWith('collapsed') || id==='rtl-table') row.borderY={chrome:border(c.png),blood:border(a.png)};
    if(id.startsWith('no-words') || id==='async-feed') {
      const md=await run(bin,['markdown',url]);
      if(md.code!==0) throw Error('markdown failed');
      row.settledTextChars=c.text.trim().length;
      row.markdownBytes=md.stdout.length;
    }
    if(id==='async-feed'){
      const waited=(await invoke({bin},{...p,wait:"document.querySelectorAll('article').length===2"},url,probe)).value;
      row.visibleChars={settled:c.text.length,load:seen.text.length,predicate:waited.text.length};
    }
    results.push(row);
  }
} finally {await pool.close();await server.close();}
console.log(JSON.stringify({commit:commit(),binary:sha(fs.readFileSync(bin)),results},null,1));
