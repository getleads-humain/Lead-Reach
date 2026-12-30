// npm ci --prefix tests/cdp; node tests/jsjit/checkpoint.mjs "$BROWSER"
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const {chromium}=createRequire(new URL('../cdp/package.json',import.meta.url))('playwright-core');
const env={...process.env};
delete env.BLOOD_JS_JIT;
const b=await chromium.launch({executablePath:resolve(process.argv[2]),
  env,chromiumSandbox:true});
try {
  const page=await b.newPage();
  const c=await page.context().newCDPSession(page);
  await page.setContent('<p>checkpoint</p>');
  const stats=()=>c.send('Blood.getJitStats');
  const run=async()=>{
    const {result}=await c.send('Runtime.evaluate',{expression:'sum(1000)',returnByValue:true});
    assert.equal(result.value,500460);
  };
  await c.send('Runtime.evaluate',{expression:'function sum(n){let v=0;for(let i=0;i<n;i++)v+=i^63;return v}'});
  await run();
  const first=await stats();
  assert(first.enabled && first.iterations>0 && first.compileBatchNsTotal>0);
  await c.send('Blood.checkpoint');
  await c.send('Blood.restore');
  const restored=await stats();
  assert(restored.enabled && restored.iterations>=first.iterations);
  assert.equal(restored.pages,0);
  assert.equal(restored.published,first.published);
  await run();
  const after=await stats();
  assert(after.iterations>restored.iterations);
  assert(after.compileBatchNsTotal>first.compileBatchNsTotal);
  assert.equal(after.published,first.published+1);
  console.log('JIT after restore:',after);
}finally{await b.close()}
