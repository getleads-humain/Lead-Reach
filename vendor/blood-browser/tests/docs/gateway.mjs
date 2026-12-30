import {createServer,request} from 'node:http';
import {once} from 'node:events';

export async function reverseProxy(port) {
  // Fixed upstream and path. Pass through the client's bearer header. A
  // public deployment would additionally require a private, encrypted hop.
  const gateway=createServer((q,r)=>{
    if(q.url!=='/browser/v1/render'||q.method!=='POST') {r.writeHead(404);r.end();return;}
    const headers={'content-type':q.headers['content-type']||''};
    if(q.headers.authorization) headers.authorization=q.headers.authorization;
    const upstream=request({hostname:'127.0.0.1',port,path:'/v1/render',method:q.method,headers},reply=>{
      r.writeHead(reply.statusCode,reply.headers);
      reply.pipe(r);
    });
    upstream.on('error',()=>{r.writeHead(502);r.end();});
    q.pipe(upstream);
  });
  gateway.listen(0,'127.0.0.1');
  await once(gateway,'listening');
  return gateway;
}
