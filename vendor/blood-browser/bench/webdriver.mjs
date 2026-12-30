// WebDriver Classic. Session creation also launches a browser under
// ChromeDriver; never treat it as equivalent to opening a CDP websocket.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {sha,sleep,writeJson} from '../tests/lab/util.mjs';
import {visual} from '../tests/lab/score.mjs';
import {automationTable,cart,expected} from './automation.mjs';
import {bins,cache,flags,names,pngOK} from './browsers.mjs';
import {launch,drain,ticks,utilization} from './meter.mjs';
import {order} from './warm.mjs';

const element='element-6066-11e4-a52e-4f735466cecf';
const driver=cache+'/chromedriver-linux64/chromedriver';
const viewport={width:800,height:600};
const now=()=>performance.now();

async function call(origin,path,data,method=data===undefined?'GET':'POST') {
  const r=await fetch(origin+path,{method,signal:AbortSignal.timeout(30000),
    headers:{'content-type':'application/json','connection':'close'},body:JSON.stringify(data)});
  const {value}=await r.json();
  if(!r.ok) throw Error(method+' '+path.split('/').at(-1)+': '+value?.error);
  return value;
}

async function start(name) {
  const port=9540+names.indexOf(name);
  const cmd=[name==='blood'?bins.blood:driver,'--port='+port];
  const proc=launch(name,cmd);
  proc.stderr.resume();
  const origin='http://127.0.0.1:'+port;
  for(let i=0;i<200 && proc.exitCode===null;i++){
    try {if((await call(origin,'/status')).ready) return {origin,cmd};} catch {}
    await sleep(50);
  }
  throw Error('driver unavailable: '+name);
}

function options(name,outer) {
  const browser={args:[...(name==='blood'?[]:flags),'--window-size='+outer.width+','+outer.height]};
  if(name!=='blood') browser.binary=name==='chrome'?'/opt/google/chrome/chrome':bins.shell;
  return {capabilities:{alwaysMatch:{browserName:'chrome',pageLoadStrategy:'normal','goog:chromeOptions':browser}}};
}

async function trial(origin,config,url,inspect) {
  const begin=now();
  assert.ok((await call(origin,'/status')).ready);
  const connected=now();
  const session=await call(origin,'/session',config);
  assert.ok(session.sessionId);
  const base=origin+'/session/'+session.sessionId;
  try {
    const created=now();
    const tab=await call(base,'/window/new',{type:'tab'});
    assert.ok(tab.handle);
    await call(base,'/window',{handle:tab.handle});
    assert.equal(await call(base,'/window'),tab.handle);
    const opened=now();
    await call(base,'/url',{url});
    const states=[];
    const find=async id=>(await call(base,'/element',{using:'css selector',value:'#'+id}))[element];
    for(const action of [null,'add','add','order']){
      if(action) await call(base,'/element/'+await find(action)+'/click',{});
      states.push(await call(base,'/element/'+await find('status')+'/text'));
    }
    assert.deepEqual(states,expected);
    assert.equal(await call(base,'/title'),'Receipt');
    const done=now();
    const png=inspect?Buffer.from(await call(base,'/screenshot'),'base64'):null;
    return {states,png,ms:{connect:connected-begin,session:created-connected,tab:opened-created,
      flow:done-opened,total:done-begin}};
  } finally {await call(base,'',undefined,'DELETE');}
}

export async function webdriver(meta,out,url) {
  const version=execFileSync(driver,['--version'],{encoding:'utf8',timeout:5000}).trim();
  assert.ok(version.startsWith('ChromeDriver 151.0.7922.108 '));
  const launchers={},configs={},warm={},rows=[],reps=20;
  const log=r=>fs.appendFileSync(out+'/webdriver.jsonl',JSON.stringify(r)+'\n');
  try {
    for(const name of names) {
      launchers[name]=await start(name);
      const {origin}=launchers[name];
      let outer={...viewport};
      // Window size is not necessarily viewport size. Measure the decoration
      // once, then launch with the corrected size and verify the actual PNG.
      for(let attempt=0;attempt<2;attempt++){
        configs[name]=options(name,outer);
        const r=await trial(origin,configs[name],url,true);
        warm[name]=r.png;
        if(pngOK(r.png,viewport)) break;
        outer.width+=viewport.width-r.png.readUInt32BE(16);
        outer.height+=viewport.height-r.png.readUInt32BE(20);
      }
      assert.ok(pngOK(warm[name],viewport),name+' viewport mismatch');
    }
    const checks=names.map(name=>({name,visual:visual(warm.chrome,warm[name]).visual}));
    writeJson(out+'/webdriver-gates.json',checks);
    assert.ok(checks.every(c=>c.visual>=.99),'checkout screenshot mismatch');
    if(meta.mode==='--check-webdriver') return;
    log({...meta,protocol:'WebDriver Classic',version,launchers,configs,viewport,url,sha:sha(cart),reps});
    const t=ticks();
    for(let i=0;i<reps;i++) for(const name of order(i)){
      const {states,ms}=await trial(launchers[name].origin,configs[name],url,false);
      rows.push({name,i,states,ms});
      log(rows.at(-1));
    }
    const end={end:new Date().toISOString(),...utilization(t)};
    log(end);
    const title='# Provisional WebDriver Classic · '+meta.date;
    const desc='All browsers: normal WebDriver navigation (load), then cart state checks. 20 rounds after checked warm-up. Median / p10 / p90. Steal '+(100*end.steal).toFixed(1)+'%.'+
      (end.steal>.01?' **Contended: discard for comparisons.**':'');
    const table=automationTable(rows,reps,['connect','session','tab','flow','total']);
    fs.writeFileSync(out+'/webdriver.md',[title,meta.commit,desc,'Connect = fresh TCP + status. Session includes browser launch under ChromeDriver.',table].join('\n\n')+'\n');
  } finally {for(const n of names) await drain(n);}
}
