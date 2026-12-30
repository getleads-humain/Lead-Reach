// A loopback tool-calling fixture. It can only answer after the agent sends
// the heading actually extracted by the browser. No inference or API keys.
import {createServer} from 'node:http';
import {once} from 'node:events';

export async function provider() {
  const calls=[];
  const server=createServer(async (req,res)=>{
    const send=(data,code=200)=>{
      const body=JSON.stringify(data);
      res.writeHead(code,{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body)});
      res.end(body);
    };
    if(req.headers.authorization) return send({},403);
    if(req.url==='/v1/models' && req.method==='GET') {
      calls.push('list');
      return send({data:[{id:'docs-local'}]});
    }
    if(req.url!=='/v1/chat/completions'||req.method!=='POST') return send({},404);
    let raw='';
    for await(const chunk of req) {
      if(raw.length+chunk.length>65536) return send({},413);
      raw+=chunk;
    }
    let body;
    try {body=JSON.parse(raw);} catch {return send({},400);}
    if(body.model!=='docs-local'||body.stream||!Array.isArray(body.messages)||
       body.tools?.map(t=>t.function.name).sort().join(',')!=='goto,markdown') return send({},400);
    const result=body.messages.at(-1);
    const message={role:'assistant',content:null};
    if(result.role==='user') {
      calls.push('request');
      message.tool_calls=[{type:'function',id:'heading',function:{name:'markdown',arguments:'{"selector":"h1"}'}}];
    } else {
      if(result.role!=='tool'||result.tool_call_id!=='heading') return send({},400);
      const heading=result.content.match(/# ([^\r\n]+)/);
      if(!heading) return send({},422);
      calls.push('answer');
      message.content=heading[1].trim();
    }
    send({choices:[{index:0,message,finish_reason:message.tool_calls?'tool_calls':'stop'}],
      usage:{prompt_tokens:40,completion_tokens:10}});
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  return {url:'http://127.0.0.1:'+server.address().port+'/v1',calls,
    close:()=>{server.close();server.closeAllConnections();}};
}
