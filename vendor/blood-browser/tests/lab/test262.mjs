#!/usr/bin/env node
// test262 with the lab's options and report, around tests/test262/run.py, which does the work.
//
//   tests/run test262 [PATH...] [--shard i/n] [--jobs n] [--out DIR]
//
// Every variant of every test counts, unsupported features and modules included (--full). A variant
// is the unit: most files run twice, sloppy and strict. The engine is the jsprobe program.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { args, at, commit, cores, exclusive, mkdir, readJson, REPO, run, writeFile, writeJson } from './util.mjs';

const a=args(), started=Date.now(), revision=commit();
const m=/^(\d+)\/(\d+)$/.exec(a.shard||'1/1');
if(!m || +m[1]<1 || +m[1]>+m[2]) throw Error('bad --shard: want i/n with 1 <= i <= n');
const out=path.resolve(a.out||at('results','test262-'+started+'-'+process.pid)), raw=mkdir(out)+'/raw.json';
const python=(argv,timeout)=>run('python3',argv,{cwd:REPO,timeout});

// One build serves every shard on this machine, as long as the engine's sources haven't changed.
await exclusive('test262',async()=>{
  const git=argv=>execFileSync('git',['-C',REPO,...argv],{encoding:'utf8',maxBuffer:1<<28});
  const sources=git(['log','-1','--format=%H','--','pkg','tests/test262','workspace.blood'])+git(['status','--porcelain','--','pkg','tests/test262']);
  const mark=REPO+'/out/jsprobe.built';
  if(fs.existsSync(REPO+'/out/jsprobe') && fs.existsSync(mark) && fs.readFileSync(mark,'utf8')===sources) return;
  const prepare=()=>python(['-c','import sys; sys.path.insert(0,"tests/test262"); import run; run.prepare()'],600000);
  let r=await prepare();
  // Seen once: a build that hung until its time limit, and took a minute the next time.
  if(r.code!==0) {console.error('preparing test262 failed, once more: '+r.stderr.trim().split('\n').at(-1)); r=await prepare();}
  if(r.code!==0) throw Error('cannot prepare test262: '+r.stderr.slice(-1500));
  writeFile(mark,sources);
});

// Exit 1 only says that some tests failed. A missing or partial report is a failed run.
const r=await python(['tests/test262/run.py','--no-build','--full','--shard',(+m[1]-1)+'/'+m[2],'--jobs',String(a.jobs||cores),'--report',raw,...a._],+(a.limit||3600)*1000);
if(r.timedOut || ![0,1].includes(r.code) || !fs.existsSync(raw)) throw Error('run.py ended with '+(r.timedOut?'a timeout':r.code)+': '+r.stderr.slice(-1500));
const {pin,directories,failures}=readJson(raw), all=directories['.'], n=(d,k)=>d[k]||0;
if(n(all,'skip') || n(all,'fail')!==failures.length) throw Error('inconsistent counts in '+raw);
const categories=Object.fromEntries(Object.entries(directories).filter(([d])=>d!=='.' && d.split('/').length<=2)
  .map(([d,c])=>[d,{total:n(c,'pass')+n(c,'fail'),passed:n(c,'pass')}]));
const report={suite:'test262',commit:revision,manifest:pin,shard:a.shard,ms:Date.now()-started,total:n(all,'pass')+n(all,'fail'),passed:n(all,'pass'),
  categories,failures:failures.map(([id,mode,message])=>({id,mode,message,status:/^timeout/.test(message)?'timeout':/^exit/.test(message)?'crash':'fail'}))};
writeJson(out+'/results.json',report);
console.error(out);
console.log(JSON.stringify(report));
