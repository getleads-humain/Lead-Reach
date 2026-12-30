// CSS size adjustment changes the used face but not unitless leading.
// Run with one or more release browser binaries.
import {Browser} from '../../tests/lab/cdp.mjs';
import {execFileSync} from 'node:child_process';

const probe = `JSON.stringify((()=>{
  const results=[];
  for(const font of ['Arial','Times New Roman','Noto Sans']){
    const t=document.createElement('span');
    document.body.appendChild(t);
    t.style.display='inline-block';
    for(const value of ['none','0.5','cap-height 0.7','ch-width 0.5','from-font','0']){
      t.style.font='20px/1.5 '+font;
      t.style.fontSizeAdjust=value;
      t.textContent='0000000000';
      const r=document.createRange();
      r.selectNodeContents(t);
      const b=t.getBoundingClientRect();
      results.push([b.width,b.height,r.getBoundingClientRect().height]);
    }
  }
  return results;
})())`;
const browser=await Browser.launch();
try {
  const page=await browser.page({width:1280,height:720});
  const ref=JSON.parse(await page.eval(probe));
  if(ref.length!==18 || ref[0][0]===ref[1][0]) throw Error('reference lacks font size adjustment');
  for(const bin of process.argv.slice(2)){
    const raw=execFileSync(bin,['render','--html','<!doctype html><body>','--outputs','data','--script',probe],{timeout:15000});
    const rows=JSON.parse(JSON.parse(raw).data);
    if(rows.length!==ref.length) throw Error('missing measurement');
    const exact=ref.filter((r,i)=>r.every((v,j)=>v===rows[i][j]));
    console.log(bin, 'exact width, height and range height',exact.length+'/'+ref.length);
  }
} finally { await browser.close(); }
