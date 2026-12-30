// Local, disposable unpacked extension. The ordinary (non-automation)
// CDP listener must not grant an install just because the path exists.
import {withPage} from './browser.mjs';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import http from 'node:http';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'platform-addon-'));
const server=http.createServer((_,res)=>{
  res.setHeader('content-type','text/html');
  res.end('<!doctype html><title>unmodified</title>');
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;
const install={path:dir};
const manifest={manifest_version:3, name:'Fixture',version:'1.0',permissions:['activeTab'],
  background:{service_worker:'boot.js',type:'module'},
  content_scripts:[{matches:['http://127.0.0.1/*'],exclude_matches:['http://127.0.0.1/private*'],js:['isolated.js']}]};
function write(m){fs.writeFileSync(path.join(dir,'manifest.json'), JSON.stringify(m));}
try {
  write(manifest);
  fs.writeFileSync(path.join(dir,'boot.js'),'globalThis.count=0;chrome.action.onClicked.addListener(t=>{count++;self.from=t.url})');
  fs.writeFileSync(path.join(dir,'isolated.js'),'globalThis.privateToken=42;document.title="changed"');
  await withPage(origin,async ({send})=>{
    await assert.rejects(send('Extensions.loadUnpacked',install));
  });
  await withPage(origin,async ({send,page,sessionId,until,log})=>{
    write({...manifest,background:{service_worker:'../unsafe.js'}});
    await assert.rejects(send('Extensions.loadUnpacked',install));
    fs.symlinkSync('boot.js',path.join(dir,'link.js'));
    write({...manifest,background:{service_worker:'link.js'}});
    await assert.rejects(send('Extensions.loadUnpacked',install));
    write(manifest);
    const {id}=await send('Extensions.loadUnpacked',install);
    const workers=async ()=>(await send('Target.getTargets',{filter:[{type:'service_worker'}]})).targetInfos;
    const listed=await workers();
    assert.equal(listed.length,1);
    assert.equal(listed[0].url,'chrome-extension://'+id+'/boot.js');
    const attach=await send('Target.attachToTarget',{targetId:listed[0].targetId,flatten:true});
    const evalWorker=async expression=>(await send('Runtime.evaluate',{expression,returnByValue:true},attach.sessionId)).result.value;
    assert.deepEqual(await evalWorker('[chrome.runtime.id,typeof document,count]'),[id,'undefined',0]);
    const pageId=(await page('Target.getTargetInfo')).targetInfo.targetId;
    await send('Extensions.triggerAction',{id,targetId:pageId});
    assert.deepEqual(await evalWorker('[count,from]'),[1,origin+'/']);
    for (const [url,expected] of [['/public','changed'],['/private','unmodified']]){
      log.length=0;
      await page('Page.navigate',{url:origin+url});
      await until(m=>m.sessionId===sessionId && m.method==='Page.loadEventFired','navigation');
      const result=await page('Runtime.evaluate',{expression:'[document.title,typeof privateToken]',returnByValue:true});
      assert.deepEqual(result.result.value,[expected,'undefined']);
    }
    await send('Extensions.uninstall',{id});
    assert.equal((await workers()).length,0);
    await assert.rejects(evalWorker('1'));
    console.log('local install guard, action, isolated content, host filters and unload OK');
  },['--enable-automation']);
} finally {
  server.closeAllConnections();server.close();
  fs.rmSync(dir,{recursive:true,force:true});
}
