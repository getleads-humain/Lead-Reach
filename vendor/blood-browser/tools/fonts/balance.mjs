// Deterministic short paragraphs: check every line end, not just height.
// Repeat below a cleared float in the same formatting context.
import {Browser} from '../../tests/lab/cdp.mjs';
import {execFileSync} from 'node:child_process';

let seed = 12345678;
function pick(n) {
  seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
  return (seed >>> 8) % n;
}
const count = 400;
const samples = Array.from({length:count},()=>{
  const width = 12 * (14 + pick(24)) + 2;
  const text = Array.from({length:5+pick(9)},()=>'v'.repeat(2+pick(10))).join(' ');
  return '<p style="width:'+width+'px">'+text+'</p>';
}).join('');
const html = '<!doctype html><meta charset=utf-8><style>body{margin:0}'+
  'p{margin:0;clear:both;font:20px/25px Noto Sans Mono;text-wrap:balance}</style>'+
  samples+'<div style="float:left;width:90px;height:30px"></div>'+samples;
const code = `JSON.stringify(Array.from(document.querySelectorAll("p"),e=>{
  let r=document.createRange();r.selectNodeContents(e);
  return Array.from(r.getClientRects(),x=>Math.round(x.width/12))
}))`;
const browser = await Browser.launch();
try {
  const page = await browser.page({width:1280,height:720});
  await page.send('Page.enable');
  const frameId = (await page.send('Page.getFrameTree')).frameTree.frame.id;
  await page.send('Page.setDocumentContent',{frameId,html});
  const ref = JSON.parse(await page.eval(code));
  if (ref.length !== count*2 || ref.some(x=>!x.length)) throw Error('missing reference lines');
  for (const bin of process.argv.slice(2)) {
    const raw = execFileSync(bin,['render','--html',html,'--outputs','data','--script',code],{timeout:15000});
    const rows = JSON.parse(JSON.parse(raw).data);
    if (rows.length !== ref.length) throw Error('missing output');
    const exact = start=>ref.slice(start,start+count).filter((line,i)=>
      line.join(',') === rows[start+i].join(',')).length;
    console.log(bin, 'matching line ends',exact(0)+'/'+count,'below float',exact(count)+'/'+count);
  }
} finally { await browser.close(); }
