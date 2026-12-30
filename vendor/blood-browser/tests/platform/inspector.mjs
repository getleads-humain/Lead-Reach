import {strict as assert} from 'node:assert';
import {withPage} from './browser.mjs';

for (const auto of [false, true]) {
  await withPage('data:text/html,<title>Test</title>', async ({send,page,until})=>{
    const {targetInfo:{targetId}} = await page('Target.getTargetInfo');
    const get = () => send('Target.getDevToolsTarget',{targetId});
    assert.equal(Boolean((await get()).targetId),auto);
    const open = () => send('Target.openDevTools',{targetId});
    const {targetId:id} = await open();
    assert.equal((await get()).targetId,id);
    assert.equal((await open()).targetId,id);
    const byType = async type => (await send('Target.getTargets',{filter:[{type}]})).targetInfos;
    assert.ok((await byType('other')).some(t=>t.targetId===id && t.url.startsWith('devtools://devtools/bundled/devtools_app.html')));
    for (const kind of ['page','tab']) assert.ok(!(await byType(kind)).some(t=>t.targetId===id));
    const {sessionId} = await send('Target.attachToTarget',{targetId:id,flatten:true});
    const evaluate = async expression => (await send('Runtime.evaluate',{expression},sessionId)).result.value;
    assert.equal(await evaluate('DevToolsAPI.targetId'),targetId);
    await page('Runtime.evaluate',{expression:"document.title='<b>Not markup</b>'"});
    for(let i=0; i<100 && await evaluate("document.querySelector('#page-title').textContent") !== '<b>Not markup</b>'; i++)
      await new Promise(resolve=>setTimeout(resolve,10));
    assert.equal(await evaluate("document.querySelector('#page-title').textContent"),'<b>Not markup</b>');
    assert.equal(await evaluate("document.querySelector('#page-title').childElementCount"),0);
    await send('Target.setDiscoverTargets',{discover:true});
    await send('Target.closeTarget',{targetId});
    await until(x=>x.method==='Target.targetDestroyed' && x.params.targetId===id,'inspector closed with inspected page');
  },auto ? ['--auto-open-devtools-for-tabs'] : []);
}
console.log('automatic and explicit inspector OK');
