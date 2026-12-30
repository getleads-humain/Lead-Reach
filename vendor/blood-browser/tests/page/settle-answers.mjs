// Which answers the default wait is for, with a local server that takes its time.   node tests/page/settle-answers.mjs PATH
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import assert from 'node:assert/strict';
import http from 'node:http';
const exec=promisify(execFile),bin=process.argv[2];
const words='Enough words to call this a page with something on it, twice as many as a heading has, and then a few more. ';
const page=(body,js='')=>`<!doctype html><title>t</title><body>${body}<script>const main=document.querySelector('main');${js}</script>`;
const full=`<h1>Title</h1><p>${words.repeat(3)}</p><main></main>`;
let port;
const other=()=>`http://localhost:${port}`;
// name: [document, how long answers take, what the output has to hold or not, at least / at most this many ms after load]
const cases={
  button:[page(full,`fetch('/slow').then(r=>r.text()).then(()=>{main.innerHTML='<button>Log in</button>'})`),'!Log in',0,400],
  shell:[page('<main></main>',`fetch('/slow').then(r=>r.text()).then(()=>{main.textContent='arrived '+'x '.repeat(200)})`),'arrived',500,1200],
  cover:[page(`${full}<div id=c class=loader style="position:fixed;inset:0;background:#fff"></div>`,`fetch('/slow').then(()=>{c.remove();main.textContent='uncovered'})`),'uncovered',500,1200,'screenshot'],
  sign:[page(full,`main.innerHTML='<i class=price-loader style="display:block;width:30px;height:30px"></i>';fetch('/slow').then(()=>{main.textContent='from 209'})`),'from 209',500,1200,'screenshot'],
  gains:[page(full,`const more=n=>fetch('/quick').then(r=>r.text()).then(()=>{main.insertAdjacentHTML('beforeend','<p>part '+n+' ${words}</p>');if(n<4)more(n+1)});more(1)`),'part 4',300,1500],
  keepalive:[page('<main>x</main>',`fetch('/slow',{method:'POST',body:'1',keepalive:true}).then(r=>{window.s=r.status})`),'x',0,120],
  opaque:['','x',0,120],
  pixel:[page('<main>x</main>',`onload=()=>setTimeout(()=>{new Image().src='/slow.gif'},5)`),'x',0,120,'screenshot'],
  scripts:[page(full,`onload=()=>setTimeout(()=>{const next=n=>{const s=document.createElement('script');s.src='/part'+n+'.js';document.body.append(s)};window.done=n=>{if(n<5)next(n+1);else main.textContent='own code ran'};next(1);fetch('/slow')},5)`),'own code ran',400,1800],
  reload:[`<!doctype html><title>t</title><script>if(!sessionStorage.x)document.write('<p>${words.repeat(3)}</p>');else document.write('<p>second page</p>');if(!sessionStorage.x)fetch('/quick').then(r=>r.text()).then(()=>{sessionStorage.x=1;location.reload()})</script>`,'second page',80,900],
};
const server=http.createServer((q,s)=>{
  const u=q.url.split('?')[0],late=(ms,type,body)=>setTimeout(()=>{s.writeHead(200,{'content-type':type,'access-control-allow-origin':'*'});s.end(body)},ms);
  const c=cases[u.slice(1)];
  if(c)return late(0,'text/html',c[0]);
  if(u==='/slow')return late(600,'text/plain','ok');
  if(u==='/slow.gif')return late(600,'image/gif',Buffer.from('R0lGODlhAQABAAAAACw=','base64'));
  if(u==='/quick')return late(90,'text/plain','ok');
  const m=/^\/part(\d)\.js$/.exec(u);if(m)return late(110,'text/javascript',`done(${m[1]})`);
  s.writeHead(404);s.end();
});
await new Promise(r=>server.listen(0,r));port=server.address().port;
let bad=0;
try{
  cases.opaque[0]=page('<main>x</main>',`fetch('${other()}/slow',{mode:'no-cors'}).then(()=>{})`);
  for(const [name,[,want,least,most,what='text']] of Object.entries(cases)){
    const {stdout}=await exec(bin,['render','--outputs',what+',data','--script','document.body.innerText','--json','--timings',`http://127.0.0.1:${port}/${name}`],{timeout:9000,maxBuffer:1<<26});
    const j=JSON.parse(stdout),text=j.data.data,span=Math.round((j.timings['settle span']||0)/1000),has=text.includes(want.replace(/^!/,''))!==want.startsWith('!');
    const ok=has&&span>=least&&span<=most;if(!ok)bad++;
    console.log(ok?'ok  ':'FAIL',name.padEnd(10),String(span).padStart(5),'ms after load',ok?'':`want ${want} within ${least} to ${most}, got ${JSON.stringify(text.slice(-80))}`);
  }
}finally{server.closeAllConnections();server.close()}
assert.equal(bad,0);
