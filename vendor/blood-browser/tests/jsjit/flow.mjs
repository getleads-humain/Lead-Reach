// Run actual CLI user jobs. Native probes are kept separate from helpers
// that might accidentally heat a different tier. No switch for automatic.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
const exe=process.argv[2], requireNative=process.argv.includes('--require-native');
assert(exe);
function exercise(f,n,pad=0){
  // More than 255 functions before a chain forces the other closure
  // encoding. No runtime work by those functions may affect counters.
  const source='const unused=['+'()=>1,'.repeat(pad)+'];('+f.toString()+')('+n+')',want=f(n);
  for(const on of [false,true]){
    const env={...process.env};
    if(on)delete env.BLOOD_JS_JIT;else env.BLOOD_JS_JIT='0';
    const p=spawnSync(exe,['eval','--html','<!doctype html>','--timings','--script',source],{encoding:'utf8',env,timeout:20000,maxBuffer:16000000});
    assert.equal(p.status,0,p.stderr||p.signal);
    const out=JSON.parse(p.stdout);
    assert.deepEqual(out.notes,[]);
    assert.equal(out.data,want,f.name+' '+n+' '+on);
    if(!on)assert.equal(out.timings['js native iterations #n']||0,0);
    if(on&&requireNative){
      if(f===arrays || f===loops)assert(out.timings['js native iterations #n']>=n-66,f.name+' did not execute generated code');
      // Variable RHS XOR is native-only. Literal XOR permits local
      // materialization after promotion. Require the two paths separately.
      if(f===arrays && n===89)assert(out.timings['js native iterations #n']>n*8);
      if(f===columnArrays){
        assert(out.timings['js native iterations #n']>=n);
        if(n<=320)assert(out.timings['js local folds #n']>n*8);
        else assert(out.timings['js native iterations #n']>n*8);
      }
      if(f===strings)assert(out.timings['js fused predicates #n']>0);
    }
  }
}

