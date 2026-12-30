// Runs an instrumented build over public, generated pages. See README.md. No recordings, no live addresses.
//   LLVM_PROFILE_FILE=DIR/%8m.profraw node bench/pgo/train.mjs INSTRUMENTED [--jobs 7]
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { generate } from '../../tests/corpus/generate.mjs';
import { serve } from '../../tests/lab/server.mjs';

const REPO = path.resolve(import.meta.dirname, '../..'), JS = path.join(REPO, 'bench/js');
const read = (f) => fs.readFileSync(path.join(JS, f), 'utf8');
const [bin] = process.argv.slice(2), at = process.argv.indexOf('--jobs'), jobs = at > 0 ? +process.argv[at + 1] : 7;
if (!bin) throw Error('expected an instrumented executable');

// A stylesheet with the mix large sites ship: utility classes, components, states, media queries, custom properties.
function sheet(n) {
  const out = [':root{--gap:8px;--ink:#223;--card:#fff;--line:rgba(0,0,0,.12)}*,*::before,*::after{box-sizing:border-box}body{margin:0;font:16px/1.5 sans-serif;color:var(--ink)}'];
  const props = ['margin-top', 'padding', 'gap', 'font-size', 'border-radius', 'width', 'line-height', 'letter-spacing'];
  for (let i = 0; i < n; i++) {
    const v = i % 40, p = props[i % props.length];
    switch (i % 10) {
      case 0: case 1: case 2: case 3: out.push(`.u-${i}{${p}:${v / 4}rem}`); break;
      case 4: out.push(`.card-${i}>.title:not(:last-child),.card-${i} .title a:hover{color:hsl(${i % 360} 50% 40%);font-weight:600}`); break;
      case 5: out.push(`.nav-${i} li:nth-child(2n+1) a[href^="/p"]{display:flex;gap:var(--gap);border:1px solid var(--line)}`); break;
      case 6: out.push(`@media (min-width:${400 + (i % 6) * 200}px){.md-${i}{display:grid;grid-template-columns:repeat(${2 + i % 4},1fr);${p}:${v}px}}`); break;
      case 7: out.push(`.btn-${i}::before{content:"";position:absolute;inset:0;background:linear-gradient(90deg,#fff${i % 10},transparent)}`); break;
      case 8: out.push(`[data-state="s${i}"] .item.active~.item,[data-kind=k${i}]{transition:opacity .2s ease,transform .3s;opacity:.${1 + i % 9}}`); break;
      default: out.push(`.list-${i} .row:first-child,.is-open .panel-${i}{box-shadow:0 1px ${v}px var(--line);background:var(--card)}`);
    }
  }
  return out.join('\n');
}
// What page scripts do beside the framework: state, markup, observers, timers, forced reads, storage, text work.
const APP = `
class Store{constructor(){this.items=new Map();this.subs=new Set()}on(f){this.subs.add(f);return()=>this.subs.delete(f)}set(k,v){this.items.set(k,{...this.items.get(k),...v,at:Date.now()});for(const f of this.subs)f(k,this.items.get(k))}get(k){return this.items.get(k)}}
const store=new Store(),log=[],esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
function merge(a,...r){for(const o of r)for(const k in o)if(Object.prototype.hasOwnProperty.call(o,k))a[k]=o[k]&&typeof o[k]==='object'&&!Array.isArray(o[k])?merge(a[k]||{},o[k]):o[k];return a}
function card(i){const c=merge({},{id:i,tags:['a'+i%7,'b'+i%5],price:{value:i*1.25,unit:'EUR'}},{title:'Item '+i});
 return \`<article class="card card-\${i*10+4} u-\${i} u-\${i+20} md-\${i*10+6}" data-kind="k\${i*10+8}" data-id="\${c.id}"><h3 class="title"><a href="/p/\${i}">\${esc(c.title)}</a></h3><p class="u-\${i%40}">\${c.tags.map(esc).join(', ')} <b>\${c.price.value.toFixed(2)}</b></p><button class="btn btn-\${i*10+7}" type="button">Add</button></article>\`}
const host=document.createElement('main');host.className='is-open';document.body.appendChild(host);
host.innerHTML=Array.from({length:120},(_,i)=>card(i)).join('');
const seen=new WeakMap();
new MutationObserver(l=>{for(const m of l)for(const n of m.addedNodes)seen.set(n,(seen.get(n)||0)+1)}).observe(host,{childList:true,subtree:true,attributes:true});
host.addEventListener('click',e=>{const b=e.target.closest('.card');if(b){b.classList.toggle('active');store.set(b.dataset.id,{open:b.classList.contains('active')})}});
store.on((k,v)=>log.push(k+':'+JSON.stringify(v)));
const cards=[...document.querySelectorAll('.card')];
cards.forEach((c,i)=>{if(i%6===0)c.querySelector('button').dispatchEvent(new MouseEvent('click',{bubbles:true}))});
for(let i=0;i<cards.length;i+=8){const r=cards[i].getBoundingClientRect(),s=getComputedStyle(cards[i]);cards[i].style.setProperty('--h',Math.round(r.height)+'px');if(s.display==='none'||cards[i].offsetWidth<0)throw Error('hidden');cards[i].setAttribute('aria-label',cards[i].textContent.trim().slice(0,20))}
let n=0;function tick(t){host.style.transform='translateY('+(n%3)+'px)';for(const c of cards.slice(n*4,n*4+4)){c.classList.toggle('list-'+(n*10+9));c.firstChild.firstChild.textContent+=n}if(++n<20)requestAnimationFrame(tick)}
requestAnimationFrame(tick);
(async()=>{for(let i=0;i<30;i++){await null;await new Promise(r=>setTimeout(r,i%3));store.set('job'+i%5,JSON.parse(JSON.stringify({i,list:cards.slice(0,9).map((c,j)=>({j,id:c.dataset.id}))})))}const words=document.body.innerText.toLowerCase().split(/\\W+/).filter(Boolean),count=words.reduce((m,w)=>(m[w]=(m[w]||0)+1,m),{});document.title=Object.entries(count).sort((a,b)=>b[1]-a[1]||(a[0]<b[0]?-1:1)).slice(0,5).map(x=>x.join('=')).join(' ')})();`;
const LIST = `var root=document.getElementById('root');function list(h){var rows=[];for(var i=0;i<100;i++)rows.push(h('li',{key:i,className:'row u-'+i,'data-i':i},'row '+i));return h('ul',null,rows)}
function checkList(){if(root.firstChild.childNodes.length!==100)throw Error('short list')}\n`;

