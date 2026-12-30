// End-to-end test of the actual release CLI, not an emulator. Every
// observation checked with both the interpreter and the host JS model.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
const exe = process.argv[2];
assert(exe, 'node tests/jsjit/execution.mjs /path/to/blood-browser [--require-native]');

function check() {
  const values = [];
  const n = 9000;
  // Not an additive fold. Requires multiple native batches, including
  // a partial last batch, with live signed operands and fuel checks.
  function mix(n, salt) {
    let v = 7;
    for (let i=0; i<n; i++) v ^= (i+salt) << 2;
    return v;
  }
  values.push(mix(n,3),mix(n,17),mix(0,0));
  function sum(a, total, key) {
    const end = a.length;
    for (let i=0; i<end; i++) total += a[i]+key;
    return String(total);
  }
  const a = Array.from({length:1025}, (_,i)=>i);
  for (const x of [1,2,-0,NaN,Infinity,-Infinity,1e280,-1e280,0.75,
    2147483647,-2147483648,2**52,-(2**52),2**52+1,2**53]) values.push(sum(a,x,1));
  let hits = 0;
  const proto = Object.create(Array.prototype,{800:{get(){hits++;return 13}}});
  Object.setPrototypeOf(a,proto);
  delete a[800];
  values.push(sum(a,1,1),hits);
  Object.defineProperty(a,700,{get(){hits++;a[997]=81;return 3}});
  values.push(sum(a,0,2),hits);
  function rows(data) {
    let v = 0;
    const end = data.length;
    for (let i=0; i<end; i++) v += data[i].x;
    return v;
  }
  const objects = Array.from({length:513}, (_,x)=>({x}));
  values.push(rows(objects),rows(objects));
  Object.defineProperty(objects[400],'x',{get(){hits++;throw new Error('row')}});
  try { rows(objects); } catch (e) { values.push(e.message,hits); }
  const b = Array.from({length:600}, (_,i)=>i-200);
  function project(s) {
    const xs = b.map(x=>x+s);
    return xs.reduce((z,x)=>z+x+s,0);
  }
  values.push(project(3),project(-8),project(2),project(2147483647));
  b[515] = {valueOf(){hits++;return 11}};
  values.push(project(3),hits);
  function capture(x) { return y=>x+y; }
  function apply(f, s) {
    let t = 0;
    for (let i=0; i<1025; i++) t += f(i)(s);
    return t;
  }
  values.push(apply(capture,1),apply(capture,5),apply(x=>y=>x-y,2));
  function bounds(start, end) {
    let v=0;
    for (let i=start; i<=end; ++i) v+=i;
    return v;
  }
  function reverse(start, end) {
    let v=0;
    for (let i=start; i>=end; --i) v+=i;
    return v;
  }
  values.push(bounds(2147482800,2147483647),reverse(-2147482800,-2147483648));
  function typed(v,n,mask) {
    let a=0, b=0;
    for(let i=0;i<n;++i)a+=v[i]+mask;
    for(let i=n-1;i>=0;--i)b+=v[i]^mask;
    return a+':'+b;
  }
  for(const T of [Int8Array,Uint8Array,Uint8ClampedArray,Int16Array,Uint16Array,Int32Array,Uint32Array,Float64Array]) {
    const view=new T(1028).subarray(3);
    for(let i=0;i<view.length;i++)view[i]=i-30;
    values.push(typed(view,1025,0),typed(view,1025,7));
    view[578]=4294967295;
    values.push(typed(view,1025,-17),typed(view,1026,5));
  }
  const short=new Uint32Array(400);
  const buffer=short.buffer;
  values.push(typed(short,400,1));
  const detached=typeof buffer.transfer==='function'?(buffer.transfer(),short):new Uint32Array(0);
  values.push(typed(detached,400,2));
  const m=new Map(), set=new Set();
  for(let i=0;i<600;i++){
    const k=i%97;
    set.add(k).add(k);
    m.set(k,{v:i});
    if(i%7===0){ set.delete(k); m.delete(k) }
    values.push(set.has(k),m.has(k),m.get(k)?.v);
  }
  set.add(-0);m.set(-0,"zero");
  values.push(set.has(0),m.get(0),set.size,m.size);
  set.add=function(k){hits++;return k};
  values.push(set.add(4),hits);
  const re=/^a([0-9]+)/;
  for(let i=0;i<129;i++)values.push(re.test('a'+i),RegExp.$1);
  re.lastIndex={valueOf(){hits++;return 0}};
  values.push(re.test('a34'),hits);
  Object.defineProperty(re,'exec',{get(){hits++;return ()=>null}});
  values.push(re.test('a0'),hits);
  return values.join('|');
}

const required = process.argv.includes('--require-native');
const unsupported = process.argv.includes('--expect-fallback');
for (const [mode, width] of [[undefined],['0'],['1'],['trace'],[undefined,1],['1',2]]) {
  const env = {...process.env};
  delete env.BLOOD_JS_JIT;
  if (mode !== undefined) env.BLOOD_JS_JIT = mode;
  if (width) env.BLOOD_THREADS = String(width);
  const p = spawnSync(exe, ['eval','--html','<!doctype html>','--timings','--script','('+check+')()'], {
    env,encoding:'utf8',timeout:20000
  });
  assert.equal(p.status,0,p.stderr || p.stdout || String(p.error));
  const out=JSON.parse(p.stdout);
  assert.deepEqual(out.notes,[]);
  assert.equal(out.data,check());
  const runs=out.timings['js native iterations #n'] ?? 0;
  if (mode==='0' || width || unsupported) assert.equal(runs,0);
  else if (required) assert(runs>=16000,'expected generated-code execution: '+JSON.stringify(out.timings));
  if (mode==='trace' && runs) {
    assert.equal(Number(p.stderr.match(/iterations=(\d+)/)?.[1]),runs);
  } else assert(!p.stderr.includes('jsjit '));
  console.log(mode ?? 'automatic', width ?? 'normal width', runs, 'native iterations');
}
