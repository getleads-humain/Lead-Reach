import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {args, mkdir, pool, readJson, writeJson, run, sha, quantile, fontHash} from '../lab/util.mjs';
import {visual,textSimilarity} from '../lab/score.mjs';
import {root,launch,visit,init} from './chrome.mjs';
import {CHROME} from '../lab/cdp.mjs';

const body = `(() => {
  const values=[];
  if(document.body) {
    const it=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
    while(it.nextNode()){
      const n=it.currentNode;
      if(!n.parentElement.closest('script,style,noscript,template')) values.push(n.data);
    }
  }
  return values.join(" ");
})()`;
const norm = t=>t.normalize('NFC').trim().replace(/\s+/gu,' ');
const type = e=>e.match(/\b\w*Error\b/)?.[0]||e.split('\n')[0];
export function extra(ref,got) {
  const left=ref.map(type);
  return got.filter(e=>{
    const i=left.indexOf(type(e));
    if(i===-1) return true;
    left.splice(i,1);
    return false;
  });
}
async function reference(browser,dir,a) {
  const table=new Map(a.resources.map(r=>[r.url,r]));
  const missing=[];
  await visit(browser,a.url,(key,kind)=>{
    const r=table.get(key);
    if(!r) { missing.push(kind); return; }
    return {...r,data:fs.readFileSync(root+'/bytes/'+r.body)};
  },10000,async (p,{loaded,settled,errors},start)=>{
    const text=await p.eval(body);
    const {data}=await p.send('Page.captureScreenshot',{format:'png'});
    const ms=Math.round(performance.now()-start);
    const {processInfo}=await browser.conn.send('SystemInfo.getProcessInfo');
    let rss=0;
    for(const {id} of processInfo) {
      try {rss+=Number(fs.readFileSync('/proc/'+id+'/status','utf8').match(/^VmRSS:\s+(\d+)/m)[1]);} catch {}
    }
    fs.writeFileSync(dir+'/ref.png',Buffer.from(data,'base64'));
    writeJson(dir+'/ref.json',{loaded,settled,text,errors,missing,ms,rss,chrome:browser.version});
  });
}
// Reference keys are shared across builds. Only the candidate cache depends on the executable.
// Recheck PATH and file identity at each site and after each run, but hash unchanged bytes once.
let cachedBinary;
const sameBuild=(a,b)=>a.dev===b.dev && a.ino===b.ino && a.size===b.size &&
  a.mtimeNs===b.mtimeNs && a.ctimeNs===b.ctimeNs;
function binaryHash(bin) {
  const paths=bin.includes('/')?[bin]:(process.env.PATH||'').split(path.delimiter).map(dir=>path.join(dir,bin));
  for(const file of paths) {
    try {
      fs.accessSync(file,fs.constants.X_OK);
      const stat=fs.statSync(file,{bigint:true});
      if(!stat.isFile()) continue;
      if(cachedBinary?.file===file && sameBuild(cachedBinary.stat,stat)) return cachedBinary.digest;
      try {
        const digest=sha(fs.readFileSync(file));
        if(!sameBuild(stat,fs.statSync(file,{bigint:true}))) return null;
        cachedBinary={file,stat,digest};
        return digest;
      } catch { return null; }
    } catch { /* An unknown build cannot reuse a prior result. */ }
  }
  return null;
}

