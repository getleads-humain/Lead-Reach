// One cold navigation per browser per address. Never retries. Pass an
// explicit public HTTPS list with --live, or test on the local fixture.
// No cookies, headers, response text or subresource URLs in the report.
import {Browser,withTimeout} from '../lab/cdp.mjs';
import {execFile} from 'node:child_process';
import fs from 'node:fs';
import {promisify} from 'node:util';
import {setTimeout as sleep} from 'node:timers/promises';
import http from 'node:http';
const exec=promisify(execFile),[bin,out,mode,file]=process.argv.slice(2);
if(!bin||!out||!process.env.CHROME||!['--live','--local'].includes(mode))
  throw Error('CHROME=/path/to/chrome-headless-shell node cold-load.mjs BIN OUT --live LIST | --local');
const fixture=http.createServer((req,res)=>{
  res.setHeader('content-type','text/html');
  if(req.url==='/info')return setTimeout(()=>res.end('delivered'),75);
  res.end('<body><article>'+('Sample public article. '.repeat(15))+'</article><script>onload=()=>setTimeout(()=>fetch("/info").then(r=>r.text()).then(t=>document.body.append(t)),50)</script>');
});
const ms=Math.round,elapsed=t=>ms(performance.now()-t);
const read=`(()=>({text:document.body?.innerText||"",preconnect:document.querySelectorAll("link[rel~=preconnect]").length,
  preloads:document.querySelectorAll("link[rel~=preload],link[rel~=modulepreload]").length,
  images:document.images.length,imagesReady:Array.from(document.images).filter(x=>x.complete&&x.naturalWidth).length,
  fontReady:document.fonts.status==="loaded",h1:document.querySelectorAll("h1").length}))()`;
