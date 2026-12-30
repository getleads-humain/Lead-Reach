import zlib from 'node:zlib';

export async function origins() {
  const {serve} = await import('../lab/server.mjs');
  const {proxies} = await import('../lab/proxy.mjs');
  const routes = new Map();
  const lab = await serve({tls:true,mounts:[async(q,r)=>{
    if (!routes.has(q.url)) return false;
    await routes.get(q.url)(q,r);
    return true;
  }]});
  const proxy = await proxies();
  const plain = lab.origin;
  const secure = name => 'https://127.0.0.1:'+lab.tls[name];
  const h2 = secure('h2only');
  function route(path,f) {
    if (routes.has(path)) throw Error('duplicate fixture '+path);
    routes.set(path,f);
    return plain+path;
  }
  function page(path,body,type='text/html; charset=utf-8',wire='plain') {
    const encode = {gzip:zlib.gzipSync,br:zlib.brotliCompressSync,deflate:zlib.deflateSync}[wire];
    const bytes = encode ? encode(body) : Buffer.from(body);
    route(path,(q,r)=>{
      r.setHeader('content-type',type);
      if (encode) r.setHeader('content-encoding',wire);
      if (wire==='h2' && q.httpVersionMajor!==2) return r.end('expected h2');
      if (wire==='chunked') {
        // Odd boundaries split multibyte characters and markup.
        for (let n=0;n<bytes.length;n+=3) r.write(bytes.subarray(n,n+3));
        r.end();
      } else r.end(bytes);
    });
    return (wire==='h2'?h2:plain)+path;
  }
  return {plain,h2,secure,route,page,proxy,close:()=>Promise.all([lab.close(),proxy.close()])};
}
