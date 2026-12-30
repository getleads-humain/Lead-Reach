// Memory handoff for layout and jsperf. Only a loopback server and generated content.
// node tests/page/frame-pressure.mjs BIN [frames=12] [functions=12000] [paragraphs=5000] [data MiB=1024]
// A deliberately low cap may trap; report the allocation site, not a particular crash as an assertion.
import http from 'node:http';
import {spawn} from 'node:child_process';
const [bin='out/browser', ...a] = process.argv.slice(2);
const [frames,functions,paragraphs,limit] = [12,12000,5000,1024].map((n,i)=>Number(a[i] ?? n));
if (![frames,functions,paragraphs,limit].every(Number.isSafeInteger) ||
    frames<0 || frames>128 || functions<0 || functions>50000 || paragraphs<0 || paragraphs>50000 ||
    limit<128 || limit>4096) throw Error('bad pressure parameters');
const lib = '(function(){' + Array.from({length:functions},(_,i)=>
  'function f'+i+'(a,b){let y=(a+b)*2;return y>0?y-1:y+1}').join('') + ' window.ready=5; })();';
const main = '<!doctype html><body>' + '<iframe src="/child"></iframe>'.repeat(frames)
  + `<main></main><script>window.onload=()=>{const el=document.querySelector('main');
    el.innerHTML='<p><b>Word</b> <a href="#">link</a></p>'.repeat(${paragraphs});
    window.height=el.offsetHeight;}</script>`;
let hits=0;
const server=http.createServer((q,s)=>{
  const js=q.url==='/shared.js';
  s.setHeader('content-type',js?'text/javascript':'text/html');
  if (js) hits++;
  s.end(js?lib:q.url==='/child'?'<!doctype html><body><p>child</p><script src="/shared.js"></script>':main);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try {
  const url='http://127.0.0.1:'+server.address().port+'/';
  const cmd=spawn('sh',['-c','ulimit -d '+(limit*1024)+'; exec timeout 29 /usr/bin/time -q -f "%M KiB %e sec" "$@"',
    '_',bin,'render',url,'--json','--outputs','screenshot,data',
    '--script','[Array.from(frames).filter(f=>f.ready===5).length,document.querySelectorAll("p").length]',
    '--timeout','25000','--wait-until','networkidle']);
  const timer=setTimeout(()=>cmd.kill('SIGKILL'),32000);
  let err='',out='';
  cmd.stdout.on('data',d=>out+=d);
  cmd.stderr.on('data',d=>err+=d);
  const code=await new Promise(r=>cmd.on('close',r));
  clearTimeout(timer);
  const result=code===0?JSON.parse(out).data.data:null;
  console.log({code,hits,frames,functions,paragraphs,limit,result});
  console.log(err.split('\n').filter(l=>l.startsWith('blood trap:') || l.includes(' KiB ')).join('\n'));
  if (code!==0 || result?.[0]!==frames || result?.[1]!==paragraphs) process.exitCode=1;
} finally { server.close(); }
