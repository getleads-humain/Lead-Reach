#!/usr/bin/env node
// Has this build lost anything? For whoever merges, before each push.
//
//   tests/run guard --bin BIN [--base REV] [--jobs n] [--out DIR]     exit 0: nothing lost, 1: lost, 2: can't tell
//   tests/run guard --bin BIN --drop FILE --why "..."                 stop guarding these files, with the reason
//   tests/run guard --make RESULTS... --add                           add what passes in all these runs (the test lab does this)
//
// guard.txt lists web-platform-tests files that pass every time: that is the whole baseline. One that
// fails is tried twice more with little beside it. What still fails must also pass in Chrome to count,
// so becoming more like Chrome is never a loss. With --base, it also runs on a build of REV
// (origin/main, say), and what fails there too isn't this build's fault.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { args, at, commit, cores, LAB, mkdir, readJson, REPO, sha, writeFile } from './util.mjs';
import { checkBinary } from './engine.mjs';
import { open } from './report.mjs';

const a=args(undefined,['add']), LIST=LAB+'/guard.txt', DROPPED=LAB+'/guard-dropped.txt';
const lines=f=>fs.existsSync(f)?fs.readFileSync(f,'utf8').split('\n').filter(l=>l && !l.startsWith('#')):[];
const fail=m=>{console.error(m); process.exit(2);};

async function check() {
  try {checkBinary(a);} catch(e) {fail(e.message);}
  const out=path.resolve(a.out||at('guard')), ids=lines(LIST), t0=Date.now();
  fs.rmSync(out,{recursive:true,force:true});
  mkdir(out);
  // The first run of a machine fetches the suite and installs its host names, once.
  let left=ids, rows=new Map();
  for(const round of [0,1,2]) {
    const seen=await run(a.bin,left,out+'/run'+round,round>0);
    for(const r of seen) rows.set(r.id,r);
    const next=seen.filter(r=>!r.pass).map(r=>r.id);
    // More than a flake or two in a hundred: running them again would only take time.
    if(!next.length || (round===0 && next.length>ids.length/10)) {left=next; break;}
    left=next;
  }
  const took=()=>Math.round((Date.now()-t0)/1000)+' s';
  if(!left.length) {console.log('guard: nothing lost, '+ids.length+' files pass, '+took()); return;}
  const chrome=new Map((await run('chrome',left,out+'/chrome',true)).map(r=>[r.id,r.pass])), alike=left.filter(id=>!chrome.get(id));
  left=left.filter(id=>chrome.get(id));
  if(alike.length) console.log('guard: '+alike.length+' files now fail as they do in Chrome, not counted. Take them off the list with --drop '+out+'/alike.txt --why "Chrome fails them too":\n  '+alike.slice(0,10).join('\n  ')+(alike.length>10?'\n  ...':''));
  writeFile(out+'/alike.txt',alike.join('\n')+'\n');
  let old=[];
  if(a.base && left.length) {
    const bin=baseBuild(git(['rev-parse',a.base]));
    const at=new Map((await run(bin,left,out+'/base',true)).map(r=>[r.id,r.pass]));
    old=left.filter(id=>!at.get(id));
    left=left.filter(id=>at.get(id));
  }
  if(old.length) console.log('guard: '+old.length+' files already fail at '+a.base+', not counted:\n  '+old.slice(0,10).join('\n  ')+(old.length>10?'\n  ...':''));
  if(!left.length) {console.log('guard: nothing lost by this build, '+took()); return;}
  const lost=out+'/lost.txt';
  writeFile(lost,left.join('\n')+'\n');
  console.log('guard: LOST '+left.length+' of '+ids.length+' files, '+took());
  for(const id of left.slice(0,+(a.top||25))) console.log('  '+id+'  '+why(rows.get(id)));
  if(left.length>+(a.top||25)) console.log('  ... all in '+lost);
  console.log('\nWhich merge did it:   tests/run culprit '+lost+' '+(a.base||'origin/main')+'..HEAD\nIf the loss is right:  tests/run guard --bin '+a.bin+' --drop '+lost+' --why "..."');
  process.exitCode=1;
}
const git=argv=>execFileSync('git',argv,{cwd:REPO,encoding:'utf8',maxBuffer:1<<28}).trim();
const why=r=>r.pixels?r.pixels+' pixels differ':String(r.failures?.[0]?.message||r.message||r.status).split('\n')[0].slice(0,110);

