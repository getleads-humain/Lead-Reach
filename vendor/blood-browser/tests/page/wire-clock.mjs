import http2 from 'node:http2';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {certs} from '../lab/certs.mjs';

const exec=promisify(execFile),bin=process.argv[2];
const server=http2.createSecureServer(certs().server.good);
server.on('stream',(stream,headers)=>{
  if(headers[':path']==='/'){
    stream.respond({':status':200,'content-type':'text/html'});
    stream.end(`<body>pending<script>
      onload=async()=>{
        const replies=await Promise.all(['/left','/right'].map(path=>fetch(path).then(r=>r.text())));
        document.body.textContent=replies.join('');
      }
    </script>`);
    return;
  }
  setTimeout(()=>{
    stream.respond({':status':200,'content-type':'text/plain'});
    stream.end(headers[':path'].slice(1));
  },90);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{
  const args=['text','https://127.0.0.1:'+server.address().port+'/','--insecure','--json','--timings'];
  for(const trace of ['1','0']){
    const {stdout}=await exec(bin,args,{timeout:8500,env:{...process.env,BLOOD_LOAD_TRACE:trace}});
    const r=JSON.parse(stdout);
    assert.equal(r.content.trim(),'leftright');
    const requests=new Map();
    for(const [key,value] of Object.entries(r.timings)){
      if(!key.startsWith('wire.'))continue;
      const [,id,group,socket,rank,parallel,reused,resumed,cross,h2,hops,phase]=key.split('.');
      assert.equal(h2,'true');
      assert.ok(!key.includes('left')&&!key.includes('right'));
      if(!requests.has(id))requests.set(id,{socket,rank:+rank,parallel:+parallel,reused});
      requests.get(id)[phase]=value;
    }
    const rows=[...requests.values()];
    if(trace==='0'){assert.equal(rows.length,0);continue}
    assert.equal(rows.length,3);
    assert.equal(new Set(rows.map(r=>r.socket)).size,1);
    assert.equal(rows.filter(r=>r.reused==='true').length,2);
    assert.ok(rows.some(r=>r.parallel>0));
    for(const r of rows){
      assert.ok(r.open<=r.dns&&r.dns<=r.tcp&&r.tcp<=r.ready);
      assert.ok(Math.max(r.ready,r.queue)<=r.send&&r.send<=r.head);
    }
    assert.ok(r.timings['task network']>0);
  }
  console.log('transport clock: H2 reuse, multiplexing, phase order and opt-out passed');
}finally{server.close()}
