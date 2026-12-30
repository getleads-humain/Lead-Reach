// Both generations of the official TypeScript SDK. No AI or browser login.
import {decode} from '../lab/png.mjs';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {Client as Legacy} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport as Pipe1} from '@modelcontextprotocol/sdk/client/stdio.js';
import {StreamableHTTPClientTransport as Http1} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {Client, StreamableHTTPClientTransport as Http2} from '@modelcontextprotocol/client';
import {StdioClientTransport as Pipe2} from '@modelcontextprotocol/client/stdio';
import Ajv from 'ajv/dist/2020.js';

const bin=resolve(process.argv[2]), endpoint=process.argv[3];
const who={name:'test-client',version:'1.0.0'};
for (const modern of [false,true]) {
  const client=modern?new Client(who,{versionNegotiation:{mode:{pin:'2026-07-28'}}}):new Legacy(who);
  const transport=endpoint?new (modern?Http2:Http1)(new URL(endpoint),{requestInit:{headers:{Authorization:'Bearer fixture-token'}}}):
      new (modern?Pipe2:Pipe1)({command:bin,args:['mcp']});
  try {
    await client.connect(transport);
    if(modern) await client.discover(); else await client.ping();
    const {tools}=await client.listTools();
    const ajv=new Ajv({strict:true});
    assert.ok(tools.length>=23);
    assert.equal(new Set(tools.map(t=>t.name)).size,tools.length);
    for(const t of tools) {
      assert.ok(t.name && t.description);
      for(const field of ['readOnlyHint','destructiveHint','openWorldHint','idempotentHint'])
        assert.equal(typeof t.annotations[field],'boolean');
      ajv.compile(t.inputSchema);
    }
    const result=await client.callTool({name:'evaluate',arguments:{expression:'globalThis.answer=41;answer+1'}});
    assert.equal(result.isError,false,JSON.stringify(result));
    assert.match(result.content[0].text,/42/);
    const browser=modern&&endpoint?result.content[0].text.match(/browser=([A-F0-9]+)/)[1]:undefined;
    const r=await client.callTool({name:'evaluate',arguments:{browser,expression:'answer'}});
    assert.match(r.content[0].text,/41/);
    const shot=tools.find(t=>t.name==='screenshot');
    assert.equal(shot.inputSchema.properties.transparent.type,'boolean');
    // Keep an opaque patch next to the unpainted background.
    await client.callTool({name:'evaluate',arguments:{browser,
      expression:`document.body.innerHTML='<div style="position:fixed;left:0;top:0;width:8px;height:8px;background:red"></div>'`}});
    for(const [options,alpha] of [[{transparent:true},0],[{},255],[{transparent:false},255]]) {
      const png=await client.callTool({name:'screenshot',arguments:{browser,...options}});
      assert.equal(png.isError,false);
      const image=png.content.find(c=>c.type==='image');
      const {data}=decode(Buffer.from(image.data,'base64'));
      assert.deepEqual([...data.subarray(0,4)],[255,0,0,255]);
      assert.equal(data.at(-1),alpha);
    }
    const bad=await client.callTool({name:'click',arguments:{selector:'#missing'}});
    assert.equal(bad.isError,true);
    if(modern) assert.equal(client.getNegotiatedProtocolVersion(),'2026-07-28');
    console.log(modern?'TypeScript 2':'TypeScript 1',endpoint?'HTTP':'stdio',tools.length,'schemas passed');
    if(endpoint&&!modern) await transport.terminateSession();
  } finally {await client.close()}
}
