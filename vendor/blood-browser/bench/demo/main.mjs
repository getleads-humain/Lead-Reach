// The benchmark clients and HTTP server are unmodified upstream programs.
// Their processes are outside the browser cgroups.
import fs from 'node:fs';
import os from 'node:os';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {bins,flags,cache} from '../browsers.mjs';
import {sleep,sha} from '../../tests/lab/util.mjs';
import {drain,Meter,launch,ticks,utilization} from '../meter.mjs';
import {verdict,table,order} from './report.mjs';

const cwd=fs.readFileSync(cache+'/demo-root','utf8').trim();
const [demo,site]=fs.readFileSync(cwd+'/revisions','utf8').trim().split('\n');
const out=process.env.BB_RESULT_DIR;
const smoke=process.argv[2]==='--smoke';
import {engines} from './report.mjs';
const all={blood:process.env.BB_BIN||bins.blood,shell:bins.shell,chrome:'/opt/google/chrome/chrome'};
const browser=Object.fromEntries(engines.map(n=>[n,all[n]]));
// Chrome gets the same flags as the headless shell, but a window: it must never run headless here.
const headed=flags.filter(f=>!f.startsWith('--headless'));
const local='http://127.0.0.1:1234';
const commands=Object.fromEntries(Object.entries({
  blood:[all.blood,'--remote-debugging-port=9222','about:blank'],
  shell:[all.shell,...flags,'--remote-debugging-port=9222','--user-data-dir=$profile','about:blank'],
  chrome:[all.chrome,...headed,'--remote-debugging-port=9222','--user-data-dir=$profile','about:blank']
}).filter(([n])=>engines.includes(n)));
if(engines.includes('chrome')&&!process.env.DISPLAY) throw Error('Chrome needs a display: run it through bench/demo.sh');
const exec=(...args)=>execFileSync(args.shift(),args,{encoding:'utf8',timeout:12000}).trim();
const meta={date:new Date().toISOString(),commit:exec('git','rev-parse','HEAD'),dirty:!!exec('git','status','--porcelain'),
  demo,site,cpu:os.cpus()[0].model,cores:os.availableParallelism(),kernel:os.release(),load:os.loadavg(),
  engines,display:process.env.DISPLAY?exec('sh','-c','Xvfb -version 2>&1 | head -1'):null,
  versions:[...engines.map(n=>exec(browser[n],'--version')),
    process.version,'puppeteer-core '+JSON.parse(fs.readFileSync(cwd+'/node_modules/puppeteer-core/package.json')).version,
    exec('go','version',cwd+'/crawler-bin').split(': ').at(-1)],
  binaries:Object.fromEntries(Object.entries(browser).map(([k,f])=>[k,sha(fs.readFileSync(f))])),
  flags:Object.fromEntries(Object.entries(commands).map(([k,cmd])=>[k,cmd.slice(1)])),
  smoke,tasks:smoke?[['automation',3],['crawl',12]]:[['automation',3],['automation',100],['crawl',933]]};
engines.forEach((n,i)=>{if(n!=='blood'&&!meta.versions[i].includes('151.0.7922.108')) throw Error('version '+meta.versions[i]);});
const rows=[];
const log=v=>fs.appendFileSync(out+'/raw.jsonl',JSON.stringify(v)+'\n');
log(meta);
const server=spawn('./serve-bin',['-serve'],{cwd,stdio:'ignore'});
const meter=new Meter();
async function ready(base){
  for(let i=0;i<300;i++){
    try {const res=await fetch(base,{signal:AbortSignal.timeout(1000)});if(res.ok) return await res.text();}catch {}
    await sleep(30);
  }
  throw Error('server not ready');
}
async function trial(name,kind,count,profile){
  const proc=launch(name,commands[name].map(x=>x.replace('$profile',profile)));
  proc.stderr.resume();
  const version=JSON.parse(await ready('http://127.0.0.1:9222/json/version'));
  // A headless Chrome says so in its user agent. Chrome here must have its window.
  const agent=version['User-Agent']||'';
  if(name==='chrome'&&!/ Chrome\//.test(agent)||name==='chrome'&&/Headless/.test(agent)) throw Error('chrome is not headed: '+agent);
  if(name==='shell'&&!/HeadlessChrome\//.test(agent)) throw Error('shell is not headless: '+agent);
  const address=version.webSocketDebuggerUrl||'ws://127.0.0.1:9222';
  const client=kind==='automation'?[process.execPath,'puppeteer/cdp.js']:
    ['./crawler-bin','--pool','1','--cdp',address,...(smoke?['--limit',String(count)]:[]),local+'/amiibo/'];
  const {stats,value}=await meter.measure(name,count,async()=>{
    const child=spawn(client[0],client.slice(1),{cwd,env:{...process.env,RUNS:String(count),BROWSER_ADDRESS:address,BASE_URL:local},
      stdio:['ignore','pipe','pipe'],timeout:smoke?50000:180000,killSignal:'SIGKILL'});
    let stdout='',stderr='';
    child.stdout.on('data',d=>stdout+=d);
    child.stderr.on('data',d=>stderr+=d);
    const [code]=await once(child,'close');
    return {code,stdout,stderr};
  });
  const result=verdict(kind,count,value.code,value.stdout,value.stderr);
  if(!result.ok) fs.writeFileSync(out+'/'+kind+'-'+name+'-'+rows.length+'.txt',value.stderr.slice(-1800));
  return {...result,...stats,...(name==='chrome'&&{agent})};
}
const sample=async ms=>{const a=ticks();await sleep(ms);return utilization(a);};
try {
  await ready(local+'/campfire-commerce/');
  for(const [kind,count] of meta.tasks) for(let round=0;round<(smoke?1:3);round++){
    for(const name of order(round)){
      const profile=fs.mkdtempSync(os.tmpdir()+'/public-');
      let before=await sample(smoke?100:2000);
      // Wait *before* launching a trial if the host is currently busy.
      // Never replace a measured round after a failed assertion or steal.
      for(let i=0;!smoke&&i<5&&(before.steal>.01||before.busy>.15);i++)
        before=await sample(2000);
      const start=ticks();
      let result;
      try {
        if(!smoke&&(before.steal>.01||before.busy>.15)) result={ok:false,reason:'busy'};
        else result=await trial(name,kind,count,profile);
      } catch(e) {result={ok:false,reason:e.message.slice(0,160)};}
      finally {await drain(name);fs.rmSync(profile,{recursive:true,force:true,maxRetries:4});}
      const during=result.reason==='busy'?null:utilization(start);
      const after=await sample(smoke?100:2000);
      const discard=smoke||meta.dirty||[before,during,after].some(x=>!x||!Number.isFinite(x.steal)||x.steal>.01);
      const row={kind,count,name,round,before,during,after,ok:result.ok,discard,
        ...(!discard&&result.ok?result:{reason:result.reason||(!result.ok?'client failed':'discard'),urls:result.urls,visits:result.visits,runs:result.runs})};
      log(row);rows.push(row);
      console.log(kind,count,name,round,result.ok?'passed':'FAILED',discard?'discard':'');
      fs.writeFileSync(out+'/results.md',table(meta,rows));
    }
  }
  log({end:new Date().toISOString(),load:os.loadavg()});
  if(rows.some(r=>!r.ok||!smoke&&r.discard)) process.exitCode=3;
} finally {
  server.kill('SIGKILL');
  await meter.sampler.terminate();
}
