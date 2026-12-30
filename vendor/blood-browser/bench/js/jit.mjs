// npm ci --prefix tests/cdp
// taskset -c 0-3 node bench/js/jit.mjs /path/to/previous /path/to/new /path/to/full-chrome
// No network. First call and hot µs/invocation; compilation inside the first
// call or subsequent batches remains on the clock. Fresh realm per input.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const {chromium}=createRequire(new URL('../../tests/cdp/package.json',import.meta.url))('playwright-core');
const [before,after,chrome,rounds='8']=process.argv.slice(2);
assert(chrome && Number.isSafeInteger(+rounds) && +rounds>0);
// 'on' is automatic: do not inherit or pass any JIT environment switch.
const names=['previous','off','on','chrome'];
const paths=[before,after,after,chrome].map(p=>resolve(p));
const cases={
  arithmetic:'let v=0; for(let i=0;i<end;i++) v+=i+s+7; return v',
  mixture:'let v=0; for(let i=0;i<end;i++) v^=(i+s)*3; return v',
  index:'let v=0; for(let i=0;i<n;i++) v+=a[i]+s; return v',
  map:'const b=a.map(x=>x+s);let v=0; for(let i=0;i<n;i++)v+=b[i];return v',
  immediate:'let v=0;for(let i=0;i<n;i++)v+=make(a[i])(s);return v',
  fields:'let v=0;for(let i=0;i<n;i++)v+=rows[i].x+s;return v',
  stringify:'rows[0].x=s;const j=JSON.stringify(rows);return j.length+j.charCodeAt(6)',
};
function source(body){
  return `(()=>{
    "use strict";
    const a=Array.from({length:1024},(_,i)=>(i*31+17)%233);
    const rows=a.map((x,i)=>({x,name:"stop-"+i,enabled:i%2===1})),n=a.length,end=4096;
    function make(x){return y=>x+y}
    function sample(s){${body}}
    globalThis.batch=m=>{
      let value=0;
      const t=performance.now();
      for(let j=0;j<m;j++) value=(value*33+sample(j&7))|0;
      return [value,performance.now()-t];
    };
    return batch(1)
  })()`;
}
for(let round=0;round<+rounds;round++){
  for(const id of ['0132','1203','2310','3021'][round%4]){
    const engine=names[id];
    const browser=await chromium.launch({executablePath:paths[id],headless:true,chromiumSandbox:true,
      args:['--disable-background-networking','--no-proxy-server'],
      env:{HOME:process.env.HOME,PATH:'/usr/bin:/bin',TMPDIR:process.env.TMPDIR||'/tmp',TZ:'UTC',...(engine==='off'?{BLOOD_JS_JIT:'0'}:{})}});
    try{
      for(const [name,body] of Object.entries(cases)){
        const page=await browser.newPage();
        const c=await page.context().newCDPSession(page);
        const evalInPage=async expression=>{
          const {result,exceptionDetails}=await c.send('Runtime.evaluate',{expression,returnByValue:true});
          assert(!exceptionDetails,JSON.stringify(exceptionDetails));
          return result.value;
        };
        const program=source(body);
        const first=await evalInPage(program);
        const model=Function('return '+program)();
        assert.equal(first[0],model[0]);
        // Get one reference for each salt. The rolling result is then
        // checked outside the timer, also for calibration attempts.
        const values=Function('return '+program.replace('return batch(1)','return Array.from({length:8},(_,i)=>sample(i))'))();
        async function take(m){
          const [got,ms]=await evalInPage('batch('+m+')');
          let ref=0;
          for(let j=0;j<m;j++)ref=(ref*33+values[j&7])|0;
          assert.equal(got,ref);
          return ms;
        }
        let m=8;
        while(await take(m)<10 && m<524288)m*=2;
        const hot=[];
        for(let i=0;i<3;i++)hot.push(1000*await take(m)/m);
        const jit=engine==='on'||engine==='off'?await c.send('Blood.getJitStats'):undefined;
        if(jit)assert.equal(jit.enabled,engine==='on');
        if(engine==='on' && name==='mixture')assert(jit.iterations>0);
        console.log(JSON.stringify({round,engine,name,firstMs:first[1],m,hotUs:hot,jit}));
        await page.close();
      }
    }finally{await browser.close()}
  }
}
