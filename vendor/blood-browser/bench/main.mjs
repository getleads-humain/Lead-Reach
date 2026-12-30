import fs from 'node:fs';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {serve} from '../tests/lab/server.mjs';
import {sha,run,writeJson,mkdir} from '../tests/lab/util.mjs';
import {visual} from '../tests/lab/score.mjs';
import {decode} from '../tests/lab/png.mjs';
import {Meter,idle,ticks,utilization} from './meter.mjs';
import {bins,cold,coldArgs,names,warmArgs} from './browsers.mjs';
import {report} from './report.mjs';
import {select,compare} from './pages.mjs';
import {ab} from './ab.mjs';
import {manuals,pressure} from './manuals.mjs';
import {webdriver} from './webdriver.mjs';
import {automate,cart} from './automation.mjs';
import {warm,order} from './warm.mjs';

const mode=process.argv[2],profiling=mode==='--profile';
const serviceOnly=mode==='--service-load';
const quick=mode==='--quick', pilot=mode==='--pilot', saturation=pilot||serviceOnly||mode==='--throughput';
const reps=quick||pilot?3:20;
const exec=(...args)=>execFileSync(args.shift(),args,{timeout:10000,encoding:'utf8'}).trim();
const versions=Object.fromEntries(names.map(n=>[n,exec(bins[n],'--version')]));
for(const name of ['chrome','shell']) if(!versions[name].includes('151.0.7922.108')) throw Error(versions[name]);
versions.node=process.version;
versions.compiler=exec('blood','--version');
const cores=os.availableParallelism();
const start=profiling||['--audit','--verify','--stress','--check-cdp','--check-webdriver'].includes(mode)?null:await idle(cores);
const html={
  cart,
  blank:'<!doctype html><meta charset=utf-8><title>Blank</title><body></body>',
  small:'<!doctype html><meta charset=utf-8><title>Local news</title><h1>Local news</h1><p>The library opens at nine on Monday.</p>'
};
const server=await serve({mounts:[(_req,res,u)=>{
  const key=u.pathname.slice(1);
  if(!Object.hasOwn(html,key)) return false;
  res.writeHead(200,{'content-type':'text/html','cache-control':'no-store'});
  res.end(html[key]); return true;
}]});
const controls=['blank','small'].map(id=>({id,width:800,height:600,url:server.origin+'/'+id,hash:sha(html[id])}));
const pages=mode==='--manuals'?manuals(html,server.origin):profiling||mode.endsWith('cdp')||mode.endsWith('webdriver')?[]:select(server,quick);
const profiles=fs.mkdtempSync(os.tmpdir()+'/bb-profiles-');
const date=new Date().toISOString();
const out=mkdir(process.env.BB_RESULT_DIR || 'out/bench/'+date);
console.log(out);
const log=row=>fs.appendFileSync(out+'/raw.jsonl',JSON.stringify(row)+'\n');
const commit=exec('git','rev-parse','HEAD');
const meta={date,mode,commit,source:exec('git','rev-parse','HEAD:pkg'),dirty:!!exec('git','status','--porcelain'),versions,cores,kernel:os.release(),cpu:os.cpus()[0].model,
  ram:os.totalmem(),start,quick,reps,pages:saturation?pages:[...(quick?[controls[1]]:controls),...pages],binary:sha(fs.readFileSync(bins.blood)),
  cold:Object.fromEntries(names.map(n=>[n,coldArgs(n,'$tmp',controls[quick?1:0],'$profiles')])),
  warm:Object.fromEntries(names.map(n=>[n,warmArgs(n,'$profiles')])),turndown:'7.2.0',markdownAudit:'CommonMark 0.31.2 + visible lab text + all pairs',wait:'load',scale:1};

const meter=new Meter();

async function profile(p) {
  for(let i=-1;i<reps;i++) {
    const r=await run(bins.blood,['screenshot','--timings','--width',String(p.width),'--height',String(p.height),p.url]);
    if(r.code!==0) {
      log({id:p.id,profileError:r.code??r.signal});
      return;
    }
    const {timings,status,notes}=JSON.parse(r.stdout);
    if(status!==200 || !timings?.total) {
      log({id:p.id,profileError:'bad --timings response',status});
      return;
    }
    if(i>=0) log({id:p.id,i,stages:{...timings,'CLI wall (incl. timings JSON)':r.ms*1000},notes});
  }
}

function ink(buf) {
  const {data}=decode(buf);
  let count=0;
  for(let i=0;i<data.length;i+=4) if(data[i]<240) count++;
  return count;
}

