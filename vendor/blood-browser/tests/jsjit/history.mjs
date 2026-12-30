// More documents than the per-generation page limit, followed by two
// live back/forward restorations with different kernels in slot one.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import http from 'node:http';
import {once} from 'node:events';
const {chromium}=createRequire(new URL('../cdp/package.json',import.meta.url))('playwright-core');
const env={...process.env};
delete env.BLOOD_JS_JIT;
const b=await chromium.launch({executablePath:resolve(process.argv[2]),env,chromiumSandbox:true,
  ignoreDefaultArgs:['--disable-back-forward-cache'],args:['--enable-back-forward-cache']});
const servers=[];
try {
  for(let i=0;i<2;i++){
    const s=http.createServer((req,res)=>{
      res.writeHead(200,{'Content-Type':'text/html','Cache-Control':req.url.startsWith('/cold')?'no-store':'public, max-age=60'});
      res.end('<!doctype html><title>history</title><p>fresh</p>');
    });
    servers.push(s);
    s.listen(0,'127.0.0.1');await once(s,'listening');
  }
  const base=servers.map(s=>'http://127.0.0.1:'+s.address().port);
  const page=await b.newPage();
  const c=await page.context().newCDPSession(page);
  await c.send('Page.enable');
  let restored=0;
  c.on('Page.frameNavigated',e=>{if(e.type==='BackForwardCacheRestore')restored++});
  const stats=()=>c.send('Blood.getJitStats');
  let prior=await stats();
  assert(prior.enabled);
  async function check(key,old=false) {
    const sign=key%2?'+':'-';
    const src='function sum(n){let v=0;for(let i=0;i<n;++i)v'+sign+'=(i^'+key+');return v}';
    const expr=old?'sum(1024)':src+';sum(1024)';
    const {result}=await c.send('Runtime.evaluate',{expression:expr,returnByValue:true});
    assert.equal(result.value,Function(src+';return sum(1024)')());
    const after=await stats();
    assert.equal(after.pages,1);
    assert.equal(after.published,prior.published+1);
    assert(after.iterations>prior.iterations);
    assert.equal(after.refused,0);
    prior=after;
  }
  for(let i=0;i<66;i++){
    await page.goto(base[i%2]+'/cold/'+i);
    await check(i);
  }
  await page.goto(base[0]+'/a');
  await check(7);
  await page.goto(base[1]+'/b');
  await check(12);
  await page.goBack();
  await check(7,true);
  await page.goForward();
  await check(12,true);
  assert.equal(restored,2);
  console.log('History:',restored,'restores,',prior);
} finally {
  await b.close();
  for(const s of servers){s.closeAllConnections();s.close()}
}
