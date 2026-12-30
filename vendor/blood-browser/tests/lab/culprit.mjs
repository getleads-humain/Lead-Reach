#!/usr/bin/env node
// Which commit broke these WPT files? Bisects all of them at once.
//
//   tests/run culprit IDS GOOD..BAD [--minutes 9] [--jobs 6]
//
// IDS has one id per line, as `tests/run guard` and `report --lost FILE` write them. Walks the
// first-parent line from GOOD to BAD, so a result names the merge that brought the fault in; run it
// again on that merge's branch (GOOD^1..MERGE^2) to get closer. Every file has its own interval, and
// each step builds the commit that splits the most of them. Builds, in a worktree of their own under
// $BB_LAB/bisect, and answers are kept: after --minutes it stops, and the same command goes on.
import fs from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { args, at, mkdir, readJson, REPO, sha, writeFile, writeJson } from './util.mjs';

const a=args(), [file,range]=a._, [good,bad]=(range||'').split('..');
if(!file || !good || !bad) throw Error('tests/run culprit IDS GOOD..BAD');
const git=(argv,cwd=REPO)=>execFileSync('git',argv,{cwd,encoding:'utf8',maxBuffer:1<<28}).trim();
const ids=fs.readFileSync(file,'utf8').split('\n').filter(Boolean);
const line=[git(['rev-parse',good]),...git(['log','--first-parent','--reverse','--format=%H',good+'..'+bad]).split('\n').filter(Boolean)];
if(line.length<2) throw Error('no commits in '+range);
const until=Date.now()+60000*(+a.minutes||9), dir=mkdir(at('bisect')), tree=dir+'/tree', stateFile=dir+'/'+sha(ids.join()+line.join()).slice(0,12)+'.json';
const known=readJson(stateFile,{}), name=c=>git(['log','-1','--format=%h %s',c]).slice(0,100);

/** The commit's own release build, or null when it doesn't build. */
function build(commit) {
  const bin=dir+'/bin/'+commit.slice(0,12);
  if(fs.existsSync(bin)) return bin;
  if(fs.existsSync(bin+'.broken')) return null;
  if(!fs.existsSync(tree)) git(['worktree','add','-q','--detach',tree,commit]); else git(['checkout','-q','--detach',commit],tree);
  mkdir(dir+'/bin');
  spawnSync('blood',['pkg','fetch'],{cwd:tree,timeout:60000});
  const r=spawnSync('blood',['build','pkg/app','-o',bin+'.tmp'],{cwd:tree,timeout:400000,encoding:'utf8'});
  if(r.status!==0) {writeFile(bin+'.broken',(r.stdout+r.stderr).slice(-4000)); return null;}
  fs.renameSync(bin+'.tmp',bin);
  return bin;
}
function measure(commit,wanted) {
  const have=known[commit]??={}, todo=wanted.filter(id=>!(id in have));
  if(!todo.length) return true;
  const bin=build(commit);
  if(!bin) return false;
  writeFile(dir+'/ids',todo.join('\n'));
  const out=dir+'/out', go=()=>{fs.rmSync(out,{recursive:true,force:true}); return spawnSync(process.execPath,[REPO+'/tests/lab/wpt.mjs','--bin',bin,'--ids',dir+'/ids','--jobs',String(a.jobs||6),'--harness-jobs','12','--out',out],{stdio:['ignore','ignore','pipe'],encoding:'utf8',timeout:400000});};
  let r=go();
  if(r.status!==0) r=go();
  if(r.status!==0) throw Error('the WPT run failed at '+name(commit)+': '+r.stderr.slice(-1500));
  for(const x of readJson(out+'/results.json').results) have[x.id]=x.pass;
  writeJson(stateFile,known);
  return true;
}

const broken=new Set(), intervals=new Map(ids.map(id=>[id,[0,line.length-1]]));
// Trust neither end: a file that fails at GOOD or passes at BAD has nothing to bisect.
for(const end of [0,line.length-1]) if(!measure(line[end],ids)) throw Error('an end of the range does not build: '+name(line[end]));
const odd={good:[],bad:[]};
for(const id of ids) {
  if(!known[line[0]][id]) {odd.good.push(id); intervals.delete(id);}
  else if(known[line.at(-1)][id]) {odd.bad.push(id); intervals.delete(id);}
}
for(;;) {
  for(const [id,iv] of intervals) for(let i=iv[0]+1;i<iv[1];i++) {
    const p=known[line[i]]?.[id];
    if(p===true) iv[0]=i; else if(p===false) {iv[1]=i; break;}
  }
  const open=[...intervals].filter(([,[lo,hi]])=>{for(let i=lo+1;i<hi;i++) if(!broken.has(i)) return true;});
  if(!open.length || Date.now()>until) {if(open.length) console.log(open.length+' files still open: run the same command again'); break;}
  // The commit nearest the middle of most intervals.
  const score=new Map();
  for(const [,[lo,hi]] of open) for(let i=lo+1;i<hi;i++) if(!broken.has(i)) score.set(i,(score.get(i)||0)+Math.min(i-lo,hi-i)/(hi-lo));
  const pick=[...score].sort((x,y)=>y[1]-x[1])[0][0];
  if(!measure(line[pick],open.filter(([,[lo,hi]])=>pick>lo && pick<hi).map(([id])=>id))) broken.add(pick);
  console.error('tested '+name(line[pick]));
}
// The first commit of a branch isn't guilty of what its branch point already failed: then GOOD had
// something the branch never saw, and the merge lost it. Ask the commit's own parent.
const absent=new Set(), first=[...intervals].filter(([,[lo,hi]])=>lo===0 && hi===1).map(([id])=>id);
const parent=first.length?git(['log','-1','--format=%P',line[1]]).split(' ')[0]:line[0];
if(parent!==line[0] && Date.now()<until && measure(parent,first)) for(const id of first) if(known[parent][id]===false) absent.add(id);
const found=new Map();
for(const [id,[lo,hi]] of intervals) {const k=absent.has(id)?'not in this branch: it began at '+name(parent)+', which fails too. '+name(line[0])+' has what the merge lost':lo+1===hi?name(line[hi]):'between '+name(line[lo])+' and '+name(line[hi]); if(!found.has(k)) found.set(k,[]); found.get(k).push(id);}
for(const [k,v] of [...found].sort((x,y)=>y[1].length-x[1].length)) console.log('\n'+v.length+'  '+k+'\n    '+v.slice(0,+a.top||12).join('\n    '));
if(odd.good.length) console.log('\nfail at the good end too: '+odd.good.length+'\n    '+odd.good.slice(0,8).join('\n    '));
if(odd.bad.length) console.log('\npass at the bad end: '+odd.bad.length+'\n    '+odd.bad.slice(0,8).join('\n    '));
writeJson(dir+'/found.json',Object.fromEntries(found));