async function candidate(bin,dir,entry,refdir,budget) {
  const png=dir+'/got.png';
  fs.rmSync(png,{force:true});
  const r=await run('/usr/bin/time',['-f','%M','-o',dir+'/rss','prlimit','--as=4294967296','--',bin,root,entry,png,...(budget?[String(budget)]:[])],{timeout:budget?budget+5000:15000});
  if(r.timedOut || r.code!==0) return {timeout:r.timedOut,failure:r.timedOut?'process timeout':'exit '+r.code+' '+r.stderr.slice(0,600),ms:Math.round(r.ms)};
  const got=JSON.parse(r.stdout);
  writeJson(dir+'/got.json',got);
  const soft=got.notes.includes('page did not settle');
  const ref=readJson(refdir+'/ref.json');
  if(ref.failure) return {soft,chromeTimeout:ref.timeout,referenceFailure:ref.failure,ms:Math.round(r.ms),
    rss:+fs.readFileSync(dir+'/rss','utf8'),errors:got.errors.length,failure:got.failure,timeout:got.timeout};
  const diff=fs.existsSync(png)?visual(fs.readFileSync(refdir+'/ref.png'),fs.readFileSync(png)):{};
  const x=norm(ref.text), y=norm(got.text);
  const errors=extra(ref.errors,got.errors);
  return {...diff,soft,timeout:got.timeout,failure:got.failure,ms:Math.round(r.ms),rss:+fs.readFileSync(dir+'/rss','utf8'),
    chromeMs:ref.ms,chromeRss:ref.rss,chromeTimeout:!ref.loaded||!ref.settled,
    chromeErrors:ref.errors.length,errors:got.errors.length,extra:errors.length,first:errors[0]?.slice(0,300),
    ref:x.length,got:y.length,equal:x===y,dice:textSimilarity(x,y),missing:got.missing.length};
}
export function summary(rows) {
  const count=f=>rows.filter(f).length;
  const median=k=>quantile(rows.filter(x=>x[k]!=null).map(x=>x[k]),.5);
  const ok=r=>!r.failure&&!r.soft&&!r.chromeTimeout&&!r.referenceFailure;
  return {total:rows.length,images:count(r=>r.visual!=null),equal:count(r=>ok(r)&&r.equal),similar:count(r=>ok(r)&&r.dice>=.99),
    visual:count(r=>ok(r)&&!r.size&&r.visual>=.99),shell:count(r=>r.ref>=100&&r.got<r.ref*.1),
    errors:count(r=>r.errors),extra:count(r=>r.extra),timeout:count(r=>r.timeout),soft:count(r=>r.soft),failed:count(r=>r.failure&&!r.timeout),
    referenceFailed:count(r=>r.referenceFailure),chromeTimeout:count(r=>r.chromeTimeout),chromeErrors:count(r=>r.chromeErrors),
    ms:median('ms'),rss:median('rss'),chromeMs:median('chromeMs'),chromeRss:median('chromeRss'),agreement:median('visual')};
}
if(process.argv[1]===new URL(import.meta.url).pathname) {
  process.umask(0o077);
  const opt=args(undefined,['reuse','refs']);
  if(!opt.refs&&(!opt.bin||!opt.out)) throw Error('supply --refs or --bin BINARY --out NAME');
  const budget=Number(opt.deadline||0);
  if(!Number.isInteger(budget)||budget<0||budget>120000) throw Error('bad --deadline');
  const fonts=execFileSync('find',['/usr/share/fonts','/usr/local/share/fonts','-type','f'],{encoding:'utf8'}).split('\n')
    .filter(x=>/\.(ttf|otf|ttc|otc|woff2?)$/i.test(x)).sort();
  // The shared driver controls launch flags (notably LCD rendering).
  const version=[fontHash(),execFileSync(CHROME,['--version'],{encoding:'utf8'}).trim(),
    ...['../lab/cdp.mjs','./chrome.mjs'].map(p=>sha(fs.readFileSync(new URL(p,import.meta.url))))];
  const rows=[], start=performance.now(), browsers=[];
  let made=0;
  const hosts=fs.readdirSync(root+'/pages').filter(id=>(!opt.only||id.includes(opt.only))&&id!==opt.exclude).sort();
  const out=mkdir(root+'/'+(opt.out||'references'));
  try {
    await pool(hosts,+opt.jobs||3,async (id,i,slot)=>{
      const a=readJson(root+'/pages/'+id+'/index.json',null);
      if(!a?.document) return;
      const key=sha(JSON.stringify([a,init,version,body])).slice(0,16);
      const refdir=mkdir(root+'/refs/'+id+'-'+key);
      const entry=refdir+'/manifest.json';
      writeJson(entry,{url:new URL(a.url).href,fonts,init,resources:a.resources.map(({kind,...e})=>e)});
      if(!fs.existsSync(refdir+'/ref.json')) {
        const b=browsers[slot]??=await launch();
        try {await reference(b,refdir,a); made++;}
        catch(e){
          await b.close(); browsers[slot]=null;
          console.error('reference failed',id,e.message);
          writeJson(refdir+'/ref.json',{failure:e.message,timeout:/timeout/i.test(e.message)});
        }
      }
      if(opt.refs) {
        const ref=readJson(refdir+'/ref.json');
        rows.push({id,key,failure:ref.failure,settled:ref.settled}); return;
      }
      const dir=mkdir(out+'/'+id);
      const binary=binaryHash(opt.bin);
      let result=opt.reuse&&readJson(dir+'/result.json',null);
      if(!result||!binary||result.binary!==binary||result.key!==key||(result.budget||0)!==budget) {
        try {
          result={id,key,budget,binary,...await candidate(opt.bin,dir,entry,refdir,budget)};
          if(binary && binaryHash(opt.bin)!==binary) result.binary=null;
        }
        catch(e) {result={id,key,failure:String(e)};}
        writeJson(dir+'/result.json',result);
      }
      rows.push(result);
      console.error(id,result.failure?.slice(0,50)||[result.ref,result.got,result.extra,result.visual?.toFixed(3)].join(' '));
    });
  } finally {await Promise.all(browsers.map(b=>b?.close()));}
  const elapsed=Math.round(performance.now()-start);
  rows.sort((a,b)=>a.id.localeCompare(b.id));
  writeJson(out+'/results.json',rows);
  if(opt.refs) console.log({elapsed,total:rows.length,made,settled:rows.filter(r=>r.settled).length,failed:rows.filter(r=>r.failure).length});
  else console.log({elapsed,...summary(rows)});
}
