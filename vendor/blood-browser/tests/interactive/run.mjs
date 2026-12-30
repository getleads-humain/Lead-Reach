import {probe} from './probe.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {Browser,withTimeout} from '../lab/cdp.mjs';
import {filterRegex,jsLiteral,pool,writeJson} from '../lab/util.mjs';
import {Service} from '../lab/engine.mjs';
import {visual,textSimilarity,agreement} from '../lab/score.mjs';

const [mode,bin,label='blood',pattern='.*']=process.argv.slice(2);
const root=path.resolve(process.env.INTERACTIVE||'out/interactive');
const patternRe=filterRegex(pattern, 'fixture filter');
const pages=JSON.parse(fs.readFileSync(root+'/manifest.json')).filter(p=>patternRe.test(p.id));
const jobs=Number(process.env.JOBS||4);
if(!/^[A-Za-z0-9_-]+$/.test(label)||['chrome','pages'].includes(label))throw Error('Use a distinct alphanumeric candidate label');
if(!['chrome','blood','score','input-score'].includes(mode)||!pages.length)throw Error('run.mjs chrome | blood BIN [label [filter: .*, literal, ^prefix, suffix$, a|b]] | score - [label [filter: .*, literal, ^prefix, suffix$, a|b]]');
const file=(p,who,state)=>root+'/'+(mode==='input-score'?'input/':'')+who+'/'+p.id+'-'+state;
const html=p=>root+'/pages/'+p.id+'.html';

// Exactly the same actions, including DOM activation (not manual event
// synthesis for clicks). No script waits for a successful outcome.
const ACTION = `(actions=>{for(const a of actions){
  const el=document.getElementById(a[0]);
  if(a.length===1)el.click();
  else{el.value=a[1];for(const k of ['input','change'])el.dispatchEvent(new Event(k,{bubbles:true}))}
}})`;
const act = p => `(${ACTION})(${jsLiteral(p.action)})`;
async function chrome(browser,p,state) {
  const page=await browser.page(p);
  const errors=[];
  page.on('Runtime.exceptionThrown',e=>errors.push(e.exceptionDetails.text));
  try{
    await page.send('Page.enable');
    await page.send('Runtime.enable');
    await page.send('Emulation.setDeviceMetricsOverride',{width:p.width,height:p.height,deviceScaleFactor:1,mobile:false});
    const loaded=new Promise(r=>page.on('Page.loadEventFired',r));
    await page.send('Page.navigate',{url:pathToFileURL(html(p)).href});
    await withTimeout(loaded,8000,'navigation');
    if(state==='after')await page.eval(act(p));
    const data=JSON.parse(await page.eval(probe));
    const snap=await page.send('Page.captureScreenshot',{format:'png'});
    if(errors.length)throw Error(errors.join('; '));
    return {data,png:Buffer.from(snap.data,'base64')};
  }finally{await page.close()}
}
async function blood(service,p,state) {
  // Probe through title in the same visual job: a separate eval-only
  // request would not load fonts or measure the photographed document.
  const actions=[];
  if(state==='after')actions.push({evaluate:act(p)});
  // A title getter collapses ASCII whitespace, even inside a JSON string.
  actions.push({evaluate:'document.title=encodeURIComponent('+probe+')'});
  const {status,answer:a}=await service.post('/v1/screenshot',{html:fs.readFileSync(html(p),'utf8'),actions,width:p.width,height:p.height,json:true,timeout_ms:12000});
  if(status!==200)throw Error(status+': '+JSON.stringify(a).slice(0,320));
  return {data:{...JSON.parse(decodeURIComponent(a.title)),notes:a.notes},png:Buffer.from(a.base64,'base64')};
}
async function capture() {
  const ref=mode==='chrome', who=ref?'chrome':label;
  const driver=ref?await Browser.launch():await Service.start(bin,jobs);
  console.log(who,ref?driver.version:bin,pages.length+' pages');
  let done=0,errors=0;
  try {
    await pool(pages,jobs,async p=>{
      for(const state of ['before','after']){
        const dest=file(p,who,state);
        try{
          const {data,png}=await withTimeout(ref?chrome(driver,p,state):blood(driver,p,state),30000,p.id);
          writeJson(dest+'.json',data);
          fs.writeFileSync(dest+'.png',png);
        }catch(e){
          errors++;writeJson(dest+'.json',{error:e.message});
          fs.rmSync(dest+'.png',{force:true});
          if(errors<=8)console.error(p.id,state,e.message);
        }
      }
      if(ref){
        const before=get(file(p,'chrome','before')),after=get(file(p,'chrome','after'));
        if(!before.error&&!after.error&&JSON.stringify(before)===JSON.stringify(after)){
          errors++;console.error('No observable change in Chrome:',p.id);
        }
      }
      if(++done%40===0)console.log(done,errors+' errors');
    });
  }finally{if(ref)await driver.close();else driver.stop()}
  if(ref&&errors)throw Error('invalid reference captures: '+errors);
}
function get(f){return JSON.parse(fs.readFileSync(f+'.json'))}
function compare(p,phase){
  const ref=file(p,'chrome',phase), got=file(p,label,phase);
  const a=get(ref), b=get(got);
  if(a.error)throw Error(ref+': '+a.error);
  const row={id:p.id,phase,kind:p.kind,stack:p.stack,visual:0,text:0,rects:0,state:false,exactText:false,pass:false};
  if(b.error)return {...row,error:b.error};
  const diff=visual(fs.readFileSync(ref+'.png'),fs.readFileSync(got+'.png'));
  const v=diff.size?0:diff.visual;
  const t=textSimilarity(a.text,b.text),r=agreement(a.rects,b.rects),s=JSON.stringify(a.state)===JSON.stringify(b.state);
  return {...row,focus:a.focus===b.focus,visual:v,text:t,rects:r,state:s,exactText:a.text===b.text,pass:v>=.99&&t>=.99&&r>=.95&&s};
}
function report(){
  const rows=pages.flatMap(p=>['before','after'].map(phase=>compare(p,phase)));
  console.log('group            N  visual>=99 text>=99 geom>=95 state all errors | means % V,T,G');
  const groups=['total','before','after',...new Set(pages.map(p=>p.kind)),...new Set(pages.map(p=>p.stack))];
  for(const g of groups){
    const xs=rows.filter(x=>g==='total'||[x.phase,x.kind,x.stack].includes(g));
    const counts=[x=>x.visual>=.99,x=>x.text>=.99,x=>x.rects>=.95,x=>x.state,x=>x.pass,x=>x.error].map(fn=>xs.filter(fn).length);
    const means=['visual','text','rects'].map(k=>(100*xs.reduce((s,x)=>s+x[k],0)/xs.length).toFixed(2));
    console.log(g.padEnd(13),[xs.length,...counts].map(n=>String(n).padStart(5)).join(' '),' | ',means.join(' '));
  }
  const both=pages.filter((_,i)=>rows[2*i].pass&&rows[2*i+1].pass).length;
  console.log('Both states:',both+'/'+pages.length,'Exact innerText:',rows.filter(r=>r.exactText).length+'/'+rows.length);
  if(mode==='input-score')console.log('Matching focus:',rows.filter(r=>r.focus).length+'/'+rows.length);
  if(pattern==='.*')writeJson(root+(mode==='input-score'?'/input/':'/')+label+'-scores.json',rows);
  console.log('Worst:',rows.toSorted((a,b)=>a.visual+a.text+a.rects-b.visual-b.text-b.rects).slice(0,6).map(x=>x.id+':'+x.phase).join(' '));
}
if(mode==='blood'||mode==='chrome')await capture();
if(mode!=='chrome')report();
