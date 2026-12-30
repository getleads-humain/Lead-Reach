#!/usr/bin/env node
// web-platform-tests, pinned, with the suite's own manifest and server: .any.js wrappers,
// .sub files, Python handlers, variants, HTTPS and fuzzy matching all work as upstream.
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { args, at, commit, cores, exclusive, freePort, LAB, mkdir, pool, readJson, run, sha, shard, sleep, writeFile, writeJson } from './util.mjs';
import { checkBinary, invoke, Service } from './engine.mjs';
import { Pool } from './chrome.mjs';
import { load, withTimeout } from './cdp.mjs';
import { Scorer } from './scorer.mjs';

const cfg=readJson(path.join(LAB,'wpt.json'));
// BB_WPT_EXTRA=web-locks,navigation-api: more directories for one run, without changing what everybody's runs cover.
if(process.env.BB_WPT_EXTRA) cfg.tests=[...cfg.tests,...process.env.BB_WPT_EXTRA.split(',')];
const root=at('wpt');
const python=(argv,o={})=>execFileSync('python3',['wpt',...argv],{cwd:root,encoding:'utf8',maxBuffer:1<<28,stdio:['ignore','pipe','pipe'],...o});

/** Checkout, manifest and host names, each only when missing. */
function prepare() {
  const git=(...argv)=>execFileSync('git',argv,{cwd:root,timeout:600000,encoding:'utf8',maxBuffer:1<<28}).trim();
  if(!fs.existsSync(root+'/.git')) {
    mkdir(root);
    git('init','-q');
    git('remote','add','origin','https://github.com/web-platform-tests/wpt.git');
    git('config','remote.origin.promisor','true');
    git('config','remote.origin.partialclonefilter','blob:none');
  }
  const dirs=[...cfg.tests,...cfg.support], key=sha(cfg.commit+dirs.join()).slice(0,12), manifest=at('wpt-manifest-'+key+'.json');
  if(!fs.existsSync(manifest)) {
    let head; try {head=git('rev-parse','HEAD');} catch {}
    if(head!==cfg.commit) git('fetch','-q','--depth=1','--filter=blob:none','origin',cfg.commit);
    git('sparse-checkout','set','--cone',...dirs);
    git('checkout','-q','--detach',cfg.commit);
    python(['manifest','--no-download','--rebuild','-p',manifest+'.tmp','--tests-root',root]);
    fs.renameSync(manifest+'.tmp',manifest);
  }
  // Another selection may have narrowed the checkout since this manifest was made: every page would be a 404.
  const missing=dirs.filter(d=>!fs.existsSync(root+'/'+d));
  if(missing.length) git('sparse-checkout','set','--cone',...dirs);
  if(git('rev-parse','HEAD')!==cfg.commit || git('status','--porcelain')) throw Error('dirty or wrong WPT checkout');
  if(!fs.readFileSync('/etc/hosts','utf8').includes('www1.not-web-platform.test')) {
    const names=python(['make-hosts-file']).split('\n').filter(l=>l.startsWith('127.')).join('\n');
    execFileSync('sudo',['-n','tee','-a','/etc/hosts'],{input:'\n# web-platform-tests\n'+names+'\n',stdio:['pipe','ignore','inherit']});
  }
  return manifest;
}

