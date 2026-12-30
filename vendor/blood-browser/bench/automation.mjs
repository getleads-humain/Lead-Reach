// A protocol trial returns named phases in ms plus evidence. Keep the
// transport-specific commands separate from pairing, validation and reporting.
import fs from 'node:fs';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {Connection,Page,withTimeout} from '../tests/lab/cdp.mjs';
import {visual} from '../tests/lab/score.mjs';
import {sha,writeJson} from '../tests/lab/util.mjs';
import {launch,drain,ticks,utilization} from './meter.mjs';
import {names,bins,warmArgs,pngOK} from './browsers.mjs';
import {order} from './warm.mjs';
import {spread} from './report.mjs';

export const cart=fs.readFileSync(new URL('./cart.html',import.meta.url));
const viewport={width:800,height:600};
export const expected=['Cart empty','Items: 1','Items: 2','Receipt: 2 books, $24'];
const now=()=>performance.now();

async function endpoint(name,tmp) {
  const cmd=name==='blood'?[bins.blood,'--remote-debugging-port=0','about:blank']:warmArgs(name,tmp);
  const proc=launch(name,cmd);
  let stderr='';
  const ready=Promise.withResolvers();
  proc.stderr.on('data',d=>{
    stderr=(stderr+d).slice(-4096);
    const m=/DevTools listening on (ws:\S+)/.exec(stderr);
    if(m) ready.resolve(m[1]);
  });
  proc.once('exit',()=>ready.reject(Error(name+' closed before ready')));
  const url=await withTimeout(ready.promise,30000,'DevTools startup');
  return {url,cmd:cmd.map(x=>x.replace(tmp,'$tmp'))};
}

async function click(page,id) {
  const [x,y]=await page.eval('(()=>{const r=document.getElementById("'+id+'").getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()');
  assert.ok(x>0 && x<viewport.width && y>0 && y<viewport.height);
  for(const type of ['mousePressed','mouseReleased']) {
    await page.send('Input.dispatchMouseEvent',{type,button:'left',clickCount:1,x,y});
  }
}

async function flow(page,url) {
  const load=Promise.withResolvers();
  const seen=new Set();
  let loader;
  page.on('Page.lifecycleEvent',event=>{
    if(event.name==='load'){
      seen.add(event.loaderId);
      if(event.loaderId===loader) load.resolve();
    }
  });
  const nav=await page.send('Page.navigate',{url});
  assert.ok(nav.loaderId && !nav.errorText,'navigation failed');
  loader=nav.loaderId;
  if(!seen.has(loader)) await load.promise;
  const states=[];
  for(const action of [null,'add','add','order']) {
    if(action) await click(page,action);
    states.push(await page.eval('document.getElementById("status").textContent'));
  }
  assert.deepEqual(states,expected);
  assert.equal(await page.eval('document.title'),'Receipt');
  return states;
}

async function trial(endpoint,url,inspect) {
  const start=now();
  const conn=await Connection.open(endpoint);
  try {
    const {product}=await conn.send('Browser.getVersion');
    assert.ok(product);
    const connected=now();
    const {browserContextId}=await conn.send('Target.createBrowserContext',{disposeOnDetach:true});
    assert.ok(browserContextId);
    const context=now();
    const {targetId}=await conn.send('Target.createTarget',{browserContextId,url:'about:blank'});
    const {sessionId}=await conn.send('Target.attachToTarget',{targetId,flatten:true});
    const page=new Page(conn,sessionId,targetId,browserContextId);
    await Promise.all([page.send('Network.enable'),page.send('Runtime.enable'),page.send('Page.enable'),page.send('Page.setLifecycleEventsEnabled',{enabled:true}),
      page.send('Emulation.setDeviceMetricsOverride',{...viewport,deviceScaleFactor:1,mobile:false})]);
    const created=now();
    const states=await flow(page,url);
    const finished=now();
    let png;
    if(inspect) {
      png=Buffer.from((await page.send('Page.captureScreenshot',{format:'png'})).data,'base64');
      assert.ok(pngOK(png,viewport));
    }
    await conn.send('Target.disposeBrowserContext',{browserContextId});
    return {product,states,png,ms:{connect:connected-start,context:context-connected,
      page:created-context,contextAndPage:created-connected,flow:finished-created,total:finished-start}};
  } finally {
    const closed=conn.closed ? Promise.resolve() : once(conn.ws,'close');
    conn.ws.close();
    await closed;
  }
}

export function automationTable(rows,reps,phases=['connect','context','page','contextAndPage','flow','total']) {
  const table=['| Phase (ms) | '+names.join(' | ')+' |','|---|---:|---:|---:|'];
  for(const phase of phases) {
    const cols=names.map(name=>{
      const xs=rows.filter(r=>r.name===name);
      assert.deepEqual(xs.map(r=>r.i),Array.from({length:reps},(_,i)=>i));
      for(const row of xs) assert.deepEqual(row.states,expected);
      return spread(xs.map(r=>r.ms[phase])).map(v=>v.toFixed(3)).join(' / ');
    });
    table.push('| '+phase+' | '+cols.join(' | ')+' |');
  }
  return table.join('\n');
}

export async function automate(meta,out,tmp,url) {
  const endpoints={},warm={},rows=[],reps=20;
  const file=out+'/automation.jsonl';
  const log=row=>fs.appendFileSync(file,JSON.stringify(row)+'\n');
  try {
    for(const n of names) endpoints[n]=await endpoint(n,tmp);
    log({...meta,protocol:'CDP',url,viewport,sha:sha(cart),reps,
      commands:Object.fromEntries(names.map(n=>[n,endpoints[n].cmd]))});
    const run=(n,inspect)=>withTimeout(trial(endpoints[n].url,url,inspect),30000,n+' CDP');
    for(const n of names) warm[n]=await run(n,true);
    const gates=names.map(name=>({name,product:warm[name].product,states:warm[name].states,
      visual:visual(warm.chrome.png,warm[name].png).visual}));
    writeJson(out+'/automation-gates.json',gates);
    assert.ok(gates.every(g=>g.visual>=.99),'checkout screenshot mismatch');
    if(meta.mode==='--check-cdp') return;
    const t=ticks();
    for(let i=0;i<reps;i++) for(const name of order(i)){
      const {states,ms}=await run(name,false);
      const row={name,i,states,ms};
      log(row);
      rows.push(row);
    }
    const end={end:new Date().toISOString(),...utilization(t)};
    log(end);
    const title='# Provisional CDP · '+meta.date;
    const desc='All browsers wait for load, then verify every cart state. 20 rounds after checked warm-up. Median / p10 / p90. Steal '+(100*end.steal).toFixed(1)+'%.'+
      (end.steal>.01?' **Contended: discard for comparisons.**':'');
    fs.writeFileSync(out+'/automation.md',[title,meta.commit,desc,automationTable(rows,reps)].join('\n\n')+'\n');
  } finally {for(const n of names) await drain(n);}
}
