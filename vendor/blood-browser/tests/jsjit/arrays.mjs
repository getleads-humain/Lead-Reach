// Compile guards under ordinary calls, then invalidate them at the same sites.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
const exe=process.argv[2];
function run(n) {
  "use strict";
  const values=Array.from({length:n},(_,i)=>i-70);
  const a=values.slice(), observed=[];
  let hits=0, bump, escaped;
  function mapped(by){
    const b=a.map(x=>x+by);
    let s=0; for(let i=0;i<n;++i)s+=b[i]; return s;
  }
  function exposed(by){
    const b=a.map(x=>x+by); escaped=()=>b;
    let s=0; for(let i=0;i<n;++i)s+=b[i]; return s;
  }
  function kept(min){
    const b=a.filter(x=>x>min);
    let s=0; for(let i=0;i<b.length;++i)s+=b[i]; return s;
  }
  function each(xs,by){
    let s=0; bump=()=>s+=87;
    try{xs.forEach(x=>{s+=x+by})}catch(e){return [e.message,s]}
    return s;
  }
  function walk(xs,by){
    let s=0;
    for(var item of xs)s+=item+by;
    return [s,item];
  }
  for(const k of [1,2,-3,2147483647,-2147483648,4,0,9]){
    observed.push(mapped(k),exposed(k),escaped()[2],kept(k),each(a,k),walk(a,k));
  }
  const retained=[];
  a.constructor={[Symbol.species]:class Result extends Array{
    constructor(length){super(length);retained.push(this)}
  }};
  observed.push(mapped(1),kept(-100),retained.map(b=>[b.length,b[7]]));
  delete a.constructor;
  const desc=Object.getOwnPropertyDescriptor(Array,Symbol.species);
  try{
    Object.defineProperty(Array,Symbol.species,{get(){hits++;a[8]+=7;return Array},configurable:true});
    observed.push(mapped(3),kept(0),hits);
  }finally{Object.defineProperty(Array,Symbol.species,desc)}
  Object.defineProperty(a,n-8,{get(){hits++;a[n-2]=831;return 74}});
  delete a[7];
  Object.setPrototypeOf(a,Object.create(Array.prototype,{7:{get(){hits++;return 13}}}));
  observed.push(mapped(4),kept(5),walk(a,2),each(a,5),hits);
  Object.defineProperty(a,n-5,{get(){bump();throw new Error('tail')}});
  observed.push(each(a,1));
  const it=values.values();
  observed.push(walk({[Symbol.iterator](){return it}},5),it.next().done);
  const custom=values.values();
  observed.push(walk({[Symbol.iterator](){return {next(){hits++;return custom.next()}}}},7),hits);
  const b=values.slice(),rows=b.map(key=>({key}));
  function write(by) {
    for(let i=0;i<n;i++)b[i]=values[i]+by;
    for(let i=0;i<n;i++)rows[i].key=values[i]+by;
    return [b[n-2],rows[n-2].key];
  }
  observed.push(write(3),write(-3));
  Object.defineProperty(b,n-3,{set(v){values[n-2]=v;hits++}});
  Object.defineProperty(rows[n-3],"key",{set(v){hits++;rows[n-2].key=-28}});
  observed.push(write(4),hits);
  Object.defineProperty(b,n-6,{writable:false});
  try{write(11)}catch(e){observed.push(e.name,b[n-7],b[n-5])}
  let plus=(x,y)=>x+y;
  function call(by){let s=0;for(let i=0;i<n;i++)s+=plus.call(null,values[i],by);return s}
  observed.push(call(1),call(-3));
  Object.defineProperty(plus,'call',{get(){hits++;return function(_,x,y){return x-y}}});
  observed.push(call(9),hits);
  const numbers=values.map(Math.abs);
  function checked(x,y){if(x<0){hits++;return -x}return x+y}
  function guarded(s){let t=0;for(let i=0;i<n;i++)t+=checked(numbers[i],s);return t}
  observed.push(guarded(6),guarded(1));
  numbers[n-3]=-99;
  observed.push(guarded(8),hits);
  const flags=values.map((p,i)=>({p,ok:i%2===0}));
  function select(k){let s=0;for(let i=0;i<flags.length;i++)if(flags[i].ok)s+=flags[i].p+k;return s}
  observed.push(select(0),select(4));
  Object.defineProperty(flags[n-2],'ok',{get(){hits++;return true}});
  Object.defineProperty(flags[n-2],'p',{get(){hits++;return -19}});
  observed.push(select(3),hits);
  const names=values.map((p,i)=>i%2?'High':'Road');
  function count(k){let s=0;for(let i=0;i<n;++i)if(names[i].toLowerCase().startsWith('r'))s+=i+k;return s}
  observed.push(count(3),count(4));
  names[n-7]='Résumé';names[n-2]='Ωmega';
  const lower=String.prototype.toLowerCase;
  try {
    String.prototype.toLowerCase=function(){hits++;return 'rover'};
    observed.push(count(3),hits);
  } finally {String.prototype.toLowerCase=lower}
  observed.push(count(0));
  const parts=['','a','b','é',''];
  for(const sep of ['a','é','Ω','::','']){
    const t=parts.join(sep);
    observed.push(t,t.split(sep),t.split(sep,2));
  }
  function compare(a,b){return a.p-b.p||a.i-b.i}
  const pairs=values.map((p,i)=>({p:p%17,i}));
  for(let turn=0;turn<3;turn++){
    if(turn===2)Object.defineProperty(pairs[3],'p',{get(){return -91}});
    observed.push(pairs.slice().sort(compare).slice(0,12).map(v=>v.i))
  }
  return JSON.stringify(observed);
}

for(const mode of ['0','auto']){
  const env={...process.env};
  if(mode==='auto')delete env.BLOOD_JS_JIT;else env.BLOOD_JS_JIT=mode;
  for(const n of [33,257,1027,4096]){
    const p=spawnSync(exe,['eval','--html','<!doctype html>','--timings','--script','('+run+')('+n+')'],
                      {env,encoding:'utf8',timeout:15000});
    assert.equal(p.status,0,p.stderr||p.stdout);
    const out=JSON.parse(p.stdout);
    assert.deepEqual(out.notes,[]);
    assert.equal(out.data,run(n));
    if(mode==='auto'&&n>33&&process.argv.includes('--require-native')){
      assert(out.timings['js local folds #n']>0);
      assert(out.timings['js elided arrays #n']>0);
    }
  }
}
console.log('array escape, iterator state, writes and guard invalidation passed');
