// Offline Chrome instrumentation, separate from scoring. Keep the viewport
// and wait policy of compare. Cache geometry and a control screenshot.
import fs from 'node:fs';
import {args,pool,readJson,writeJson,mkdir} from '../lab/util.mjs';
import {root,launch,visit} from './chrome.mjs';
import {visual} from '../lab/score.mjs';

function measure() {
  const regions=[];
  function add(kind,r,detail){
    if(r.left>=innerWidth||r.right<=0||r.top>=innerHeight||r.bottom<=0||r.width<1||r.height<1) return;
    regions.push([kind,Math.floor(r.left),Math.floor(r.top),Math.ceil(r.right),Math.ceil(r.bottom),detail]);
  }
  const it=document.createTreeWalker(document.body,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT);
  const range=new Range();
  for(let n,count=0;(n=it.nextNode())&&++count<=50000;){
    if(n.nodeType===3){
      if(!n.data.trim()||n.parentElement.closest('script,style,noscript,svg')) continue;
      range.selectNodeContents(n);
      for(const r of range.getClientRects())add('text',r,n.parentElement.localName);
    }else if(/^(img|svg|video|canvas|iframe|input|button)$/.test(n.localName)){
      add(n.localName,n.getBoundingClientRect());
    }else if(n.namespaceURI==='http://www.w3.org/1999/xhtml'){
      const r=n.getBoundingClientRect();
      if(r.width>1&&r.height>1&&r.bottom>0&&r.top<innerHeight&&getComputedStyle(n).backgroundImage.includes('url('))add('background',r);
    }
  }
  return {regions,height:document.documentElement.scrollHeight};
}

const a=args();
const rows=readJson(root+'/'+a._[0]+'/results.json').filter(r=>r.visual!=null);
const browsers=[];
try {
  await pool(rows,+(a.jobs||3),async(r,i,slot)=>{
    const dir=mkdir(root+'/regions/'+r.key);
    if(fs.existsSync(dir+'/geometry.json'))return;
    const ref=root+'/refs/'+r.id+'-'+r.key;
    const archive=readJson(ref+'/manifest.json');
    const table=new Map(archive.resources.map(x=>[x.url,x]));
    const b=browsers[slot]??=await launch();
    try {
      await visit(b,archive.url,key=>{
        const entry=table.get(key);
        if(entry)return {...entry,data:fs.readFileSync(root+'/bytes/'+entry.body)};
      },10000,async(p,info)=>{
        const geom=await p.eval('('+measure.toString()+')()');
        const png=Buffer.from((await p.send('Page.captureScreenshot',{format:'png'})).data,'base64');
        fs.writeFileSync(dir+'/control.png',png);
        const control=visual(fs.readFileSync(ref+'/ref.png'),png).visual;
        writeJson(dir+'/geometry.json',{...geom,control,settled:info.settled});
        console.log(r.id,geom.regions.length,control.toFixed(5));
      });
    } catch {await b.close();browsers[slot]=null;console.error('geometry failed',r.id);}
  });
} finally {await Promise.all(browsers.map(b=>b?.close()));}
