// Differential tests for repeated direct calls, including near misses
// which agree at 0 and 1 but must never be treated as linear.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
const exe=process.argv[2];
const required=process.argv.includes('--require-native');
let state=0x2840e72b;
function draw(n) {
  state=(Math.imul(state,1664525)+1013904223)>>>0;
  return state%n;
}
function compare(src,expectRegion=false) {
  const script='(()=>{"use strict";'+src+'})()';
  const ref=Function('return '+script)();
  for(const off of [true,false]){
    const env={...process.env};
    delete env.BLOOD_JS_JIT;
    if(off)env.BLOOD_JS_JIT='0';
    const p=spawnSync(exe,['eval','--html','<!doctype html>','--timings','--script',script],
                      {env,encoding:'utf8',timeout:20000});
    assert.equal(p.status,0,p.stderr||p.stdout||String(p.error));
    const {data,timings,notes}=JSON.parse(p.stdout);
    assert.deepEqual(notes,[]);
    assert.deepEqual(data,ref);
    if(off)assert(!timings['js native iterations #n']);
    // The tiny inner sum alone cannot publish a native loop. The
    // surrounding loop must have actually run on the worker.
    if(!off && required && expectRegion){
      assert(timings['js native iterations #n']>3000,JSON.stringify(timings));
      assert(timings['js local folds #n']>30000,JSON.stringify(timings));
    }
  }
}

compare(`
  const a=Array.from({length:31},(_,i)=>i-9), n=a.length;
  function quote(tax){let t=0;for(let j=0;j<n;j++)t+=a[j]+tax;return t}
  function series(m){let z=0;for(let i=0;i<m;i++)z^=quote(i);return z}
  let first=series(4039);
  a[19]=812;
  return [first,series(4099)];
`,true);

compare(`
  function mark(x){return Object.is(x,-0)?'-0':String(x)}
  function difference(start,delta) {
    for(let i=0;i<513;i++) start-=delta;
    return mark(start);
  }
  let negative=-0;
  function same(x){let z=negative;for(let j=0;j<20;j++)z-=x;return z}
  function loop(n){let s=-0;for(let i=0;i<n;++i)s+=same(i&0);return mark(s)}
  return [loop(600),difference(-0,0),difference(-0,-0),difference(0,0),
    difference(0,-0),difference(-1,-1),difference(NaN,1),difference(-Infinity,0)];
`);

for(let block=0;block<16;block++){
  const cases=[];
  for(let i=0;i<16;i++){
    const n=7+draw(83),count=197+draw(257),shift=draw(19)-8;
    const init=['0','base','2147483647','-2147483648','-0','NaN','Infinity','1e280','2**52','-(2**52)'][draw(10)];
    const value=['x+j','a[j]+x','x*x+j','a[j]+(x&3)','a[j]*x','(x>>>1)+a[j]',
      'make(a[j])(x)','rows[j][key]+x','rows[j].p+x','a[j]+x+0.25','x < 2 ? x : -x',
      'x+(x>10 ? j : 0)','x+x-1','a[j]-x','j+x+base','x+0.5+(a[j]+0.5)'][draw(16)];
    const arg=['i','i&15','i^7','i-111','s&31','2147483647-i'][draw(6)];
    const note=i===1?'if(x===94)throw 13;':'';
    const update=['a[5]=12.5','a[0]=-0','base=7','base=NaN','key="q"',
      'rows[3]={q:71,p:125}','make=u=>z=>{hits++;return z-u}',
      'Object.defineProperty(rows[2],"p",{get(){hits++;return 13}})',
      'Object.defineProperty(a,4,{get(){hits++;return 18}})','delete a[5]'][draw(10)];
    cases.push(`(()=>{
      const n=${n},a=Array.from({length:n},(_,i)=>i-6),rows=a.map(p=>({p,q:p+9}));
      let hits=0,base=${shift},key="p",make=u=>z=>u+z;
      function price(x){${note}let z=${init};for(let j=0;j<n;j++)z+=${value};return z}
      function total(m){let s=3;for(let i=0;i<m;i++)s=(s*9+price(${arg}))|0;return s}
      function checked(){try{return total(${count})}catch(e){return String(e)}}
      const first=checked();${update};
      return [first,checked(),hits,Object.is(price(0),-0)];
    })()`);
  }
  compare('return ['+cases.join(',')+'];');
}
console.log('256 randomized numeric regions and signed-zero controls passed');