async function startup(p) {
  const images={};
  for(const n of names) images[n]=(await cold(meter,n,p,profiles)).value;
  const pixels=Object.fromEntries(names.map(n=>[n,ink(images[n])]));
  const scores=Object.fromEntries(names.map(n=>[n,visual(images.chrome,images[n]).visual]));
  const r=await run(bins.blood,['text','--width',String(p.width),'--height',String(p.height),'--json',p.url]);
  const {status,title,content}=JSON.parse(r.stdout);
  const text=status===200 && (p.id==='blank'?title==='Blank' && content.trim()==='':
    title==='Local news' && content.trim().replace(/\s+/g,' ')==='Local news The library opens at nine on Monday.');
  const pass=text && names.every(n=>scores[n]>=.99 && (p.id==='blank'? pixels[n]===0 :
    pixels.chrome>100 && Math.abs(pixels[n]/pixels.chrome-1)<.25));
  if(pass) for(let i=0;i<reps;i++) for(const name of order(i)) {
    const {stats,value}=await cold(meter,name,p,profiles);
    if(!value.equals(images[name])) throw Error(name+' unstable '+p.id);
    log({cell:'cold '+p.id,name,i,bytes:value.length,...stats});
  }
  return {id:p.id,scores,pixels,text,pass,...(!pass&&{reason:'control text, visual or ink mismatch'})};
}

try {
  if(mode.endsWith('webdriver')) {
    await webdriver({...meta,cold:undefined,warm:undefined,turndown:undefined,pages:[]},out,server.origin+'/cart');
  } else if(mode==='--manuals') {
    await pressure({...meta,pages,cold:undefined,turndown:undefined,warm:{blood:meta.warm.blood}},out,profiles,meter,log);
  } else if(mode.endsWith('cdp')) {
    await automate({...meta,pages:[],cold:undefined,warm:undefined,turndown:undefined},out,profiles,server.origin+'/cart');
  } else if(mode==='--ab') {
    await ab(meta,[controls[1],...pages.filter(p=>['text','image','site-article','site-dashboard'].includes(p.category))],out);
  } else if(mode==='--stress') {
    // All full-mode warm-up batches and checks, no timed samples or report.
    const gates=[];
    await warm({pages:[controls[1]],out,tmp:profiles+'/warm',quick:false,reps:0,gates});
    if(!gates[0]?.pass || gates[0].noMarkdown) throw Error('control failed; see gates.json');
    console.log('validated 1/2/4/8/16/32, all three browsers and both outputs');
  } else if(mode==='--audit') {
    writeJson(out+'/manifest.json',meta);
    const {lab,results:gates}=await compare(pages,out,false);
    await warm({pages:pages.filter(p=>gates.find(g=>g.id===p.id).pass),lab,out,
      tmp:profiles+'/warm',quick:false,reps:0,gates,latencyOnly:true});
    console.log('audit: screenshot',gates.filter(g=>g.pass).length,'markdown',
      gates.filter(g=>g.pass&&!g.noMarkdown).length,'of',pages.length);
  } else if(mode==='--verify') {
    writeJson(out+'/manifest.json',meta);
    const {results}=await compare(pages,out,false);
    writeJson(out+'/gates.json',results);
    console.log('lab',results.filter(p=>p.pass).length,'/',results.length);
  } else if(profiling) {
    const sampler=fs.existsSync('out/prof/libprof.so')?['--sample','--sampler','sigprof']:[];
    process.env.PROF_DIR=process.cwd()+'/out/prof';
    const cmd=['profile','app.main','--release',...sampler,'--runs','20','--warmup','2',
      '--','screenshot','--width','800','--height','600','-o',out+'/profile.png',controls[1].url];
    const r=await run('blood',cmd,{timeout:1000000});
    fs.writeFileSync(out+'/profile.txt',r.stdout+'\n'+r.stderr);
    if(r.code!==0) throw Error('profile failed: '+out+'/profile.txt');
    console.log(out+'/profile.txt');
  } else {
    log(meta);
    const {lab,results:gates}=await compare(pages,out,quick);
    writeJson(out+'/gates.json',gates);
    const t=ticks();
    for(const p of (saturation?[]:quick?[controls[1]]:controls)) {
      await profile(p);
      gates.push(await startup(p));
    }
    const passed=pages.filter(p=>gates.find(g=>g.id===p.id).pass);
    for(const p of (saturation?[]:quick?pages.slice(0,1):passed)) await profile(p);
    const small=gates.find(g=>g.id==='small');
    await warm({pages:small?.pass?[controls[1],...passed]:passed,lab,out,tmp:profiles+'/warm',
      quick,reps,meter,log,gates,saturation,serviceOnly,latencyOnly:mode==='--latency'});
    log({end:new Date().toISOString(),load:os.loadavg(),...utilization(t)});
    const summary=report(out);
    if(mode==='--full') await automate({...meta,cold:undefined,warm:undefined,turndown:undefined,pages:[]},out,profiles,server.origin+'/cart');
    if(mode==='--full' && summary.contended) throw Error('CPU contention during measurement; discard');
    if(quick && !process.env.BB_RESULT_DIR) fs.appendFileSync('bench/history.jsonl',JSON.stringify(summary)+'\n');
    if(summary.contended) console.warn('CPU contention during measurement; not suitable for comparisons');
  }
} finally {
  await meter.sampler.terminate();
  await server.close();
  fs.rmSync(profiles,{recursive:true,force:true,maxRetries:5});
}
