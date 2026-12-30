// Exercise CSS zoom in both coordinate systems: layout sizes returned by
// CSSOM are local, whereas the screen rectangles include ancestor zoom.
import {Browser} from '../../tests/lab/cdp.mjs';
import {execFileSync} from 'node:child_process';

const html = `<!doctype html><meta charset=utf-8><style>
 body{margin:0}div{width:200px;margin-left:10px;font:20px/1.5 Arial;letter-spacing:1px}
 p{width:50%;margin:0;padding:4px;border:2px solid}i{display:inline-block;font:inherit;width:3em}
</style>` + ['0.7','2','125%','0','normal'].map(z=>
  '<div style="zoom:'+z+'"><p><span>Hello</span><i style="zoom:50%">hi</i></p></div>').join('');
const measure = `JSON.stringify(Array.from(document.querySelectorAll('div,p,span,i'),e=>{
 const b=e.getBoundingClientRect(),s=getComputedStyle(e);
 return [e.currentCSSZoom,s.zoom,s.fontSize,s.width,s.paddingLeft,s.borderLeftWidth,
  +b.x.toFixed(2),+b.width.toFixed(2),+b.height.toFixed(2),e.offsetWidth,e.clientWidth,
  e.offsetLeft,e.offsetParent?.localName]
}))`;
const browser=await Browser.launch();
try {
  const page=await browser.page({width:1280,height:720});
  await page.send('Page.enable');
  const frameId=(await page.send('Page.getFrameTree')).frameTree.frame.id;
  await page.send('Page.setDocumentContent',{frameId,html});
  const ref=JSON.parse(await page.eval(measure));
  if(ref.length!==20 || ref[4][7]!==400) throw Error('reference lacks zoom');
  for(const bin of process.argv.slice(2)){
    const raw=execFileSync(bin,['render','--html',html,'--outputs','data','--script',measure],{timeout:15000});
    const rows=JSON.parse(JSON.parse(raw).data);
    if(rows.length!==ref.length) throw Error('missing measurement');
    const exact=ref.filter((r,i)=>r.every((v,j)=>v===rows[i][j]));
    console.log(bin, 'matching CSS and layout metrics',exact.length+'/'+ref.length);
  }
} finally { await browser.close(); }
