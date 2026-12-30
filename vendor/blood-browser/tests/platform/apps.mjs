import {strict as assert} from 'node:assert';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import http from 'node:http';
import {withPage} from './browser.mjs';

let finishLaunch;
const server=http.createServer((req,res)=>{
  if (req.url==='/app/home') {
    finishLaunch=()=>{res.setHeader('content-type','text/html');res.end('<title>demo</title>');};
    return;
  }
  if (req.url==='/app/a.json') {
    res.setHeader('content-type','application/manifest+json');
    res.end(JSON.stringify({name:'Demo',id:'demo',start_url:'home',scope:'./',display:'standalone'}));
  } else {
    res.setHeader('content-type','text/html');
    res.end('<!doctype html><link rel=manifest href=a.json><title>demo</title>');
  }
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;
const installUrlOrBundleUrl=origin+'/app/';
const manifestId=origin+'/demo';
const p=spawn(process.argv[2],['--remote-debugging-pipe','about:blank'],{stdio:['ignore','ignore','inherit','pipe','pipe']});
try {
  let seq=0, buf='';
  const calls=new Map();
  p.stdio[4].setEncoding('utf8').on('data',data=>{
    const messages=(buf+data).split('\0');
    buf=messages.pop();
    for(const text of messages) {
      const m=JSON.parse(text);
      if (m.id) { calls.get(m.id)(m); calls.delete(m.id); }
    }
  });
  const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
    const id=++seq;
    calls.set(id,m=>m.error?reject(Error(m.error.message)):resolve(m.result));
    p.stdio[3].write(JSON.stringify({method,id,params,sessionId})+'\0');
  });
  await withPage(origin,async ({send})=>{
    await assert.rejects(send('PWA.install',{manifestId,installUrlOrBundleUrl}));
  });
  await assert.rejects(send('PWA.install',{manifestId:origin+'/other',installUrlOrBundleUrl}));
  await send('PWA.install',{manifestId,installUrlOrBundleUrl});
  await assert.rejects(send('PWA.launch',{manifestId,url:origin+'/app/../x'}));
  await send('PWA.changeAppUserSettings',{manifestId,displayMode:'standalone'});
  const existing=new Set((await send('Target.getTargets')).targetInfos.map(t=>t.targetId));
  const {targetId}=await send('PWA.launch',{manifestId});
  for(let i=0;i<200 && !finishLaunch;i++) await new Promise(resolve=>setTimeout(resolve,10));
  assert.ok(finishLaunch);
  const opening=(await send('Target.getTargets')).targetInfos.find(t=>!existing.has(t.targetId));
  assert.equal(opening.url,'');
  finishLaunch();
  assert.equal((await send('Target.getTargetInfo',{targetId})).targetInfo.type,'tab');
  let page;
  for(let i=0;i<200 && !page;i++) {
    await new Promise(resolve=>setTimeout(resolve,15));
    page=(await send('Target.getTargets')).targetInfos.find(t=>t.url===origin+'/app/home');
  }
  assert.ok(page);
  const {sessionId}=await send('Target.attachToTarget',{targetId:page.targetId,flatten:true});
  assert.equal((await send('Runtime.evaluate',{expression:"matchMedia('(display-mode:standalone)').matches"},sessionId)).result.value,true);
  await send('PWA.uninstall',{manifestId});
  await assert.rejects(send('PWA.getOsAppState',{manifestId}));
  console.log('pipe application manifest, scope, launch and uninstall OK');
} finally { p.kill(); server.closeAllConnections(); server.close(); }
