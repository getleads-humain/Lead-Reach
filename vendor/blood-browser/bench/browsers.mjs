import fs from 'node:fs';
import os from 'node:os';
import {once} from 'node:events';
import {withTimeout} from '../tests/lab/cdp.mjs';
import {launch,drain} from './meter.mjs';

export const cache=os.homedir()+'/.cache/bb-bench';
export const bins={blood:'out/blood-browser',chrome:'google-chrome',shell:cache+'/chrome-headless-shell-linux64/chrome-headless-shell'};
export const names=Object.keys(bins);
export const flags=[
  '--headless','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking',
  '--disable-component-update','--disable-default-apps','--disable-extensions','--disable-sync',
  '--disable-background-timer-throttling','--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows','--disable-breakpad','--disable-search-engine-choice-screen',
  '--disable-features=Translate,OptimizationHints,MediaRouter,AutofillServerCommunication,PaintHolding',
  '--password-store=basic','--use-mock-keychain','--metrics-recording-only','--no-pings','--mute-audio',
  '--force-color-profile=srgb','--hide-scrollbars','--lang=en-US','--force-device-scale-factor=1',
  '--disable-lcd-text','--font-render-hinting=slight','--no-proxy-server'
];
export function coldArgs(name,dir,{url,width,height},profiles) {
  const dst=dir+'/shot.png';
  return name==='blood' ? [bins.blood,'screenshot','--width',String(width),'--height',String(height),'--scale','1','-o',dst,url]
    : [bins[name],...flags,'--incognito','--user-data-dir='+profiles+'/'+name,'--window-size='+width+','+height,'--screenshot='+dst,url];
}
export function pngOK(buf,p) {
  return buf.length>32 && buf.toString('latin1',1,4)==='PNG' &&
    buf.readUInt32BE(16)===p.width && buf.readUInt32BE(20)===p.height &&
    buf.subarray(-12).equals(Buffer.from('0000000049454e44ae426082','hex'));
}

// Stop at complete PNG, not CLI teardown. A write event may precede the
// final bytes. Also check on exit, in case inotify coalesced the writes.
export async function cold(meter,name,p,profiles) {
  const dir=fs.mkdtempSync(os.tmpdir()+'/bb-cold-');
  const args=coldArgs(name,dir,p,profiles);
  let proc,exit,err='';
  const complete=Promise.withResolvers();
  function inspect() {
    try {
      const buf=fs.readFileSync(dir+'/shot.png');
      if(pngOK(buf,p)) complete.resolve(buf);
    } catch(e) {if(e.code!=='ENOENT') complete.reject(e);}
  }
  const watcher=fs.watch(dir,(_,file)=>{if(file==='shot.png') inspect();});
  try {
    const result=await meter.measure(name,1,()=>{
      proc=launch(name,args);
      proc.stderr.on('data',d=>{err=(err+d).slice(-600);});
      exit=once(proc,'exit').then(([code])=>{
        inspect();
        complete.reject(Error(name+' missing or malformed PNG, exit '+code+' '+err));
        return code;
      });
      return withTimeout(complete.promise,20000,name+' cold');
    });
    if(await withTimeout(exit,10000,'exit')!==0) throw Error(err);
    return result;
  } finally {
    watcher.close();
    await drain(name);
    fs.rmSync(dir,{recursive:true,force:true,maxRetries:3});
  }
}

import {Browser,Connection} from '../tests/lab/cdp.mjs';
import {sleep,sha} from '../tests/lab/util.mjs';

export const jobs=8;
export function warmArgs(name,tmp) {
  return name==='blood' ? [bins.blood,'serve','--port','9222','--workers',String(jobs)] :
    [bins[name],...flags,'--user-data-dir='+tmp+'/'+name,'--remote-debugging-port=0','about:blank'];
}
const origin='http://127.0.0.1:9222';
async function http(p,op) {
  const r=await fetch(origin+'/v1/'+op,{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({url:p.url,width:p.width,height:p.height,scale:1,wait_until:'load'}),
    signal:AbortSignal.timeout(30000)});
  if(!r.ok) throw Error(op+' HTTP '+r.status);
  return Buffer.from(await r.arrayBuffer());
}

export function converter() {
  const js=fs.readFileSync(cache+'/node_modules/turndown/dist/turndown.js','utf8');
  if(sha(js)!=='ae3605eb07ab920a2d181008ace692ec560fa6cd67d2e291f77cbc5c4322cd38') throw Error('wrong Turndown');
  return '(()=>{'+js+"\nreturn new TurndownService({headingStyle:'atx'}).remove(['script','style','noscript']).turndown(document.body)})()";
}

async function cdp(browser,p,op,markdown) {
  const page=await browser.page(p);
  try {
    await Promise.all([
      page.send('Page.enable'),page.send('Page.setLifecycleEventsEnabled',{enabled:true}),
      page.send('Emulation.setDeviceMetricsOverride',{width:p.width,height:p.height,deviceScaleFactor:1,mobile:false}),
      page.send('Page.setFontFamilies',{fontFamilies:{
        standard:'Liberation Serif',serif:'Liberation Serif',sansSerif:'Liberation Sans',fixed:'Liberation Mono'}})
    ]);
    // about:blank can still be loading. Only accept this navigation's loader.
    const loaded=new Set();
    const ready=Promise.withResolvers();
    let loader;
    page.on('Page.lifecycleEvent',e=>{
      if(e.name==='load') {
        loaded.add(e.loaderId);
        if(e.loaderId===loader) ready.resolve();
      }
    });
    const nav=await page.send('Page.navigate',{url:p.url});
    if(nav.errorText || !nav.loaderId) throw Error(nav.errorText||'no loader');
    loader=nav.loaderId;
    if(!loaded.has(loader)) await ready.promise;
    if(op==='markdown') return Buffer.from(await page.eval(markdown));
    const {data}=await page.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,optimizeForSpeed:true});
    return Buffer.from(data,'base64');
  } finally {await page.close();}
}

export async function connect(name,tmp) {
  const proc=launch(name,warmArgs(name,tmp));
  const listening=Promise.withResolvers();
  let err='';
  proc.stderr.on('data',d=>{
    err=(err+d).slice(-4096);
    const m=/DevTools listening on (ws:\S+)/.exec(err);
    if(m) listening.resolve(m[1]);
  });
  if(name==='blood') {
    for(let i=0;i<200;i++) {
      if(proc.exitCode!==null) break;
      try {
        const r=await fetch(origin+'/health',{signal:AbortSignal.timeout(1000)});
        await r.text();
        if(r.ok) return http;
      } catch {}
      await sleep(50);
    }
    throw Error('service startup failed');
  }
  proc.on('exit',()=>listening.reject(Error('Chrome exited')));
  const ws=await withTimeout(listening.promise,30000,'DevTools');
  const browser=new Browser();
  browser.conn=await Connection.open(ws);
  const markdown=converter();
  return (p,op)=>withTimeout(cdp(browser,p,op,markdown),30000,name+' '+op);
}