const files = new Map([['/app.css', ['text/css', sheet(3000)]], ['/app.js', ['text/javascript', APP]]]);
for (const lib of ['react', 'react-dom', 'vue', 'jquery', 'lodash']) files.set(`/${lib}.js`, ['text/javascript', read(`fixtures/${lib}.js`)]);
const page = (scripts, extra = '') => ['text/html; charset=utf-8', `<!doctype html><meta charset=utf-8><title>Training</title><link rel=stylesheet href=/app.css><body class="u-3 nav-15"><div id=root></div>${scripts.map((s) => `<script src="${s}"></script>`).join('')}${extra}`];
for (const lib of ['react', 'vue', 'jquery', 'lodash']) {
  files.set(`/mount-${lib}.js`, ['text/javascript', LIST + read(`render/${lib}.js`)]);
  files.set(`/${lib}.html`, page([`/${lib}.js`, ...(lib === 'react' ? ['/react-dom.js'] : []), `/mount-${lib}.js`, '/app.js']));
}
files.set('/rows.html', ['text/html; charset=utf-8', fs.readFileSync(path.join(REPO, 'tests/bench/rows.html'), 'utf8')]);
const octane = 'function BenchmarkSuite(){}function Benchmark(){}function alert(m){throw Error(m)}\n';
files.set('/kernels.html', page([], fs.readdirSync(path.join(JS, 'kernels')).map((f) => `<script>(0,eval)(${JSON.stringify(read('kernels/' + f)).replaceAll('</', '<\\/')})</script>`).join('')
  + `<script>${octane}${read('fixtures/richards.js')};runRichards()</script><script>${octane}${read('fixtures/deltablue.js')};deltaBlue()</script>`));
const own = http.createServer((q, r) => { const f = files.get(q.url); r.writeHead(f ? 200 : 404, { 'content-type': f ? f[0] : 'text/plain' }); r.end(f ? f[1] : ''); });
await new Promise((ok) => own.listen(0, '127.0.0.1', ok));

const site = await serve(), base = `http://127.0.0.1:${own.address().port}`, work = [];
for (const name of ['react', 'vue', 'jquery', 'lodash']) for (let i = 0; i < 4; i++) work.push([`${base}/${name}.html`, '--width', String([390, 768, 1280, 1920][i])]);
work.push([`${base}/rows.html`], [`${base}/kernels.html`]);
for (const p of generate().pages.filter((_, i) => i % 3 === 0)) work.push([site.url(p), '--width', String(p.width), '--height', String(p.height)]);
let next = 0, failed = 0;
await Promise.all(Array.from({ length: jobs }, async () => {
  while (next < work.length) {
    const [url, ...rest] = work[next++];
    await new Promise((ok) => execFile(bin, ['render', url, '--json', '--outputs', 'screenshot,markdown,html,text', '--timeout', '20000', ...rest], { maxBuffer: 256 << 20 }, (e, out) => {
      // A page of ours whose script threw didn't train anything. The corpus has pages that throw on purpose.
      const notes = e ? [e.message] : url.startsWith(base) ? JSON.parse(out).notes || [] : [];
      if (notes.length) { failed++; console.error(url, notes.join(' ').slice(0, 300)); }
      ok();
    }));
  }
}));
console.log(`${work.length} pages, ${failed} failed`);
process.exit(failed ? 1 : 0);
