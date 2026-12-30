// Self-contained local resource and image tests. No production inputs.
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createServer} from 'node:http';
import {promisify} from 'node:util';
import {Browser,load} from '../lab/cdp.mjs';
import {visual} from '../lab/score.mjs';

const bin=process.argv[2];
if(!bin) throw Error('usage: node tests/paint/resources.mjs BINARY');
const sprite='<svg xmlns="http://www.w3.org/2000/svg"><symbol id="tile" viewBox="0 0 30 30"><path d="M2 28L15 2L28 28Z" fill="currentColor"/></symbol><symbol id="round" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/></symbol></svg>';
const widths=[100,200,300,400,800];
const svgByWidth=new Map(widths.map(width=>[width, '<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="50"><rect width="100%" height="100%" fill="purple"/></svg>']));
const images=['auto, 50vw','calc(50vw - 120px)','min(60vw, 350px)'].map((sizes,i)=>{
  const srcset=widths.map(w=>`/slot${i}/${w}.svg ${w}w`).join(', ');
  return `<img loading="lazy" sizes="${sizes}" srcset="${srcset}" style="display:block;width:145px;height:40px">`;
});
const markup=`<!doctype html><body style="margin:0">
<svg width="230" height="128"><use x="12" y="12" href="sheet.svg#tile" width="104" height="104" color="red"/><use x="115" y="10" xlink:href="sheet.svg#round" width="92" height="92" fill="green"/></svg>
${images.join('')}
<div style="display:flex;background:#eee">
  <img src="/slot4/200.svg" style="width:220px;height:80px;object-fit:none">
  <img srcset="/slot4/200.svg 2x" style="width:220px;height:80px;object-fit:none">
  <img srcset="/slot4/200.svg 2x" style="width:220px;height:80px;object-fit:scale-down">
</div>
<script>
window.pending=[new Image(),new Image()];
pending[0].setAttribute('src','/slot3/200.svg');
pending[1].srcset='/slot4/200.svg 2x';
</script></body>`;
let sheets=0;
const server=createServer((req,res)=>{
  const slot=/^\/slot(\d+)\/(\d+)\.svg$/.exec(req.url);
  if(req.url==='/') {res.setHeader('content-type','text/html');res.end(markup);return;}
  res.setHeader('content-type','image/svg+xml');
  if(req.url==='/sheet.svg') {sheets++;res.end(sprite);return;}
  const width=slot && Number(slot[2]);
  const svg=svgByWidth.get(width);
  if(slot && Number(slot[1]) >= 0 && Number(slot[1]) <= 4 && svg) {res.end(svg);return;}
  res.writeHead(404);res.end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port+'/';
const inspect='[...document.images,...pending].map(e=>[e.complete,e.naturalWidth,e.currentSrc.split("/").pop()])';
const browser=await Browser.launch({offline:false});
try {
  const size={width:800,height:360};
  const page=await browser.page(size);
  await load(page,url,{...size,quiet:200});
  const expected=await page.eval(inspect);
  const ref=Buffer.from((await page.send('Page.captureScreenshot')).data,'base64');
  await page.close();
  sheets=0;
  const r=await promisify(execFile)(bin,['render','--outputs','screenshot,data','--viewport','800x360',
    '--wait-until','networkidle','--script',inspect,'--json',url],{timeout:15000,maxBuffer:16000000});
  const {data}=JSON.parse(r.stdout);
  assert.deepEqual(data.data,expected);
  assert.equal(sheets,1);
  const agreement=visual(ref,Buffer.from(data.screenshot.base64,'base64')).visual;
  console.log('image selections:',expected.length,'sprite requests:',sheets,'visual:',agreement);
  assert(agreement>=.99);
} finally {await browser.close();server.close();}
