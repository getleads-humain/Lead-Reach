// From start to picture with one small page: Blood Browser, headless Chromium (chrome-headless-shell)
// and Chrome with a real window. Blood and the shell run exactly as in bench/main.mjs's "cold small"
// cell. Chrome with a window has no --screenshot, so it does what a Puppeteer user's script does:
// start with a 1280x900 window (the page area must be bigger than the picture, or Chrome repeats the page in it),
// connect, set an 800x600 viewport, open the page, wait for load, take the picture.
// Every browser is timed from its start to a complete PNG; teardown isn't timed.
import fs from 'node:fs';
import os from 'node:os';
import http from 'node:http';
import {execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {bins,cold,flags,pngOK} from '../browsers.mjs';
import {Meter,drain,launch,ticks,utilization,idle} from '../meter.mjs';
import {sha,sleep} from '../../tests/lab/util.mjs';
import {visual} from '../../tests/lab/score.mjs';
import {decode} from '../../tests/lab/png.mjs';
import {spread} from '../report.mjs';

const names=['blood','shell','chrome'];
const chrome='/opt/google/chrome/chrome';
const headed=flags.filter(f=>!f.startsWith('--headless'));
const smoke=process.argv[2]==='--smoke', reps=smoke?2:20;
const out=process.env.BB_RESULT_DIR;
if(!process.env.DISPLAY) throw Error('Chrome needs a display: run bench/launch.sh');
const exec=(...a)=>execFileSync(a.shift(),a,{encoding:'utf8',timeout:12000}).trim();

// The page and size of bench/main.mjs's "cold small".
const small='<!doctype html><meta charset=utf-8><title>Local news</title><h1>Local news</h1><p>The library opens at nine on Monday.</p>';
const server=http.createServer((req,res)=>{
  if(req.url!=='/small') {res.writeHead(404);res.end();return;}
  res.writeHead(200,{'content-type':'text/html','cache-control':'no-store'});res.end(small);
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const page={id:'small',width:800,height:600,url:`http://127.0.0.1:${server.address().port}/small`};

const meta={date:new Date().toISOString(),commit:exec('git','rev-parse','HEAD'),dirty:!!exec('git','status','--porcelain'),
  cpu:os.cpus()[0].model,cores:os.availableParallelism(),kernel:os.release(),ram:os.totalmem(),smoke,reps,wait:'load',
  page:{...page,url:'/small',hash:sha(small)},display:exec('sh','-c','Xvfb -version 2>&1 | grep -m1 -i "x.org\\|xvfb" || true'),
  versions:{blood:exec(bins.blood,'--version'),shell:exec(bins.shell,'--version'),chrome:exec(chrome,'--version'),node:process.version},
  binaries:{blood:sha(fs.readFileSync(bins.blood)),shell:sha(fs.readFileSync(bins.shell)),chrome:sha(fs.readFileSync(chrome))},
  how:{blood:'blood-browser screenshot',shell:'chrome-headless-shell --screenshot',chrome:'Chrome with a window, CDP: viewport 800x600, Page.navigate, load event, Page.captureScreenshot'},
  start:await idle(os.availableParallelism())};
for(const n of ['shell','chrome']) if(!meta.versions[n].includes('151.0.7922.108')) throw Error(meta.versions[n]);
const log=v=>fs.appendFileSync(out+'/raw.jsonl',JSON.stringify(v)+'\n');
log(meta);

// One CDP connection over the browser's websocket, with sessions for the page.
function cdp(ws) {
  let id=0; const wait=new Map(), events=[];
  ws.addEventListener('message',e=>{
    const m=JSON.parse(e.data);
    if(m.id&&wait.has(m.id)) {const [ok,ko]=wait.get(m.id);wait.delete(m.id);m.error?ko(Error(JSON.stringify(m.error))):ok(m.result);}
    else for(const f of events) f(m);
  });
  return {
    send:(method,params={},sessionId)=>new Promise((ok,ko)=>{const i=++id;wait.set(i,[ok,ko]);ws.send(JSON.stringify({id:i,method,params,sessionId}));}),
    on:f=>events.push(f),
  };
}
async function withTimeout(p,ms,what){let t;try{return await Promise.race([p,new Promise((_,ko)=>{t=setTimeout(()=>ko(Error(what+' timed out')),ms);})]);}finally{clearTimeout(t);}}

const profiles=fs.mkdtempSync(os.tmpdir()+'/bb-launch-');
async function headedPicture(meter,p) {
  const dir=fs.mkdtempSync(profiles+'/chrome-');
  let proc,ws,err='',agent;
  try {
    const result=await meter.measure('chrome',1,()=>withTimeout((async()=>{
      proc=launch('chrome',[chrome,...headed,'--incognito','--user-data-dir='+dir+'/profile','--window-size=1280,900','--remote-debugging-port=0','about:blank']);
      let url;
      const listening=new Promise((ok,ko)=>{
        proc.stderr.on('data',d=>{err=(err+d).slice(-2000);const m=/DevTools listening on (ws:\S+)/.exec(err);if(m&&!url){url=m[1];ok(url);}});
        proc.on('exit',c=>ko(Error('chrome exit '+c+' '+err)));
      });
      ws=new WebSocket(await listening);
      await once(ws,'open');
      const c=cdp(ws);
      agent=(await c.send('Browser.getVersion')).userAgent;
      const target=(await c.send('Target.getTargets')).targetInfos.find(t=>t.type==='page');
      const {sessionId}=await c.send('Target.attachToTarget',{targetId:target.targetId,flatten:true});
      await c.send('Page.enable',{},sessionId);
      await c.send('Emulation.setDeviceMetricsOverride',{width:p.width,height:p.height,deviceScaleFactor:1,mobile:false},sessionId);
      const loaded=new Promise(ok=>c.on(m=>{if(m.sessionId===sessionId&&m.method==='Page.loadEventFired') ok();}));
      await c.send('Page.navigate',{url:p.url},sessionId);
      await loaded;
      const buf=Buffer.from((await c.send('Page.captureScreenshot',{format:'png'},sessionId)).data,'base64');
      fs.writeFileSync(dir+'/shot.png',buf);
      if(!pngOK(buf,p)) throw Error('chrome malformed PNG');
      return buf;
    })(),20000,'chrome headed'));
    // A headless Chrome says so in its user agent; this one must have its window.
    if(/Headless/.test(agent)||!/ Chrome\//.test(agent)) throw Error('chrome is not headed: '+agent);
    return {...result,agent};
  } finally {
    try {ws?.close();} catch {}
    await drain('chrome');
    fs.rmSync(dir,{recursive:true,force:true,maxRetries:3});
  }
}

function ink(buf){const {data}=decode(buf);let n=0;for(let i=0;i<data.length;i+=4) if(data[i]<240) n++;return n;}
const meter=new Meter();
const picture=(name)=>name==='chrome'?headedPicture(meter,page):cold(meter,name,page,profiles);
const sample=async ms=>{const a=ticks();await sleep(ms);return utilization(a);};
const rows=[];
try {
  // As in bench/main.mjs: the pictures must agree before anything is timed.
  const first={};
  for(const n of names) first[n]=(await picture(n)).value;
  const gate={scores:Object.fromEntries(names.map(n=>[n,visual(first.shell,first[n]).visual])),pixels:Object.fromEntries(names.map(n=>[n,ink(first[n])]))};
  gate.pass=names.every(n=>gate.scores[n]>=.99&&gate.pixels.shell>100&&Math.abs(gate.pixels[n]/gate.pixels.shell-1)<.25);
  log({gate});
  for(const n of names) fs.writeFileSync(out+'/'+n+'.png',first[n]);
  if(!gate.pass) throw Error('pictures differ: '+JSON.stringify(gate));
  for(let i=0;i<reps;i++) for(const name of names.slice(i%3).concat(names.slice(0,i%3))) {
    let before=await sample(smoke?100:1000);
    for(let k=0;!smoke&&k<5&&(before.steal>.01||before.busy>.15);k++) before=await sample(2000);
    const start=ticks();
    const {stats,agent}=await picture(name);
    const during=utilization(start), after=await sample(smoke?100:1000);
    const discard=smoke||meta.dirty||[before,during,after].some(x=>x.steal>.01);
    const row={cell:'cold small',name,i,before,during,after,discard,...stats,...(agent&&{agent})};
    log(row);rows.push(row);
    console.log(name,i,stats.ms.toFixed(1),'ms',discard?'discard':'');
  }
  const steal=rows.reduce((m,r)=>Math.max(m,r.during.steal),0);
  log({end:new Date().toISOString(),load:os.loadavg(),steal,discarded:rows.filter(r=>r.discard).length});
  const lines=['# From start to picture · '+meta.date,'',meta.commit+' · '+meta.cpu+' × '+meta.cores+' · Linux '+meta.kernel,'',
    Object.values(meta.versions).join(' · '),'','One small page, 800×600, new process each time, '+reps+' rounds in rotating order. Median / p10 / p90. Peaks in MiB.','',
    '|Browser|How|Kept / tried|ms|CPU s|PSS|RSS|cgroup|','|---|---|---|---|---|---|---|---|'];
  for(const n of names) {
    const all=rows.filter(r=>r.name===n), ok=all.filter(r=>!r.discard);
    lines.push('| '+[n,meta.how[n],ok.length+' / '+all.length,...['ms','cpuSec','pssMiB','rssMiB','peakMiB'].map(k=>ok.length?spread(ok.map(r=>r[k])).map(v=>+v.toPrecision(4)).join(' / '):'—')].join(' | ')+' |');
  }
  fs.writeFileSync(out+'/results.md',lines.join('\n')+'\n');
  if(rows.some(r=>r.discard)) process.exitCode=3;
} finally {
  server.close();
  await meter.sampler.terminate();
  fs.rmSync(profiles,{recursive:true,force:true,maxRetries:3});
}
