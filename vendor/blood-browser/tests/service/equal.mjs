// Service-side before/after gate. Keep page outputs and even their digests
// inside this process. A failed operation is not counted as identical.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import fs from 'node:fs';
import {freePort,pool,sha,sleep} from '../lab/util.mjs';
import {serve} from '../lab/server.mjs';
import {decode} from '../lab/png.mjs';
import {generate} from '../corpus/generate.mjs';
const [mode,...bins]=process.argv.slice(2);
const staticMode=mode==='--static';
const report=x=>fs.writeSync(3,JSON.stringify(x)+'\n');
const limit=Number(process.env.WARM_SAMPLE)||Infinity;
const jobs=Number(process.env.WARM_JOBS)||4;
const pinned=process.env.WARM_PIN==='1';
const resident=pinned?1:+(process.env.WARM_RESIDENT||jobs);
const props='display position float visibility opacity color backgroundColor fontFamily fontWeight fontSize lineHeight whiteSpace direction textAlign width height marginTop marginLeft paddingTop paddingLeft transform overflow'.split(' ');
const script=`(()=>{for(const t of document.getAnimations()){t.pause();t.currentTime=0}
 const props=${JSON.stringify(props)},g=[],s=[];
 for(const node of document.querySelectorAll('*')){
   const r=node.getBoundingClientRect(),c=getComputedStyle(node),v=[];
   g.push([r.x,r.y,r.width,r.height]);for(const prop of props)v.push(c[prop]);s.push(v)
 }return [g,s,document.body?document.body.innerText:'']})()`;
const fields=[...(staticMode?['rawPNG','renderPNG','renderBytes']:[]),'markdown','text','links','pixels','html','title','geometry','styles','visible','renderMarkdown','renderText','rawPixels'];
function pixels(png) {
  const {w,h,data}=decode(png);
  return w+'x'+h+':'+sha(data);
}
async function start(bin,opt) {
  const port=await freePort();
  const env={...process.env};delete env.BLOOD_BROWSER_TOKEN;
  const child=spawn(bin,['serve','--workers',String(resident),'--port',String(port),'--timeout','35000',...(opt?['--warm-workers']:process.env.WARM_COLD==='1'?['--cold-workers']:[]),...(opt&&process.env.WARM_BURST?['--in-flight',process.env.WARM_BURST]:[])],{stdio:'ignore',env});
  const exit=once(child,'exit');
  const url='http://127.0.0.1:'+port;
  const stop=async()=>{if(child.exitCode==null)child.kill('SIGTERM');await exit};
  for(let i=0;i<200;i++){
    try {const r=await fetch(url+'/ready');await r.text();if(r.ok)return {stop,url}} catch {}
    if(child.exitCode!=null)break;
    await sleep(20);
  }
  await stop();throw Error('service startup');
}
async function main(){
  if(!['--generated','--static'].includes(mode)||bins.length<2)throw Error('usage: --generated|--static BASE NEW ...');
  const lab=await serve();
  const pages=generate().pages.slice(0,limit).map(p=>({...p,url:lab.url(p)}));
  if(!pages.length)throw Error('empty corpus');
  const results=bins.slice(1).map(()=>({attempts:0,identical:0,failed:0,changed:Object.fromEntries(fields.map(k=>[k,0])),
}));
  const services=[],lanes=[];
  async function capture(p,url) {
    const out={};
    const args={url:p.url,width:p.width||1280,height:p.height||720,clock_ms:p.clock||Date.UTC(2026,11,24),
      seed:'blood-browser replay',dark:!!p.dark,wait_until:'load',timeout_ms:30000,
      insecure:!!p.insecure,...(p.wait?{wait_function:p.wait}:{}),delay_ms:p.category==='script'?500:0};
    if(staticMode){
      args.javascript=false;delete args.wait_function;args.delay_ms=0;
    }
    async function get(op,extra={}) {
      const r=await fetch(url+'/v1/'+op,{method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({...args,...extra}),signal:AbortSignal.timeout(38000)});
      const b=Buffer.from(await r.arrayBuffer());
      if(!r.ok||r.headers.has('x-blood-note'))throw Error('render');
      return b;
    }
    for(const k of ['markdown','text','links'])try{out[k]=sha(await get(k))}catch{}
    try{
      const png=await get('screenshot');
      out.rawPixels=pixels(png);
      if(staticMode)out.rawPNG=sha(png);
    }catch{}
    try{
      const render={outputs:['screenshot','markdown','text','html','data'],script};
      const answer=JSON.parse(await get('render',{...render,json:true}));
      if(staticMode)out.renderBytes=sha(await get('render',render));
      if(answer.notes.some(n=>/timed out|time limit|still loading|did not settle/i.test(n)))throw Error('partial');
      const {html,markdown,text,data,screenshot}=answer.data;
      if(!Array.isArray(data?.[0])||!Array.isArray(data[1]))throw Error('probe');
      const png=Buffer.from(screenshot.base64,'base64');
      if(staticMode)out.renderPNG=sha(png);
      Object.assign(out,{pixels:pixels(png),html:sha(html),title:sha(answer.title),geometry:sha(JSON.stringify(data[0])),
        styles:sha(JSON.stringify(data[1])),visible:sha(data[2]),renderMarkdown:sha(markdown),renderText:sha(text)});
    }catch{}
    return out;
  }
  try{
    for(let i=0;i<(pinned?jobs:1);i++)for(const [j,bin] of bins.entries())services.push(await start(bin,process.env.WARM_OPT && j>=Number(process.env.WARM_OPT)));
    const common=pages.slice();
    for(let i=0;i<jobs;i++)lanes.push({offset:pinned?i*bins.length:0,
      pending:pinned?pages.filter((_,k)=>k%jobs===i):common});
    await pool(lanes,jobs,async ({offset,pending})=>{
      while(pending.length){
        const p=pending.shift();
        let a=await capture(p,services[offset].url);
        for(let i=1;i<bins.length;i++){
          const b=await capture(p,services[offset+i].url),r=results[i-1];
          r.attempts++;
          let changed=false,failed=false;
          for(const k of fields){
            if(!a[k]||!b[k])failed=true;
            else if(a[k]!==b[k]){changed=true;r.changed[k]++}
          }
          if(failed||changed)report({generated:p.id,step:i,failed,diff:fields.filter(k=>a[k]!==b[k])});
          if(failed)r.failed++;
          if(!failed&&!changed)r.identical++;
          a=b;
        }
      }
    });
    report({mode,jobs,results});
    if(results.some(r=>r.identical!==pages.length))process.exitCode=1;
  }finally{for(const s of services)await s.stop();await lab.close()}
}
main().catch(()=>{report({error:'service comparison failed'});process.exitCode=2});
