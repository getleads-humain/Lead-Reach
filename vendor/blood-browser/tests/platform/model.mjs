import http from 'node:http';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {withPage} from './browser.mjs';

const server=http.createServer((req,res)=>{
  res.setHeader('content-type','text/html');
  res.end('<!doctype html><body>tools</body>');
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;
try {
  await withPage(origin,async ({page,event,log})=>{
    const run=async expression=>{
      const result=await page('Runtime.evaluate',{expression,awaitPromise:true});
      assert.ok(!result.exceptionDetails,JSON.stringify(result.exceptionDetails));
      return result.result.value;
    };
    await page('WebMCP.enable');
    await page('Audits.enable');
    await run("var a=new AbortController(); document.modelContext.registerTool({name:'double',description:'Doubles a number',inputSchema:{type:'object'},execute:async ({n})=>2*n},{signal:a.signal})");
    const [tool]=(await event('WebMCP.toolsAdded')).params.tools;
    assert.equal(tool.name,'double');
    assert.equal(tool.inputSchema.type,'object');
    const {executionContextId}=await page('Page.createIsolatedWorld',{frameId:tool.frameId,worldName:'automation'});
    const isolated=async expression=>(await page('Runtime.evaluate',{contextId:executionContextId,expression,awaitPromise:true})).result.value;
    assert.equal(await isolated("(async()=>{globalThis.saved=(await document.modelContext.getTools())[0];return saved.name})()"),'double');
    assert.equal(await isolated("document.modelContext.executeTool(saved,{n:12})"),'24');
    const req={toolId:tool.toolId,frameId:tool.frameId,input:{n:21}};
    const {invocationId}=await page('WebMCP.invokeTool',req);
    assert.equal((await event('WebMCP.toolInvoked')).params.invocationId,invocationId);
    assert.equal((await event('WebMCP.toolResponded')).params.output,42);
    await run("a.abort()");
    assert.equal(await isolated("document.modelContext.executeTool(saved,{n:9}).then(()=>false,()=>true)"),true);
    assert.equal((await event('WebMCP.toolsRemoved')).params.tools[0].toolId,tool.toolId);
    await assert.rejects(page('WebMCP.invokeTool',req));
    log.length=0;
    await run("document.body.innerHTML='<form toolname=paint tooldescription=Color><input name=color required></form><form toolname=invalid></form>';void 0");
    const form=(await event('WebMCP.toolsAdded')).params.tools[0];
    assert.deepEqual(form.inputSchema.required,['color']);
    assert.ok(form.backendNodeId);
    assert.equal((await event('Audits.issueAdded')).params.issue.details.genericIssueDetails.errorType,'FormModelContextMissingToolDescription');
    await run('document.forms[0].remove()');
    assert.equal((await event('WebMCP.toolsRemoved')).params.tools[0].toolId,form.toolId);
    console.log('registration, invocation, abort, form and audit events OK');
  },['--enable-features=WebMCP']);
} finally { server.close(); }
