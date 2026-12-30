// Exercise window identity and desktop state over CDP with no external requests.
import {withPage} from './browser.mjs';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import http from 'node:http';

const server=http.createServer((_,res)=>{
  res.setHeader('content-type','text/html');
  res.end('<!doctype html><title>bounds</title>');
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
try {
  await withPage('http://127.0.0.1:'+server.address().port,async ({send,page})=>{
    const primary=(await send('Emulation.getScreenInfos')).screenInfos;
    assert.equal(primary.length,1);
    const {screenInfo}=await send('Emulation.addScreen',{
      left:1000,top:0,width:1400,height:940,workAreaInsets:{bottom:40},label:'external'
    });
    try {
      assert.equal(screenInfo.availHeight,900);
      const {targetId}=await send('Target.createTarget',{newWindow:true,url:'about:blank',left:1100,top:30,width:700,height:510});
      const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
      const {windowId}=await send('Browser.getWindowForTarget',{},sessionId);
      const bounds=async ()=> (await send('Browser.getWindowBounds',{windowId})).bounds;
      assert.equal((await bounds()).width,700);
      await send('Browser.setWindowBounds',{windowId,bounds:{windowState:'maximized'}});
      assert.equal((await bounds()).windowState,'maximized');
      await send('Browser.setWindowBounds',{windowId,bounds:{windowState:'normal'}});
      assert.equal((await bounds()).width,700);
      await send('Browser.setContentsSize',{windowId,width:620,height:432});
      const {result}=await send('Runtime.evaluate',{expression:'[innerWidth,innerHeight]',returnByValue:true},sessionId);
      assert.deepEqual(result.value,[620,432]);
      await send('Target.closeTarget',{targetId});
    } finally { await send('Emulation.removeScreen',{screenId:screenInfo.id}); }
    assert.equal((await send('Emulation.getScreenInfos')).screenInfos.length,1);
    const tab=await send('Target.createTarget',{url:'about:blank',background:true});
    const {sessionId}=await send('Target.attachToTarget',{targetId:tab.targetId,flatten:true});
    const visible=async ()=>(await send('Runtime.evaluate',{expression:'document.visibilityState'},sessionId)).result.value;
    assert.equal(await visible(),'hidden');
    const focused=async ()=>(await send('Runtime.evaluate',{expression:'document.hasFocus()'},sessionId)).result.value;
    await send('Emulation.setFocusEmulationEnabled',{enabled:true},sessionId);
    assert.equal(await focused(),true);
    await send('Emulation.setFocusEmulationEnabled',{enabled:false},sessionId);
    assert.equal(await focused(),false);
    await send('Page.bringToFront',{},sessionId);
    assert.equal(await visible(),'visible');
    await page('Page.bringToFront');
    assert.equal(await visible(),'hidden');
    console.log('screen, bounds, resize, tab visibility and focus OK');
  });
} finally {server.closeAllConnections();server.close();}