const KINDS={testharness:'harness',reftest:'ref',crashtest:'crash'};
const under=(id,dir)=>id===dir || id.startsWith(dir+'/');
/** Every selected test, and how many were left out and why. */
function discover(file) {
  const items=readJson(file).items, tests=[], left={testdriver:0,tentative:0,skipped:0,'jsshell or shadowrealm':0,'needs an HTTP/3 server':0};
  const walk=(node,prefix,kind)=>{
    for(const [name,v] of Object.entries(node)) {
      const at=prefix?prefix+'/'+name:name;
      if(!Array.isArray(v)) {walk(v,at,kind); continue;}
      if(!cfg.tests.some(d=>under(at,d))) continue;
      for(const item of v.slice(1)) {
        const id=item[0]||at, extra=item.at(-1);
        if(Object.keys(cfg.skip).some(d=>under(at,d))) {left.skipped++; continue;}
        if(extra.testdriver) {left.testdriver++; continue;}
        if(/\.tentative\b|\/tentative\//.test(at)) {left.tentative++; continue;}
        if(/shadowrealm/.test(id)) {left['jsshell or shadowrealm']++; continue;}
        if(/wpt_flags=(websocket-h3|webtransport-h3)/.test(id)) {left['needs an HTTP/3 server']++; continue;}
        const top=at.split('/'), category=top.slice(0,['css','html'].includes(top[0]) && top.length>2?2:1).join('/');
        const t={id,category,kind};
        if(extra.timeout==='long') t.long=true;
        if(kind==='ref') {t.refs=item[1].map(([path,rel])=>({path,rel})); if(extra.fuzzy) t.fuzzy=extra.fuzzy;}
        tests.push(t);
      }
    }
  };
  for(const [name,kind] of Object.entries(KINDS)) walk(items[name]||{},'',kind);
  return {tests:tests.sort((a,b)=>a.id<b.id?-1:1),left};
}

/** The suite's server on ports of its own, so several runs can share a machine. */
async function wptserve() {
  const port={}, one={};
  for(const k of ['http','http2','https','https2','h2']) port[k]=await freePort();
  for(const k of ['ws','wss','http-private','http-local','http-public','https-private','https-local','https-public']) one[k]=[await freePort()];
  const dir=mkdir(at('wptserve',String(process.pid)));
  writeJson(dir+'/config.json',{check_subdomains:false,logging:{level:'critical'},ports:{http:[port.http,port.http2],https:[port.https,port.https2],h2:[port.h2], ...one}});
  fs.copyFileSync(LAB+'/wpt-report.js',dir+'/testharnessreport.js');
  writeFile(dir+'/aliases','/resources/testharnessreport.js, '+dir+'\n');
  const log=fs.openSync(dir+'/log','w');
  const child=spawn('python3',['wpt','serve','--config',dir+'/config.json','--alias_file',dir+'/aliases'],{cwd:root,stdio:['ignore',log,log],detached:true});
  let stopped=false;
  const stop=()=>{stopped=true; try {process.kill(-child.pid,'SIGKILL');} catch {} fs.rmSync(dir,{recursive:true,force:true});};
  process.once('exit',stop);
  for(const s of ['SIGINT','SIGTERM']) process.once(s,()=>process.exit(130));
  // Every server is a process of its own: the pages can be up well before WebSockets are.
  const ports=[...Object.values(port),...one.ws,...one.wss];
  const listens=p=>new Promise(ok=>{const c=net.connect(p,'web-platform.test',()=>{c.destroy(); ok(true);}); c.once('error',()=>ok(false));});
  const up=async()=>{
    for(const p of ports) if(!(await listens(p))) return false;
    try {return (await fetch('http://web-platform.test:'+port.http+'/common/blank.html')).ok;} catch {return false;}
  };
  for(let i=0;!(await up());i++) {
    if(i>150 || child.exitCode!==null) {const text=fs.readFileSync(dir+'/log','utf8').slice(-2000); stop(); throw Error('wptserve did not start: '+text);}
    await sleep(200);
  }
  // Without its server every later test would fail for no reason of its own: end the run instead.
  child.once('exit',c=>{if(!stopped) {console.error('wptserve died: '+c+' '+fs.readFileSync(dir+'/log','utf8').slice(-2000)); process.exit(3);}});
  return {stop, url(id) {
    // Flags are in the file name, `.https.`, or in the query, `wpt_flags=h2`. Same rules as tools/manifest/item.py.
    const flags=new Set([...path.basename(id.split(/[?#]/)[0]).split('.').slice(1),...[...id.matchAll(/[?&]wpt_flags=([\w-]+)/g)].map(m=>m[1])]);
    const host=flags.has('www')?'www.web-platform.test':'web-platform.test';
    if(flags.has('h2')) return 'https://'+host+':'+port.h2+'/'+id;
    if(['https','serviceworker','serviceworker-module'].some(f=>flags.has(f))) return 'https://'+host+':'+port.https+'/'+id;
    return 'http://'+host+':'+port.http+'/'+id;
  }};
}

const a=args(undefined,['list','direct']);
// Starting a process costs time in proportion to this one's memory, and the manifest
// takes hundreds of MB. Another process reads it once and leaves a short list.
if(a.index) {writeJson(a.index+'.tmp',discover(a.manifest)); fs.renameSync(a.index+'.tmp',a.index); process.exit(0);}
const index=await exclusive('wpt',()=>{
  const manifest=prepare(), list=manifest.replace(/\.json$/,'-'+sha(JSON.stringify(cfg.skip)+discover).slice(0,8)+'.list');
  if(!fs.existsSync(list)) execFileSync(process.execPath,[process.argv[1],'--index',list,'--manifest',manifest],{stdio:'inherit'});
  return list;
});
const found=readJson(index);
const wanted=a.category?String(a.category).split(','):null;
let all=found.tests.filter(t=>(!a.kind || String(a.kind).split(',').includes(t.kind)) && (!a.only || t.id.includes(a.only)) && (!wanted || wanted.some(d=>under(t.id,d))));
// --ids FILE: exactly these, one per line. Repeats the interesting part of an earlier run.
if(a.ids) {const ids=new Set(fs.readFileSync(a.ids,'utf8').split('\n')); all=all.filter(t=>ids.has(t.id));}
if(a.limit) all=all.filter((_,i)=>i%Math.ceil(all.length/+a.limit)===0);
if(!all.length) throw Error('no matching tests');
const tests=shard(all,a.shard);
if(a.list) {console.log(tests.map(t=>t.kind+' '+t.id).join('\n'));process.exit(0);}
const engine=a.engine||'blood', revision=commit(), started=Date.now();
if(!['blood','chrome'].includes(engine)) throw Error('unknown engine');
if(engine==='blood') checkBinary(a);
const jobs=+(a.jobs||cores), scorer=new Scorer(Math.max(1,cores>>1));
// Host names come from /etc/hosts, and nothing else resolves in either engine's tests.
const browsers=new Pool({offline:false,args:['--ignore-certificate-errors','--autoplay-policy=no-user-gesture-required','--disable-popup-blocking',
  '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE *.web-platform.test , EXCLUDE web-platform.test , EXCLUDE *.not-web-platform.test , EXCLUDE not-web-platform.test , EXCLUDE 127.0.0.1']});
const server=await wptserve();
let waiting=+(a['harness-jobs']||(engine==='chrome'?jobs:jobs*8));
if(engine==='blood' && !a.direct) {a.service=await Service.start(a.bin,waiting); waiting=a.service.workers;}
let chrome;

const source=id=>{try {return fs.readFileSync(root+'/'+id.split(/[?#]/)[0],'utf8');} catch {return '';}};
const HARNESS='window.__bbResult!=null||typeof add_completion_callback==="undefined"';
// Without documentElement no script can end the wait either: take the picture as it is.
const RENDERED='!document.documentElement||(window.__bbRendered||(window.__bbRendered=1,document.documentElement.dispatchEvent(new Event("TestRendered",{bubbles:true}))),!/(^| )reftest-wait( |$)/.test(document.documentElement.className))';

// The CLI finishes animations before a picture, for people. These tests check them half-way: let them run.
/** One load: the PNG, or the harness's own report. */
async function visit(slot,id,{harness=false,long=false}={}) {
  const p={width:800,height:600,shot:'viewport',quiet:20,limit:long?23000:harness?10000:6000,insecure:true,animations:'run'}, url=server.url(id);
  if(harness) {p.wait=HARNESS; p.eager=true;}
  else if(/reftest-wait/.test(source(id))) p.wait=RENDERED;
  const expr=harness?'JSON.stringify(window.__bbResult||null)':undefined;
  if(engine==='blood') {
    const r=await invoke({...a,timeout:+a.timeout||p.limit},p,url,expr);
    return harness?r:r.png;
  }
  return browsers.use(slot,b=>withTimeout((async()=>{
    chrome=b.version;
    const page=await b.page(p);
    try {
      const r=await load(page,url,p);
      if(!r.settled && harness) return {value:null,notes:['did not finish']};
      if(harness) return {value:JSON.parse(await page.eval(expr)),notes:r.errors};
      return Buffer.from((await page.send('Page.captureScreenshot',{format:'png'})).data,'base64');
    } finally {await page.close();}
  })(),p.limit+15000,id));
}
// Neighbouring tests share references: render each once while it's still needed.
const cache=new Map();
function reference(slot,id) {
  let r=cache.get(id);
  if(!r) {
    r=visit(slot,id);
    r.catch(()=>{});
    cache.set(id,r);
    if(cache.size>1500) cache.delete(cache.keys().next().value);
  }
  return r;
}
function allowed(t,ref) {
  const urls=f=>Array.isArray(f)?f.some(x=>String(x).endsWith(ref.path)):String(f).endsWith(ref.path);
  const f=(t.fuzzy||[]).find(([k])=>k && urls(k)) || (t.fuzzy||[]).find(([k])=>!k);
  return f?f[1]:[[0,0],[0,0]];
}

const results=[], blank=await visit(0,'common/blank.html').catch(()=>null);
let done=0;
async function one(t,i,slot) {
  const start=Date.now(), {id,category,kind}=t;
  const row=results[i]={id,category,kind,pass:false,status:'error'};
  try {
    if(kind==='harness') {
      const {value,notes}=await visit(slot,id,{harness:true,long:t.long});
      if(notes?.length) row.notes=notes.slice(0,3).map(n=>n.slice(0,300));
      if(!value) {row.message='testharness.js never reported: '+(notes?.[0]||'no script error noted').slice(0,300); throw Object.assign(Error(row.message),{kind:'error'});}
      const failures=value.tests.filter(r=>r.status!==0);
      row.total=value.tests.length;
      row.passed=row.total-failures.length;
      if(failures.length) row.failures=failures.slice(0,10).map(f=>({name:String(f.name).slice(0,160),status:f.status,message:String(f.message||'').slice(0,300)}));
      row.harness=value.status;
      if(value.message) row.message=String(value.message).slice(0,400);
      row.pass=value.status===0 && row.total>0 && !failures.length;
      if(!row.pass && value.status===2 && !row.passed) row.status='timeout';
      else row.status=row.pass?'pass':'fail';
    } else if(kind==='crash') {
      await visit(slot,id);
      row.pass=true; row.status='pass';
    } else {
      const got=await visit(slot,id,{long:t.long});
      const equal=[];
      for(const ref of t.refs) {
        const want=await reference(slot,ref.path.slice(1));
        const d=got.equals(want)?{max:0,pixels:0}:await scorer.difference(got,want);
        const [[lo,hi],[plo,phi]]=allowed(t,ref);
        equal.push((d.max===0 && d.pixels===0) || (d.max>=lo && d.max<=hi && d.pixels>=plo && d.pixels<=phi));
        if(d.pixels && (ref.rel==='==')!==equal.at(-1)) Object.assign(row,d);
      }
      const positive=t.refs.map((r,j)=>r.rel==='=='?equal[j]:null).filter(x=>x!==null);
      row.pass=(!positive.length || positive.includes(true)) && !t.refs.some((r,j)=>r.rel==='!=' && equal[j]);
      // Two empty pictures agree without proving anything: keep count.
      if(row.pass && blank && got.equals(blank)) row.blank=true;
      row.status=row.pass?'pass':'fail';
    }
  } catch(e) {row.message=String(e.message).slice(0,400); row.status=e.kind||'error';}
  const expected=cfg.expectations[id]||'pass';
  if(row.status!==expected) row.unexpected=true;
  row.ms=Date.now()-start;
  if(++done%2000===0) console.error(done+'/'+tests.length+' '+Math.round((Date.now()-started)/1000)+'s');
}
try {
  // Some files mostly wait, for the server or for a timeout, so more of those fit at once.
  const order=tests.map((t,i)=>({t,i,waits:t.kind==='harness' || (t.kind==='ref' && /reftest-wait/.test(source(t.id)))}));
  await pool(order.filter(o=>!o.waits),engine==='chrome'?jobs:jobs*2,(o,_i,slot)=>one(o.t,o.i,slot));
  await pool(order.filter(o=>o.waits),waiting,(o,_i,slot)=>one(o.t,o.i,slot));
  // Script time is limited by the clock, so a busy machine can use it up for a page that needs two
  // seconds of its own. Those run once more, few at a time; `retried` says so and the second answer counts.
  const starved=order.filter(o=>!results[o.i].pass && /Script execution timed out/.test(JSON.stringify([results[o.i].message,results[o.i].notes])));
  await pool(starved,Math.max(1,jobs>>1),async(o,_i,slot)=>{await one(o.t,o.i,slot); results[o.i].retried=true;});
} finally {await browsers.close(); await scorer.close(); server.stop(); a.service?.stop();}

const count=(rows,f)=>rows.filter(f).length;
const totals=rows=>{const h=rows.filter(r=>r.kind==='harness');
  return {total:rows.length,passed:count(rows,r=>r.pass),blank:count(rows,r=>r.blank),crashes:count(rows,r=>r.status==='crash'),timeouts:count(rows,r=>r.status==='timeout'),errors:count(rows,r=>r.status==='error'),retried:count(rows,r=>r.retried),
    subtests:h.reduce((n,r)=>n+(r.total||0),0),subtestsPassed:h.reduce((n,r)=>n+(r.passed||0),0)};};
const categories={};
for(const r of results) (categories[r.kind+' '+r.category]??=[]).push(r);
for(const k in categories) categories[k]=totals(categories[k]);
const report={selected:all.length,excluded:found.left,manifest:sha(JSON.stringify(all)),chrome,suite:'wpt-'+engine,commit:revision,wpt:cfg.commit,shard:a.shard,ms:Date.now()-started,
  ...totals(results),unexpected:count(results,r=>r.unexpected),categories,results};
const out=path.resolve(a.out||at('results','wpt-'+started+'-'+process.pid));
writeJson(out+'/results.json',report);
console.error(out);
// Exiting before a pipe has taken everything would cut the report short.
process.stdout.write(JSON.stringify(report)+'\n',()=>process.exit(0));
