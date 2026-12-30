// Locally authored reductions, no recordings or remote requests.
// node tests/platform/production.mjs chrome|PATH
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { withPage } from './browser.mjs';
const main = http.createServer((req,res)=>{
  res.setHeader('content-type','text/html');
  res.end('<!doctype html><title>Fixture</title>');
});
const requests = new Map();
let mainOrigin = '';
// 2x1 px, red and blue.
const picture = '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="1"><path fill="#f00" d="M0 0h1v1H0z"/><path fill="#00f" d="M1 0h1v1H1z"/></svg>';
const other = http.createServer((req,res)=>{
  const path = req.url;
  requests.set(path,[req.headers['sec-fetch-mode'],req.headers.cookie || '']);
  if(path==='/blocked.js') res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  if (path === '/frame') {
    res.setHeader('content-type','text/html');
    res.end('<script>onmessage=e=>e.ports[0].postMessage(e.source===parent&&e.ports[0]===e.data.reply&&e.data.bytes.byteLength===7)</script>');
    return;
  }
  if (path.endsWith('.svg')) {
    if (path === '/open.svg') res.setHeader('access-control-allow-origin','*');
    if (path === '/mine.svg') {
      // This fixture intentionally permits credentials only for its known local
      // test origin; never reflect an arbitrary Origin request header.
      const origin = req.headers.origin;
      if (origin === mainOrigin) {
        res.setHeader('access-control-allow-origin', mainOrigin);
        res.setHeader('access-control-allow-credentials', 'true');
      }
    }
    res.setHeader('cache-control','no-store');
    res.setHeader('content-type','image/svg+xml');res.end(picture);return;
  }
  if (path === '/module.js') res.setHeader('access-control-allow-origin','*');
  res.setHeader('content-type',path === '/plain'?'text/plain':'application/javascript; charset=utf-8');
  if (path === '/throw.js') { res.end('throw new TypeError("private message")');return; }
  res.end(path === '/module.js' || path === '/no-cors.js' ? 'export const ok=42;' : 'self.ok=42;');
});
async function open(s) {
  s.listen(0,'127.0.0.1');
  await once(s,'listening');
  return 'http://127.0.0.1:'+s.address().port;
}
const origin=await open(main), remote=await open(other);
mainOrigin = origin;
try {
  await withPage(origin,async ({page})=>{
    const checks = [];
    await page('Runtime.evaluate',{expression:'document.cookie="sentinel=123; path=/"'});
    async function run(label,body,expected) {
      const expression='(async function(){const remote='+JSON.stringify(remote)+';'+body+'})()';
      const r=await page('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
      const actual=r.exceptionDetails?.exception?.description || r.result?.value;
      console.log(label,actual);
      checks.push([label,actual,expected]);
    }
    await run('frame channel',`
      const frame=document.createElement('iframe'), c=new MessageChannel(), b=new ArrayBuffer(7);
      const ready=new Promise(r=>frame.onload=r);
      frame.src=remote+'/frame';document.body.appendChild(frame); await ready;
      const result=new Promise(r=>{c.port1.onmessage=e=>r(e.data);setTimeout(()=>r(false),2000)});
      frame.contentWindow.postMessage({reply:c.port2,bytes:b},remote,[c.port2,b]);
      return b.byteLength===0 && await result;
    `,true);
    async function worker(label,script,expected,module=false) {
      await run(label,`
        const script=${JSON.stringify(script)};
        const url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}));
        const w=new Worker(url+'#job',{type:'${module?'module':'classic'}'});
        URL.revokeObjectURL(url);
        return new Promise(r=>{w.onmessage=e=>r(e.data);w.onerror=()=>r('error');setTimeout(()=>r('timeout'),2000)});
      `,expected);
    }
    await worker('classic CDN import',"importScripts('"+remote+"/classic.js');postMessage(self.ok)",42);
    await worker('resource policy',"try{importScripts('"+remote+"/blocked.js');postMessage(0)}catch(e){postMessage(e.name)}",'NetworkError');
    await worker('cross-origin exception',"try{importScripts('"+remote+"/throw.js')}catch(e){postMessage(e.name)}",'NetworkError');
    await worker('MIME rejection',"try{importScripts('"+remote+"/plain');postMessage(0)}catch(e){postMessage(e.name)}",'NetworkError');
    await worker('module CORS',"import {ok} from '"+remote+"/module.js';postMessage(ok)",42,true);
    await worker('module without CORS',"import {ok} from '"+remote+"/no-cors.js';postMessage(ok)",'error',true);
    // What a script may read back from a canvas is for the picture's server to say, once per way of asking.
    await run('crossorigin pictures on a canvas',`
      const draw=(path,cors,late)=>new Promise(done=>{
        const i=new Image();
        if(cors!==undefined&&!late) i.crossOrigin=cors;
        i.onload=()=>{
          const c=document.createElement('canvas'),g=c.getContext('2d');
          c.width=2;c.height=1;g.drawImage(i,0,0);
          try{done([...g.getImageData(0,0,2,1).data].join())}catch(e){done(e.name)}
        };
        i.onerror=()=>done('error '+i.naturalWidth);
        i.src=remote+path;
        if(late) i.crossOrigin=cors;
      });
      const out=[];
      for(const [path,cors,late] of [['/open.svg'],['/open.svg','anonymous'],['/open.svg'],['/shut.svg'],['/shut.svg','anonymous'],['/shut.svg'],
        ['/open.svg','use-credentials'],['/mine.svg','use-credentials'],['/open.svg','',true]]) out.push(await draw(path,cors,late));
      return out.join(' | ');
    `,['SecurityError','255,0,0,255,0,0,255,255','SecurityError','SecurityError','error 0','SecurityError','error 0','255,0,0,255,0,0,255,255','255,0,0,255,0,0,255,255'].join(' | '));
    assert.deepEqual(requests.get('/mine.svg'),['cors','sentinel=123']);
    assert.deepEqual(requests.get('/classic.js'),['no-cors','sentinel=123']);
    assert.deepEqual(requests.get('/module.js'),['cors','']);
    for(const [label,actual,expected] of checks) assert.equal(actual,expected,label);
  });
} finally {
  for (const s of [main,other]) { s.closeAllConnections();s.close(); }
}
