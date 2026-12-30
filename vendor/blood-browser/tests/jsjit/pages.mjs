// Linux release check: untouched default, opted out, and below the
// concurrency floor. Use a fresh browser for each process setting.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const {chromium}=createRequire(new URL('../cdp/package.json',import.meta.url))('playwright-core');
const required=process.argv.includes('--require-native');
const fallback=process.argv.includes('--expect-fallback');

function mix(n,k) {
  let total=0;
  for(let i=0;i<n;++i)total+=(i^k);
  return total;
}
for(const [mode,width] of [[undefined],['0'],['1',2]]) {
  const env={...process.env};
  delete env.BLOOD_JS_JIT;
  if(mode)env.BLOOD_JS_JIT=mode;
  if(width)env.BLOOD_THREADS=String(width);
  const b=await chromium.launch({executablePath:resolve(process.argv[2]),env,chromiumSandbox:true,timeout:15000});
  try {
    async function assignment(k) {
      const page=await b.newPage();
      const c=await page.context().newCDPSession(page);
      const stats=()=>c.send('Blood.getJitStats');
      const start=await stats();
      assert.equal(start.iterations,0);
      assert.equal(start.pages,0);
      if(mode==='0'||width||fallback)assert(!start.enabled);
      else if(required)assert(start.enabled);
      let before=start;
      for(let i=0;i<3;i++) {
        const salt=k*3+i;
        const html='<!doctype html><script>window.sum='+mix+';window.initial=sum(12,'+salt+')</script>';
        await page.goto('data:text/html,'+encodeURIComponent(html));
        const cold=await stats();
        assert.equal(cold.enabled,start.enabled);
        assert.equal(cold.iterations,before.iterations);
        const {result}=await c.send('Runtime.evaluate',{
          expression:'[window.initial,sum(9000,'+salt+'),typeof window.prior]',
          returnByValue:true
        });
        assert.deepEqual(result.value,[mix(12,salt),mix(9000,salt),'undefined']);
        await c.send('Runtime.evaluate',{expression:'window.prior=1'});
        const after=await stats();
        if(start.enabled) {
          assert(after.iterations>cold.iterations);
          assert(after.pages>0 && after.pages<=64);
        } else assert.equal(after.iterations,0);
        before=after;
      }
      await page.close();
      return before.iterations;
    }
    for(let i=0;i<3;i++){
      const runs=await Promise.all([0,1,2].map(j=>assignment(i*3+j)));
      console.log(mode??'automatic',width??'normal width',runs);
    }
  }finally{await b.close()}
}