function arrays(n){
  "use strict";
  const a=Array.from({length:n},(_,i)=>i);
  function run(delta) {
    return a.map(x=>x+delta).filter(x=>x%3!==1).map(x=>x<19?19:x)
      .map(x=>(x*9+2)/4|0).map(x=>x^(x>>2));
  }
  const r=[];
  for(let turn=0;turn<16;turn++)r.push(run(turn));
  r[0][0]=42;
  return JSON.stringify(r);
}
function columnArrays(n){
  "use strict";
  const a=Array.from({length:n},(_,i)=>i);
  function run(delta) {
    return a.map(x=>x+delta).filter(x=>x%3!==1).map(x=>x<19?19:x)
      .map(x=>(x*9+2)/4|0).map(x=>x^31);
  }
  const r=[];
  for(let turn=0;turn<16;turn++)r.push(run(turn));
  r[0][0]=42;
  return JSON.stringify(r);
}
function loops(n){
  "use strict";
  const a=Array.from({length:n},(_,i)=>i+1);
  function f(q){
    let h=q;
    for(let i=0;i<a.length;i++){
      let x=a[i]+q;
      x=x>85?x+1:x-1;
      if(x%7===2)continue;
      x=(x*9+3)/5|0;
      h=(h*23-x)|0;
    }
    return h;
  }
  const r=[];
  for(let t=0;t<16;t++)r.push(f(t));
  return JSON.stringify(r);
}
function guards(n){
  "use strict";
  let hits=0, salt=1;
  const a=Array.from({length:n},(_,i)=>5+(i%13));
  const result=[];
  const repr=x=>Object.is(x,-0)?'-0':String(x);
  function f(){
    return a.map(x=>x*salt).map(x=>x%3).map(x=>x<1?x:x+2);
  }
  function g(){
    let h=2;
    for(let i=0;i<a.length;i++){
      let x=a[i]+salt;
      x=x>10?x+2:x-1;
      h=(13*h+x)|0;
    }
    return h;
  }
  function check(){
    const a=f();
    result.push(a.length,Array.from(a,repr).join(','),repr(g()),hits);
  }
  for(let i=0;i<8;i++)check();
  for(salt of [0,-0,NaN,Infinity,-Infinity,1e280,0.5,-1,2147483647,-2147483648,1])check();
  a[n-2]={valueOf(){hits++;a[n-1]=24;return 7}};
  check();a[n-2]=2;
  const original=Array.prototype.map;
  try {
    Array.prototype.map=function(fn){hits++;return original.call(this,fn)};
    check();
  } finally {Array.prototype.map=original}
  const desc=Object.getOwnPropertyDescriptor(Array,Symbol.species);
  const leaked=[];
  try {
    Object.defineProperty(Array,Symbol.species,{configurable:true,get(){hits++;return class extends Array{
      constructor(n){super(n);leaked.push(this)}
    }}});
    check();
  } finally {Object.defineProperty(Array,Symbol.species,desc)}
  result.push(leaked.length,leaked[0][4],leaked[1][4],leaked[2][4]);
  delete a[7];check();
  Object.setPrototypeOf(a,Object.create(Array.prototype,{7:{get(){hits++;return 13}}}));
  check();
  Object.defineProperty(a,n-4,{get(){hits++;a[n-3]=55;return 3}});
  check();
  Object.defineProperty(a,n-2,{get(){hits++;throw 7}});
  for(const op of [f,g])try{op()}catch(e){result.push(hits,e)}
  const data=Array.from({length:n},(_,i)=>i+1);
  function escaped(){
    return data.map(x=>x+1).map((x,i,src)=>{src[i+1]=12;return x+i});
  }
  for(let i=0;i<7;i++)result.push(escaped());
  return JSON.stringify(result);
}
function strings(n){
  "use strict";
  const words=Array.from({length:n},(_,i)=>i%3?'a-42-good evening':'A-41-good MORNING');
  let hits=0;
  function text(s) {
    let v='';
    for(let i=0;i<n;++i)v+=words[i]+s;
    return v;
  }
  function count(){
    let h=0;
    for(let i=0;i<n;i++)if(words[i].toUpperCase().startsWith('A-4'))h+=i;
    for(let i=0;i<n;i++)if(words[i].slice(0,4)==='a-42')h+=i;
    return h;
  }
  function part(s){return s.split('-')[1]}
  const out=[];
  for(const s of [7,-104,2147483647,'\u00ff','',null,{toString(){hits++;return '|'}}])out.push(text(s),count(),hits);
  for(const s of ['','----','x-y-z','é-b-','b','中-A-文','x-','-trailing','a'.repeat(260)+'-y'])out.push(part(s));
  const descriptor=Object.getOwnPropertyDescriptor(Array.prototype,'1');
  let read;
  try{
    Object.defineProperty(Array.prototype,'1',{configurable:true,get(){hits++;return 42}});
    read=part('absent');
  } finally {
    if(descriptor)Object.defineProperty(Array.prototype,'1',descriptor);else delete Array.prototype[1];
  }
  out.push(read,hits);
  const split=String.prototype.split,slice=String.prototype.slice;
  try {
    String.prototype.split=function(){return {get 1(){hits++;return 'custom'}}};
    String.prototype.slice=function(){hits++;return 'a-42'};
    out.push(part('a-b-c'),count(),hits);
  } finally { String.prototype.split=split; String.prototype.slice=slice }
  words[18]='é-42-École';
  words[37]='Σειρά-99';
  out.push(count(),text('£'),words.join('/'));
  Object.defineProperty(words,n-5,{get(){hits++;words[n-4]='changed';return 'ok'}});
  out.push(text(7),words.join('-'),hits);
  // A method reference must not lose the receiver by elision.
  const call='x'.split;
  const holder={call};
  out.push(String(holder.call.call('x-y','-')[1]));
  return JSON.stringify(out);
}
function negZeroMap(n){
  "use strict";
  const a=Array.from({length:n},(_,i)=>i+1);
  const neg=-3;
  function run(){ return a.map(x=>x&0).map(x=>x*neg); }
  for(let t=0;t<10;t++)run();
  const r=run();
  return JSON.stringify([r.length,Object.is(r[0],-0),Object.is(r[n-1],-0),1/r[0]===-Infinity]);
}
for(const f of [arrays,loops,guards,strings,negZeroMap])exercise(f,89);
for(const n of [257,513,1027]){exercise(arrays,n);exercise(loops,n)}
for(const n of [89,254,320,321]){
  exercise(arrays,n,300);
  exercise(columnArrays,n,300);
}
exercise(guards,257,300);
console.log('native flows, private results, guard invalidation and string controls passed');
