#!/usr/bin/env node
// Static HTTP subset. No wptserve substitutions, secure contexts, print or
// testdriver. Test files and both sides of each match come from one revision.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { args, at, commit, LAB, mkdir, pool, readJson, sha, shard, writeJson } from './util.mjs';
import { serve, file } from './server.mjs';
import { checkBinary, invoke } from './engine.mjs';
import { Pool } from './chrome.mjs';
import { load, withTimeout } from './cdp.mjs';
import { visual } from './score.mjs';

const cfg=readJson(path.join(LAB,'wpt.json'));
const a=args(undefined,['list','css','waiting']);
if(a.css) {
  cfg.tests=['selectors','css-cascade','css-variables','css-values','css-color','css-conditional',
    'css-nesting','css-pseudo','mediaqueries','css-backgrounds/parsing','css-shadow','css-properties-values-api'].map(n=>'css/'+n);
  cfg.support=['dom/common','css/support','css/reference','resources','fonts','images','common','css/css-contain','css/cssom','css/css-backgrounds/support']; cfg.expectations ??= {};
}
const root=at(a.css?'wpt-css':'wpt');
const withoutComments = text => text.replace(/<!--[\s\S]*?-->/g, ' ');
function prepare() {
  const git=(...args)=>execFileSync('git',args,{cwd:root,timeout:240000,encoding:'utf8'}).trim();
  if(!fs.existsSync(root+'/.git')) {
    mkdir(root);
    git('init','-q');
    git('remote','add','origin','https://github.com/web-platform-tests/wpt.git');
    git('config','remote.origin.promisor','true');
    git('config','remote.origin.partialclonefilter','blob:none');
  }
  if(!fs.existsSync(root+'/resources/testharness.js') || git('rev-parse','HEAD')!==cfg.commit) {
    git('fetch','-q','--depth=1','--filter=blob:none','origin',cfg.commit);
    git('sparse-checkout','set','--cone',...cfg.tests,...cfg.support);
    git('checkout','-q','--detach',cfg.commit);
  }
  if(git('rev-parse','HEAD')!==cfg.commit || git('status','--porcelain')) throw Error('dirty or wrong WPT checkout');
}
function local(url) {
  if(url.origin!=='http://wpt') return;
  const f=path.resolve(root,'.'+decodeURIComponent(url.pathname));
  if(f.startsWith(root+'/') && !f.startsWith(root+'/.git') && fs.existsSync(f) && fs.realpathSync(f).startsWith(root+'/')) return f;
}
const attr=(tag,name)=>new RegExp('\\s'+name+'\\s*=\\s*["\']?([^"\'\\s>]+)','i').exec(tag)?.[1];
function* discover() {
  for(const category of cfg.tests) for(const name of fs.readdirSync(root+'/'+category,{recursive:!!a.css}).sort()) {
    if(a.css && /(^|\/)(support|resources|reference|reftest-ref)\//.test(name)) continue;
    if(!name.endsWith('.html') || /(-manual|-print|-crash|-ref\d*|\.https|\.sub|\.tentative)\b/.test(name)) continue;
    const id=category+'/'+name, src=withoutComments(fs.readFileSync(root+'/'+id,'utf8'));
    if(/testdriver|\.sub\.|\.py\b|\{\{hosts|name=["']?(fuzzy|variant)|http-equiv=["']?refresh/i.test(src)) continue;
    const urls=src.match(/<(?:script|img|link)\b[^>]*>/gi)||[];
    const resolve=v=>new URL(v,'http://wpt/'+id);
    const refs=[];
    let missing=false;
    for(const tag of urls) {
      const rel=attr(tag,'rel'), href=attr(tag,'href'), resource=attr(tag,'src') || (rel==='stylesheet' && href);
      if(resource && !resource.startsWith('data:') && !local(resolve(resource))) missing=true;
      if(['match','mismatch'].includes(rel) && href) {
        const u=resolve(href);
        if(!local(u) || /\.sub\./.test(href)) missing=true;
        refs.push({rel,path:u.pathname+u.search+u.hash});
      }
    }
    if(missing) continue;
    if(refs.length) yield {id,category,kind:'ref',refs};
    else if(src.includes('/resources/testharness.js')) yield {id,category,kind:'harness'};
  }
}

// Installed immediately after testharness, before the first test is registered.
const reporter=`
;add_completion_callback(function(tests,status){
  window.__bbResult={status:status.status,message:status.message,tests:tests.map(function(t){
    return {name:t.name,status:t.status,message:t.message}
  })};
});`;
function mount(req,res,url) {
  const f=local(new URL('http://wpt'+url.pathname));
  if(!f) {res.writeHead(404);res.end();return true;}
  if(url.pathname==='/resources/testharness.js') {
    res.setHeader('content-type','text/javascript');
    res.end(fs.readFileSync(f,'utf8')+reporter);
    return true;
  }
  return file(res,f);
}

prepare();
let all=[...discover()].filter(t=>(!a.kind || t.kind===a.kind) && (!a.only || t.id.includes(a.only)));
// Separate diagnostic inventory: the main WPT runner honors TestRendered
// and reftest-wait. Keep the static baseline comparable without choosing
// between captures based on their verdicts.
const waits = id => /reftest-wait/.test(fs.readFileSync(root+'/'+id.split(/[?#]/)[0],'utf8'));
if(a.waiting) all=all.filter(t=>t.kind==='ref' && waits(t.id));
if(a.limit) all=all.filter((_,i)=>i%Math.ceil(all.length/+a.limit)===0);
if(!all.length) throw Error('no matching tests');
const tests=shard(all,a.shard);
if(a.list) {console.log(tests.map(t=>t.kind+' '+t.id).join('\n'));process.exit(0);}
const engine=a.engine||'blood',revision=commit(),start=Date.now();
if(!['blood','chrome'].includes(engine)) throw Error('unknown engine');
if(engine==='blood') checkBinary(a);
const server=await serve({mounts:[mount]}), browsers=new Pool(), results=[];
let chrome;
async function visit(slot,path,harness=false) {
  const p={width:800,height:600,shot:'viewport',quiet:20,limit:10000};
  if(harness) p.wait='window.__bbResult != null';
  if(a.waiting && !harness && waits(path.slice(1))) {
    p.wait='!document.documentElement||(window.__bbRendered||(window.__bbRendered=1,document.documentElement.dispatchEvent(new Event("TestRendered",{bubbles:true}))),!document.documentElement.classList.contains("reftest-wait"))';
  }
  const expr=harness?'JSON.stringify(window.__bbResult)':undefined, url=server.origin+path;
  if(engine==='blood') {
    const r=await invoke(a,p,url,expr);
    return harness?r.value:r.png;
  }
  return browsers.use(slot,b=>withTimeout((async()=>{
    chrome=b.version;
    const page=await b.page(p);
    try {
      const r=await load(page,url,p);
      if(!r.settled) throw Error('test did not finish');
      if(harness) return JSON.parse(await page.eval(expr));
      return Buffer.from((await page.send('Page.captureScreenshot',{format:'png'})).data,'base64');
    } finally {await page.close();}
  })(),+a.timeout||20000,path));
}
try {
  await pool(tests,+(a.jobs||4),async(t,i,slot)=>{
    const start=Date.now(), {id,category,kind}=t;
    const row=results[i]={id,category,kind,pass:false,expected:cfg.expectations[id]||'pass'};
    try {
      const first=await visit(slot,'/'+id,kind==='harness');
      if(kind==='harness') {
        row.total=first.tests.length;
        const failures=first.tests.filter(r=>r.status!==0);
        row.passed=row.total-failures.length;
        row.failures=failures.slice(0,10);
        row.harness=first.status;
        row.message=first.message;
        row.pass=first.status===0 && row.total>0 && failures.length===0;
      } else {
        row.refs=[];
        for(const ref of t.refs) {
          const second=await visit(slot,ref.path);
          const equal=visual(first,second,true).visual===1;
          row.refs.push({...ref,equal});
        }
        const positive=row.refs.filter(r=>r.rel==='match');
        row.pass=(!positive.length || positive.some(r=>r.equal)) && !row.refs.some(r=>r.rel==='mismatch' && r.equal);
      }
      row.status=row.pass?'pass':'fail';
    } catch(e) {row.message=String(e.message).slice(0,500);row.status=e.kind||'error';}
    row.unexpected=row.status!==row.expected;
    row.ms=Date.now()-start;
  });
} finally {await browsers.close();await server.close();}
const report={selected:all.length,manifest:sha(JSON.stringify(all)),chrome,suite:'wpt-'+engine,commit:revision,wpt:cfg.commit,shard:a.shard,ms:Date.now()-start,
  total:results.length,passed:results.filter(r=>r.pass).length,unexpected:results.filter(r=>r.unexpected).length,results};
writeJson(path.join(a.out||at('results','wpt-'+start+'-'+process.pid),'results.json'),report);
console.log(JSON.stringify(report));
