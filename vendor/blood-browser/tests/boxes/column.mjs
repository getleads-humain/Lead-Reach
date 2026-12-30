// node tests/boxes/column.mjs BROWSER FIRST COUNT: random flex columns with items of fixed height, box by box against Chrome.
// Env: PLAYWRIGHT (path of playwright-core), CHROME, SHOW. Four of seeds 0 to 5999 differ: columns of unknown height that wrap,
// with a flexible item that has a ratio.
import fs from 'node:fs'; import { execFileSync } from 'node:child_process'; import { createRequire } from 'node:module';
const [bin,first,count]=process.argv.slice(2); const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT||'playwright-core');
function rng(s){return()=>{s=Math.imul(s^s>>>15,s|1);s^=s+Math.imul(s^s>>>7,s|61);return((s^s>>>14)>>>0)/4294967296}}
function make(seed){const r=rng(seed*7919+13),p=(a)=>a[Math.floor(r()*a.length)];let id=0;
 const inner=(d)=>{const k=p(['q','q','pct','two','nest','text','min']);const h=p([20,45,60,95]);
  if(k==='q')return `<div style="height:${h}px"></div>`; if(k==='pct')return `<div style="height:${p([50,100,150])}%"><div style="height:${h}px"></div></div>`;
  if(k==='two')return `<div style="height:${h}px;margin:${p([0,5,10])}px 0"></div><div style="height:${p([10,30])}px"></div>`;
  if(k==='text')return `<div style="font:10px/16px Arial;width:${p([40,90])}px">some words that wrap here</div>`;
  if(k==='min')return `<div style="height:100%;min-height:${h}px"></div>`;
  return d>1?'':`<div class=x style="${item(d+1)}">${inner(d+1)}</div>`};
 const item=(d)=>{let s=`height:${p([80,120,120,200])}px;`;s+=p(['','','display:flex;','display:grid;','display:flex;flex-direction:column;','display:flow-root;','display:inline-block;']);
  s+=p(['','','','padding:7px 0;','border:3px solid;','box-sizing:border-box;padding:10px 0;','margin:6px 0;']);s+=p(['','','','flex-shrink:0;','flex-shrink:2;','flex-basis:0;','flex-basis:150px;','flex:1 1 60px;','flex:1;']);
  s+=p(['','','','min-height:30px;','min-height:100px;','max-height:70px;','overflow:hidden;','min-height:0;','aspect-ratio:2;','max-height:90%;','min-height:50%;']);return s};
 const n=1+Math.floor(r()*3);let body='';for(let i=0;i<n;i++)body+=`<div class=x style="${item(0)}">${inner(0)}</div>`;
 body=p([`<div style="height:40px;flex-shrink:0"></div>`,`<div style="height:40px"></div>`,''])+body;
 return `<div class=c style="display:flex;flex-direction:${p(['column','column','column-reverse'])};width:200px;${p(['height:120px;','height:120px;','height:60px;','max-height:130px;','min-height:300px;height:100px;','height:250px;'])}${p(['','','gap:8px;','flex-wrap:wrap;','align-items:flex-start;'])}">${body}</div>`}
const READ=`JSON.stringify([...document.querySelectorAll('.c')].map(c=>{const o=c.getBoundingClientRect();return [...c.querySelectorAll('.x')].map(e=>{const r=e.getBoundingClientRect();return [r.left-o.left,r.top-o.top,r.width,r.height].map(v=>Math.round(v*100)/100)})}))`;
const b=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--disable-lcd-text']});const tab=await b.newPage();
let bad=0;const shown=[];for(let i=+first;i<+first+ +count;i+=250){const cs=Array.from({length:Math.min(250,+first+ +count-i)},(_,k)=>make(i+k));const f=`/tmp/column-${i}.html`;fs.writeFileSync(f,'<!doctype html><style>body{margin:0}.c{margin-bottom:400px;position:relative}</style>'+cs.join('\n'));
 await tab.goto('file://'+f);const want=JSON.parse(await tab.evaluate(READ));let got=execFileSync(bin,['eval','file://'+f,READ],{encoding:'utf8',maxBuffer:1<<28});got=JSON.parse(got);if(typeof got==='string')got=JSON.parse(got);
 want.forEach((w,k)=>{const g=got[k];if(!g||w.some((r,j)=>r.some((v,q)=>Math.abs(v-g[j][q])>0.6))){bad++;shown.push([cs[k].length,cs[k],JSON.stringify(w),JSON.stringify(g)])}});fs.unlinkSync(f)}
await b.close();shown.sort((a,b)=>a[0]-b[0]);console.log(`${count} containers, ${bad} differ`);for(const x of shown.slice(0,+(process.env.SHOW||12)))console.log(x[1]+'\n  Chrome '+x[2]+'\n  ours   '+x[3]);
