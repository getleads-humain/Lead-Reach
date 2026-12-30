// Wrap complete words from the local ICU lists used by gen_sea_words.py.
// node tools/fonts/sea-wrap.mjs DICT_DIR BIN [BIN...]
import {Browser} from '../../tests/lab/cdp.mjs';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const [dir,...bins]=process.argv.slice(2);
let state=Number(process.env.WRAP_SEED || 0x9312367);
const pick=n=>{
  state=(Math.imul(state,1664525)+1013904223)>>>0;
  return (state>>>8)%n;
};
const scripts=[
  ['km','Khmer','khmerdict.txt',0x1780,0x17ff],
  ['my','Myanmar','burmesedict.txt',0x1000,0x109f],
];
// One line can have multiple rectangles when scripts change. Collect the
// total width on each baseline. Changing the break changes that width.
const read=`JSON.stringify(Array.from(document.querySelectorAll('p'),e=>{
  const r=document.createRange(), lines=[], top=e.getBoundingClientRect().y;
  r.selectNodeContents(e);
  for(const q of r.getClientRects()){
    if(q.width<.01)continue;
    const i=Math.floor((q.y-top+10)/36);
    lines[i]=(lines[i]||0)+q.width;
  }
  return lines;
}))`;
const browser=await Browser.launch();
try {
  const page=await browser.page({width:800,height:720});
  await page.send('Page.enable');
  const frameId=(await page.send('Page.getFrameTree')).frameTree.frame.id;
  for(const [lang,font,file,first,last] of scripts){
    const words=fs.readFileSync(path.join(dir,file),'utf8').trim().split(/\r?\n/).map(x=>x.trim())
      .filter(x=>x&&Array.from(x,c=>c.charCodeAt(0)).every(n=>n>=first&&n<=last));
    for(const sep of ['',' ']){
      let html='<!doctype html><meta charset=utf-8><style>p{margin:0;font:16px/36px Noto Sans '+font+'}</style>';
      for(let i=0;i<120;i++){
        const s=Array.from({length:12},()=>words[pick(words.length)]).join(sep);
        html+='<p lang="'+lang+'" style="width:'+(120+110*(i%3))+'px">'+s+'</p>';
      }
      await page.send('Page.setDocumentContent',{frameId,html});
      const ref=JSON.parse(await page.eval(read));
      if(ref.length!==120 || ref.some(x=>!x.length))throw Error('missing reference lines');
      for(const bin of bins){
        const raw=execFileSync(bin,['render','--html',html,'--viewport','800x720','--outputs','data','--script',read],
          {timeout:20000,maxBuffer:16000000});
        const got=JSON.parse(JSON.parse(raw).data);
        if(got.length!==ref.length)throw Error('missing paragraphs');
        const height=ref.filter((r,i)=>r.length===got[i].length).length;
        const same=ref.filter((r,i)=>r.length===got[i].length&&r.every((v,j)=>Math.abs(v-got[i][j])<.1)).length;
        console.log(lang,sep?'spaced':'joined',bin,'line count',height+'/120','all widths within 0.1px',same+'/120');
      }
    }
  }
} finally { await browser.close(); }