/** All rows for `ids`, from `few` pages at a time or from as many processes as the machine feeds. */
async function run(bin,ids,out,few) {
  const parts=few || ids.length<500?1:+(a.procs||Math.max(1,Math.round(cores/6))), jobs=few?Math.min(4,cores>>1):Math.max(2,Math.ceil(cores/parts));
  const rows=(await Promise.all(Array.from({length:parts},(_,k)=>new Promise(ok=>{
    const mine=ids.filter((_,i)=>i%parts===k), dir=out+'.'+k;
    writeFile(dir+'.ids',mine.join('\n'));
    const c=spawn(process.execPath,[LAB+'/wpt.mjs',...(bin==='chrome'?['--engine','chrome']:['--bin',bin]),'--ids',dir+'.ids','--jobs',String(jobs),'--harness-jobs',String(bin==='chrome' || few?jobs:jobs*3),'--out',dir],{stdio:['ignore','ignore','pipe']});
    let err=''; c.stderr.on('data',d=>{err=(err+d).slice(-3000);});
    c.on('close',code=>{
      if(code!==0) fail('guard: the run itself failed, which says nothing about the build:\n'+err);
      ok(readJson(dir+'/results.json').results);
    });
  })))).flat();
  if(rows.length!==ids.length) {
    const have=new Set(rows.map(r=>r.id));
    fail('guard: files in guard.txt that the suite no longer selects: '+ids.filter(i=>!have.has(i)).slice(0,5).join(', '));
  }
  return rows;
}
/** Shares culprit's worktree and builds, so the same base is built once. */
function baseBuild(rev) {
  const dir=mkdir(at('bisect/bin')), tree=at('bisect/tree'), bin=dir+'/'+rev.slice(0,12);
  if(fs.existsSync(bin)) return bin;
  if(!fs.existsSync(tree)) git(['worktree','add','-q','--detach',tree,rev]); else execFileSync('git',['checkout','-q','--detach',rev],{cwd:tree});
  spawnSync('blood',['pkg','fetch'],{cwd:tree,timeout:60000});
  const r=spawnSync('blood',['build','pkg/app','-o',bin+'.tmp'],{cwd:tree,timeout:600000,encoding:'utf8'});
  if(r.status!==0) fail('guard: the base '+a.base+' does not build:\n'+(r.stdout+r.stderr).slice(-1500));
  fs.renameSync(bin+'.tmp',bin);
  return bin;
}

function drop() {
  if(!a.why || a.why===true) fail('say why: --why "..."');
  const gone=new Set(lines(a.drop)), keep=lines(LIST).filter(id=>!gone.has(id)), n=lines(LIST).length-keep.length;
  save(keep);
  fs.appendFileSync(DROPPED,'# '+new Date().toISOString().slice(0,16)+' at '+commit()+': '+a.why+'\n'+[...gone].join('\n')+'\n');
  console.log('guard: '+n+' files dropped, '+keep.length+' still guarded. Commit guard.txt and guard-dropped.txt with the merge.');
}
function save(ids) {
  writeFile(LIST,'# Web-platform-tests files that must pass before a push: tests/run guard. Chosen by --make, changed by --drop.\n'+[...ids].sort().join('\n')+'\n');
}

/**
 * Files that pass in every run given, a blank picture proving nothing. Slow ones are left out, and
 * --share keeps that part of the rest, the same ones each time, evenly by area.
 */
function make() {
  const runs=[a.make,...a._].map(f=>new Map(open([f]).rows.map(r=>[r.id,r]))), dropped=new Set(lines(DROPPED)), share=+(a.share||1);
  const ids=[...runs[0].keys()].filter(id=>runs.every(m=>m.get(id)?.pass && !m.get(id).blank && !m.get(id).retried && m.get(id).ms<+(a.slow||1500))
    && !dropped.has(id) && parseInt(sha(id).slice(0,8),16)/2**32<share);
  // --add keeps what is listed, also what fails now: a loss doesn't stop being one by getting old.
  const all=a.add?[...new Set([...lines(LIST),...ids])]:ids;
  save(all);
  console.log(all.length+' files guarded'+(a.add?', '+(all.length-ids.length)+' of them not passing every time in these runs':''));
}

if(a.make) make(); else if(a.drop) drop(); else await check();
