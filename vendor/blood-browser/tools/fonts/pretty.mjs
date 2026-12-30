// Independent line-end probe: a height check alone misses a rewrap
// which moves one word but leaves the number of lines unchanged.
import {Browser} from '../../tests/lab/cdp.mjs';
import {execFileSync} from 'node:child_process';

const sentences = [
  'word word word word',
  'Cold blue skies over a tall hill',
  'Width independent text samples will snap to a line below.',
  'Better spacing between paragraphs and short labels',
  'An old ship at sea watching the lights on the cliff',
  'Long paragraphs need several lines to judge spacing and avoid keeping a single short word on the last line.',
  'An ordinary two-word ending fits.',
  'Quiet at noon when clouds go by.',
];
let html = '<!doctype html><meta charset=utf-8><style>p{font:18px/22px Arial;margin:0;text-wrap:pretty}</style>';
for (let w=110; w<=320; w+=5) {
  for (const s of sentences) html += '<p style="width:'+w+'px">'+s+'</p>';
}
const sizes = [14.4,14.390625,14.40625,15.2,15.1875,15.203125,17.85,17.84375,17.859375,14.1,14.12,15.68,15.671875,15.6875];
for (const size of sizes) html += '<p><span style="display:inline-block;font-size:'+size+'px">ABCDEFGHIJKL0123456789</span></p>';
const read = `JSON.stringify(Array.from(document.querySelectorAll('p'),e=>{
  if (e.firstElementChild) return [e.firstElementChild.getBoundingClientRect().width];
  let r=document.createRange();r.selectNodeContents(e);
  return Array.from(r.getClientRects(),x=>x.width)
}))`;
const browser = await Browser.launch();
try {
  const page = await browser.page({width:1280,height:720});
  await page.send('Page.enable');
  const frameId = (await page.send('Page.getFrameTree')).frameTree.frame.id;
  await page.send('Page.setDocumentContent',{frameId,html});
  const ref = JSON.parse(await page.eval(read));
  const n = ref.length - sizes.length;
  if (n !== 43 * sentences.length || ref.some(x=>!x.length)) throw Error('missing reference lines');
  for (const bin of process.argv.slice(2)) {
    const raw = execFileSync(bin,['render','--html',html,'--outputs','data','--script',read],{timeout:15000});
    const rows = JSON.parse(JSON.parse(raw).data);
    if (rows.length !== ref.length) throw Error('missing output');
    const same = (i,tol)=>rows[i].length === ref[i].length && rows[i].every((x,j)=>Math.abs(x-ref[i][j])<=tol);
    let lines=0, ends=0, exact=0;
    for (let i=0; i<n; i++) {
      if (rows[i].length === ref[i].length) lines++;
      if (same(i,1/32)) ends++;
    }
    for (let i=n; i<rows.length; i++) if (same(i,0)) exact++;
    console.log(bin, 'line counts',lines+'/'+n,'widths within 1/32px',ends+'/'+n,'fractional exact',exact+'/'+sizes.length);
  }
} finally { await browser.close(); }