function words(s){return s.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]}
function match(a,b){
  const n=new Map();let common=0;
  for(const w of a)n.set(w,(n.get(w)||0)+1);
  for(const w of b)if(n.get(w)){common++;n.set(w,n.get(w)-1)}
  return Math.round(20000*common/Math.max(1,a.length+b.length))/10000;
}
function tally(rows,key){
  const count={};
  for(const r of rows)count[r[key]]=(count[r[key]]||0)+1;
  return count;
}
function compact(rows){
  const remote=rows.filter(r=>r.head!=null),fresh=remote.filter(r=>!r.reused);
  const max=f=>Math.max(0,...fresh.map(r=>r[f]||0));
  const top=remote.find(r=>r.kind==='document');
  const last=rows.filter(r=>r.done>0).sort((a,b)=>b.done-a.done).slice(0,5);
  return {rows,count:rows.length,types:tally(rows,'kind'),priorities:tally(remote,'rank'),h2:remote.filter(r=>r.h2).length,
    cross:remote.filter(r=>r.cross).length,reuse:remote.length-fresh.length,resumed:fresh.filter(r=>r.resumed).length,
    overlap:Math.max(0,...remote.map(r=>r.parallel||0)),dnsMax:max('dns'),tcpMax:max('tcp'),tlsMax:max('tls'),top,
    first:remote.slice().sort((a,b)=>a.queue-b.queue).slice(0,8).map(r=>[r.kind,r.queue,r.send]),
    last,slow:remote.slice().sort((a,b)=>(b.head-b.queue)-(a.head-a.queue)).slice(0,3)};
}
function wire(t){
  const map=new Map();
  function get(id){if(!map.has(id))map.set(id,{});return map.get(id)}
  for(const [k,v] of Object.entries(t)){
    const parts=k.split('.');
    if(parts[0]==='wire'){
      const [,id,group,socket,rank,parallel,reused,resumed,cross,h2,hops,phase]=parts;
      const r=get(id);
      Object.assign(r,{group:+group,socket:+socket,rank:+rank,parallel:+parallel,reused:reused==='true',
        resumed:resumed==='true',cross:cross==='true',h2:h2==='true',hops:+hops});
      r[phase]=ms(v/1000);
    }
    if(parts[0]==='turn'){
      const [,seq,kind,id]=parts;
      const m=/^(document|source|image|sheet|fetch|xhr|preload|bound|font)-(head|done|failed|data)$/.exec(kind);
      if(!m)continue;
      const r=get(id);r.kind=m[1];
      if(m[2]==='done'||m[2]==='failed'){r.done=ms(v/1000);r.failed=m[2]==='failed'}
    }
  }
  const rows=[...map.values()].filter(r=>r.kind&&r.head!=null);
  for(const r of rows){
    r.dns=r.reused?0:r.dns-r.open;
    r.tls=r.reused?0:r.ready-r.tcp;
    r.tcp=r.reused?0:r.tcp-r.open-r.dns;
  }
  return compact(rows);
}
async function blood(url){
  const start=performance.now();
  try{
    const {stdout}=await exec(bin,['render',url,'--json','--outputs','data','--script',read,
      '--width','1280','--height','720','--timings','--timeout','20000'],{timeout:27000,maxBuffer:64<<20,
      env:{...process.env,BLOOD_LOAD_TRACE:'1',BLOOD_REPLAY_IO:'0',BLOOD_REPLAY_TASKS:'0'}});
    const wall=elapsed(start),r=JSON.parse(stdout),t=r.timings;
    const stamps=Object.entries(t).filter(([k])=>k.startsWith('turn.')&&k.includes('.load.4294967295'));
    const times=Object.fromEntries(Object.entries(t).filter(([k])=>!k.startsWith('turn.')&&!k.startsWith('wire.')).map(([k,v])=>[k,ms(v/1000)]));
    return {wall,status:r.status,load:stamps.length?ms(stamps.at(-1)[1]/1000):null,net:wire(t),times,soft:r.notes.includes('page did not settle'),...r.data.data};
  }catch(e){
    const reason=['certificate','dns','name resolution','timed out','connect','memory','protocol','tls','unsupported','script'].find(k=>(e.stderr||'').toLowerCase().includes(k));
    return {wall:elapsed(start),error:e.killed?'timeout':String(reason||e.code||'evaluation')}
  }
}
async function chrome(url){
  const start=performance.now();
  let browser;
  try{
    browser=await Browser.launch({offline:false});
    const p=await browser.page({width:1280,height:720}),rows=[],active=new Map();
    const seen=new Set();let status=0,main,load;
    const event=new Promise(r=>p.on('Page.loadEventFired',()=>{if(!load){load=elapsed(start);r()}}));
    p.on('Network.requestWillBeSent',e=>{
      if(!/^https?:/.test(e.request.url))return;
      const row={kind:e.type.toLowerCase(),rank:e.request.initialPriority,queue:elapsed(start)};
      active.set(e.requestId,row);rows.push(row);
      if(e.type==='Document'&&!main)main=e.frameId;
    });
    p.on('Network.responseReceived',e=>{
      const r=active.get(e.requestId);if(!r)return;
      if(e.type==='Document'&&e.frameId===main)status=e.response.status;
      const a=e.response,t=a.timing;
      const slice=(end,from)=>end>=0&&from>=0?ms(end-from):0;
      const id=a.connectionId;
      Object.assign(r,{head:elapsed(start),socket:id,reused:a.connectionReused,h2:a.protocol==='h2',cross:new URL(a.url).origin!==new URL(url).origin,
        parallel:[...active.values()].filter(x=>x.socket===id&&x!==r).length});
      if(t){
        Object.assign(r,{dns:slice(t.dnsEnd,t.dnsStart),tcp:slice(t.sslStart>=0?t.sslStart:t.connectEnd,t.connectStart),
          tls:slice(t.sslEnd,t.sslStart),send:r.head-ms(t.receiveHeadersEnd-t.sendStart)});
      }
      seen.add(id);
    });
    for(const name of ['Network.loadingFinished','Network.loadingFailed'])p.on(name,e=>{
      const r=active.get(e.requestId);if(!r)return;
      r.done=elapsed(start);r.failed=!!e.errorText;active.delete(e.requestId);
    });
    p.on('Page.javascriptDialogOpening',()=>p.send('Page.handleJavaScriptDialog',{accept:false}).catch(()=>{}));
    await Promise.all([p.send('Page.enable'),p.send('Network.enable'),p.send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false})]);
    const setup=elapsed(start);
    const nav=await withTimeout(p.send('Page.navigate',{url}),20000,'navigation');
    if(nav.errorText)return {wall:elapsed(start),error:nav.errorText,net:compact(rows)};
    await withTimeout(event,Math.max(1,20000-elapsed(start)),'load');
    const samples=[];
    do {
      const snap=await withTimeout(p.eval(read),2000,'snapshot');
      samples.push({at:elapsed(start),snap});
      if(elapsed(start)-load>=1500)break;
      await sleep(75);
    }while(true);
    // Validation time isn't charged to Chrome. Use the first post-load
    // sample after which neither normalized body text nor font readiness
    // differs from the last sample.
    const final=samples.at(-1).snap;
    const normalize=s=>s.text.replace(/\s+/gu,' ').trim();
    let i=samples.length-1;
    while(i&&normalize(samples[i-1].snap)===normalize(final)&&samples[i-1].snap.fontReady===final.fontReady)i--;
    return {wall:samples[i].at,load,setup,status,net:compact(rows.filter(r=>r.queue<=samples[i].at)),samples:samples.length,connections:seen.size,...final};
  }catch(e){return {wall:elapsed(start),error:e.message.startsWith('timeout')?'timeout':'failed'}}
  finally{await browser?.close()}
}
async function visit(url,i){
  const pair={url,first:i%2?'blood':'chrome'};
  for(const who of i%2?['blood','chrome']:['chrome','blood'])pair[who]=await (who==='chrome'?chrome:blood)(url);
  const [a,b]=[pair.blood,pair.chrome].map(r=>{
    const tokens=words(r.text||'');delete r.text;r.words=tokens.length;return tokens;
  });
  pair.f1=match(a,b);pair.matched=pair.f1>=.95&&Math.min(a.length,b.length)>=20&&pair.blood.status===200&&pair.chrome.status===200;
  pair.delta=pair.blood.wall-pair.chrome.wall;
  return pair;
}

try{
  if(mode==='--local')await new Promise(r=>fixture.listen(0,'127.0.0.1',r));
  const urls=mode==='--live'?fs.readFileSync(file,'utf8').trim().split(/\s+/):['http://127.0.0.1:'+fixture.address().port+'/'];
  if(mode==='--live'&&urls.some(u=>new URL(u).protocol!=='https:'||new URL(u).username||new URL(u).password))throw Error('expected public HTTPS addresses');
  fs.mkdirSync(out,{recursive:true});
  for(const [i,url] of [...new Set(urls)].entries()){
    const key=out+'/'+new URL(url).hostname;
    if(fs.existsSync(key+'.started'))continue;
    fs.writeFileSync(key+'.started','',{flag:'wx'});
    const result=await visit(url,i);
    fs.writeFileSync(key+'.json',JSON.stringify(result,null,2));
    console.log(url,result.blood.wall,result.chrome.wall,result.f1,result.matched?'matched':'excluded');
  }
}finally{fixture.closeAllConnections();fixture.close()}
