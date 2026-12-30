// Run a real navigation, leave both parent and child in memory, then
// traverse the browser's history. A network cache alone will fail this.
import assert from 'node:assert/strict';
import http from 'node:http';
import {chromium} from 'playwright-core';
const counts=new Map();
const server=http.createServer((req,res)=>{
  counts.set(req.url,(counts.get(req.url)??0)+1);
  res.writeHead(200,{'content-type':'text/html','cache-control':req.url==='/fresh'?'no-store':'public, max-age=60'});
  res.end(`<!doctype html><title>history</title><body>${req.url==='/a'?'<iframe src="/child"></iframe>':''}
    <script>
      window.record=[];
      for(const type of ['pagehide','pageshow','load']) addEventListener(type,e=>record.push([type,!!e.persisted]));
    </script>`);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.argv[2],ignoreDefaultArgs:['--disable-back-forward-cache'],args:['--enable-back-forward-cache']});
try {
  const page=await browser.newPage();
  page.setDefaultTimeout(4500);
  const c=await page.context().newCDPSession(page);
  await c.send('Page.enable');
  let restored=0;
  c.on('Page.frameNavigated',e=>{if(e.type==='BackForwardCacheRestore')restored++});
  await page.goto(base+'/a');
  await page.evaluate(()=>{
    document.body.dataset.saved='from a';
    window.localValue={answer:42};
    window.timerRan=false;
    setTimeout(()=>window.timerRan=true,600);
    localStorage.setItem('test','old');
  });
  await page.frames()[1].evaluate(()=>{window.saved='child';});
  await page.goto(base+'/b');
  await page.evaluate(()=>{window.bValue=7;localStorage.setItem('test','new')});
  await page.waitForTimeout(720);
  await page.goBack();
  assert.equal(page.url(),base+'/a');
  assert.deepEqual(await page.evaluate(()=>[document.body.dataset.saved,window.localValue?.answer,localStorage.getItem('test'),timerRan]),
    ['from a',42,'new',false]);
  assert.equal(await page.frames()[1].evaluate(()=>window.saved),'child');
  for(const frame of page.frames())assert.deepEqual(await frame.evaluate(()=>record),
    [['load',false],['pageshow',false],['pagehide',true],['pageshow',true]]);
  await page.waitForFunction(()=>window.timerRan);
  await page.goForward();
  assert.equal(await page.evaluate(()=>window.bValue),7);
  assert.equal(restored,2);
  for(const path of ['/a','/child','/b'])assert.equal(counts.get(path),1);
  await page.goto(base+'/fresh');
  await page.evaluate(()=>{window.lost=1});
  await page.goto(base+'/later');
  await page.goBack();
  assert.equal(await page.evaluate(()=>window.lost),undefined);
  assert.equal(counts.get('/fresh'),2);
  console.log('history: frame tree, heaps, pause/resume, storage, lifecycle and no-store passed');
}finally{await browser.close();server.closeAllConnections();server.close()}
