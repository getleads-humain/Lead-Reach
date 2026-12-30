import http from 'node:http';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {withPage} from './browser.mjs';
let release;
const server=http.createServer((req,res)=>{
  res.setHeader('content-type','text/html');
  if(req.url==='/child') release=()=>res.end('<title>child</title>');
  else res.end('<title>parent</title>');
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;
try {
  await withPage(origin,async ({send,page,until,log})=>{
    const {targetInfo:{targetId:opener}}=await page('Target.getTargetInfo');
    await send('Target.setDiscoverTargets',{discover:true,filter:[{type:'page'}]});
    for(const url of ['/child','']) {
      log.length=0;
      await page('Runtime.evaluate',{expression:'window.open('+JSON.stringify(url)+'); void 0'});
      const {params:{targetInfo:t}}=await until(x=>x.method==='Target.targetCreated'&&x.params.targetInfo.openerId===opener,'popup');
      if(!url) { assert.equal(t.url,'about:blank'); continue; }
      assert.equal(t.url,'');
      for(let i=0;i<200&&!release;i++) await new Promise(resolve=>setTimeout(resolve,10));
      assert.ok(release);
      release();
      await until(x=>x.method==='Target.targetInfoChanged'&&x.params.targetInfo.targetId===t.targetId&&x.params.targetInfo.url===origin+url,'committed URL');
    }
    console.log('pending and initially blank popup discovery OK');
  });
} finally { server.closeAllConnections();server.close(); }
