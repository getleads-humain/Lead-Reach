// End-to-end CDP coverage using a disposable profile and one local fixture.
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { withPage } from './browser.mjs';

const server = http.createServer((req, res) => {
  if (req.url === '/service.js') {
    res.setHeader('content-type','text/javascript');
    res.end('self.readyValue=123; self.addEventListener("install",e=>self.skipWaiting())');
    return;
  }
  if (req.url === '/shared.js' || req.url === '/outer.js') {
    res.setHeader('content-type','text/javascript');
    res.end(req.url === '/shared.js' ? 'onconnect=e=>e.ports[0].postMessage(17)' :
      'self.child=new Worker("/worker.js");child.onmessage=e=>postMessage(e.data)');
    return;
  }
  const script = req.url === '/worker.js';
  res.setHeader('content-type', script ? 'text/javascript' : 'text/html');
  res.end(script ? 'self.answer = 42; console.log("started"); postMessage(answer)' : '<!doctype html><title>test</title>');
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
try {
 await withPage(origin,async ({send,page,event,sessionId,until,log})=>{
  await page('DOMStorage.enable');
  const storageId = {securityOrigin:origin, isLocalStorage:true};
  const frameId = (await page('Page.getFrameTree')).frameTree.frame.id;
  assert.equal((await page('Storage.getStorageKeyForFrame',{frameId})).storageKey, origin+'/');
  await page('DOMStorage.setDOMStorageItem',{storageId,key:'α',value:'one'});
  assert.equal((await event('DOMStorage.domStorageItemAdded')).params.newValue,'one');
  const run = async expression => (await page('Runtime.evaluate',{expression})).result.value;
  assert.equal(await run('localStorage.getItem("α")'),'one');
  await run('localStorage.setItem("α","two")');
  assert.equal((await event('DOMStorage.domStorageItemUpdated')).params.oldValue,'one');
  assert.deepEqual((await page('DOMStorage.getDOMStorageItems',{storageId})).entries,[['α','two']]);
  const world = await page('Page.createIsolatedWorld',{frameId,worldName:'inspector'});
  const isolated = await page('Runtime.evaluate',{contextId:world.executionContextId,
    expression:'window.isolatedOnly=1; localStorage.getItem("α")'});
  assert.equal(isolated.result.value,'two');
  assert.equal(await run('typeof isolatedOnly'),'undefined');
  await page('DOMStorage.clear',{storageId});
  assert.equal(await run('localStorage.length'),0);
  console.log('DOMStorage control OK');
  await page('Runtime.evaluate',{awaitPromise:true,expression:`new Promise((resolve,reject)=>{
    const req=indexedDB.open('notes'); req.onerror=reject;req.onsuccess=()=>{req.result.close();resolve(true)}
  })`});
  const names = async () => (await page('IndexedDB.requestDatabaseNames',{securityOrigin:origin})).databaseNames;
  assert.deepEqual(await names(),['notes']);
  await page('Storage.clearDataForOrigin',{origin,storageTypes:'indexeddb'});
  assert.deepEqual(await names(),[]);
  console.log('IndexedDB registry OK');
  await page('Target.setAutoAttach',{autoAttach:true,waitForDebuggerOnStart:true,flatten:true});
  await run('window.w = new Worker("/worker.js"); w.onmessage = e=>window.got=e.data; void 0');
  const {params:a} = await event('Target.attachedToTarget');
  assert.equal(a.waitingForDebugger,true);
  assert.equal(a.targetInfo.type,'worker');
  const worker = (m,v)=>send(m,v,a.sessionId);
  await worker('Runtime.enable');
  await event('Runtime.executionContextCreated',a.sessionId);
  await worker('Runtime.runIfWaitingForDebugger');
  await event('Runtime.consoleAPICalled',a.sessionId);
  const res = await worker('Runtime.evaluate',{expression:'Promise.resolve(answer)',awaitPromise:true});
  assert.equal(res.result.value,42);
  assert.equal(await run('typeof answer'),'undefined');
  const obj = (await worker('Runtime.evaluate',{expression:'({a:5})'})).result.objectId;
  assert.ok(obj);
  await assert.rejects(page('Runtime.getProperties',{objectId:obj}));
  assert.equal((await worker('Runtime.callFunctionOn',{objectId:obj,functionDeclaration:'function(){return this.a}'})).result.value,5);
  assert.equal(await run('window.got'),42);
  const list = (await send('Target.getTargets',{filter:[{type:'worker'}]})).targetInfos;
  assert.ok(list.some(t=>t.targetId===a.targetInfo.targetId));
  await run('w.terminate()');
  assert.equal((await event('Target.detachedFromTarget')).params.sessionId,a.sessionId);
  await assert.rejects(worker('Runtime.evaluate',{expression:'1'}));
  console.log('worker pause, Runtime, isolation and detach OK');
  await page('Target.setAutoAttach',{autoAttach:false,waitForDebuggerOnStart:false,flatten:true});
  await page('Fetch.enable',{patterns:[{urlPattern:'*/replacement.js',requestStage:'Request'}]});
  await run('window.got=0; window.w2=new Worker("/replacement.js"); w2.onmessage=e=>window.got=e.data; void 0');
  const paused = (await event('Fetch.requestPaused')).params;
  assert.equal(paused.request.url, origin+'/replacement.js');
  assert.equal(await run('window.got'),0);
  await page('Fetch.fulfillRequest',{requestId:paused.requestId,responseCode:200,
    responseHeaders:[{name:'Content-Type',value:'text/javascript'}],
    body:Buffer.from('postMessage(77)').toString('base64')});
  let got = 0;
  for(let i=0;i<100 && !got;i++) got = await run('window.got');
  assert.equal(got,77);
  await page('Fetch.disable');
  console.log('worker entry script interception OK');
  // A worker belongs to a page, but its context is not a frame.
  const second = (await send('Target.getTargets',{filter:[{type:'worker'}]})).targetInfos
    .find(t=>t.url===origin+'/replacement.js');
  assert.ok(second);
  const attached = await send('Target.attachToTarget',{targetId:second.targetId,flatten:true});
  assert.equal((await send('Runtime.evaluate',{expression:'typeof document'},attached.sessionId)).result.value,'undefined');
  assert.equal((await page('Page.getFrameTree')).frameTree.childFrames?.length ?? 0,0);
  log.length=0;
  await page('Page.navigate',{url:origin+'/other'});
  await event('Page.loadEventFired');
  await until(m=>m.method==='Target.detachedFromTarget' && m.params.sessionId===attached.sessionId,'detach on navigation');
  await assert.rejects(send('Runtime.evaluate',{expression:'1'},attached.sessionId));
  await assert.rejects(send('Target.attachToTarget',{targetId:second.targetId,flatten:true}));
  console.log('worker target teardown on navigation OK');
  log.length=0;
  const auto = {autoAttach:true,waitForDebuggerOnStart:true,flatten:true};
  await page('Target.setAutoAttach',auto);
  await run('window.share=new SharedWorker("/shared.js");share.port.onmessage=e=>window.reply=e.data;void 0');
  const shared = (await event('Target.attachedToTarget')).params;
  assert.equal(shared.targetInfo.type,'shared_worker');
  await send('Runtime.runIfWaitingForDebugger',{},shared.sessionId);
  let reply;
  for(let i=0;i<100 && !reply;i++) reply=await run('window.reply');
  assert.equal(reply,17);
  log.length=0;
  await run('window.outer=new Worker("/outer.js"); outer.onmessage=e=>window.got=e.data;void 0');
  const outer = (await event('Target.attachedToTarget')).params;
  assert.equal(outer.targetInfo.type,'worker');
  await send('Target.setAutoAttach',auto,outer.sessionId);
  await send('Runtime.runIfWaitingForDebugger',{},outer.sessionId);
  const nested = (await event('Target.attachedToTarget',outer.sessionId)).params;
  assert.equal(nested.targetInfo.url,origin+'/worker.js');
  assert.equal(nested.waitingForDebugger,true);
  await send('Runtime.runIfWaitingForDebugger',{},nested.sessionId);
  let child;
  for(let i=0;i<100 && !child;i++) child=await run('window.got');
  assert.equal(child,42);
  await run('outer.terminate()');
  await until(m=>m.method==='Target.detachedFromTarget' && m.params.sessionId===outer.sessionId,'detach outer');
  await assert.rejects(send('Runtime.evaluate',{expression:'1'},nested.sessionId));
  console.log('shared and nested worker attachment OK');
  log.length=0;
  await send('Target.setDiscoverTargets',{discover:true,filter:[{type:'service_worker'}]});
  await page('Runtime.evaluate',{expression:"navigator.serviceWorker.register('/service.js').then(r=>window.reg=r);void 0"});
  const created = await until(m=>m.method==='Target.targetCreated' && m.params.targetInfo.url===origin+'/service.js','service worker');
  const sw = created.params.targetInfo;
  assert.equal(sw.type,'service_worker');
  const session = await send('Target.attachToTarget',{targetId:sw.targetId,flatten:true});
  assert.equal(log.some(m=>m.method==='Target.attachedToTarget' &&
    m.sessionId===sessionId && m.params.targetInfo.targetId===sw.targetId),false);
  await send('Runtime.enable',{},session.sessionId);
  await event('Inspector.workerScriptLoaded',session.sessionId);
  assert.equal((await send('Runtime.evaluate',{expression:'self.readyValue'},session.sessionId)).result.value,123);
  const registered = await page('Runtime.evaluate',{expression:"navigator.serviceWorker.ready.then(()=>reg.unregister())",awaitPromise:true});
  assert.equal(registered.result.value,true);
  await until(m=>m.method==='Target.targetDestroyed' && m.params.targetId===sw.targetId,'unregister');
  console.log('service worker execution and unregistration OK');
 });
} finally {
  server.closeAllConnections();
  server.close();
}
