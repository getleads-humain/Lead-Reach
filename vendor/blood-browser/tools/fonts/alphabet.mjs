// Independent glyph cells complement ink.mjs. A single line can reward
// oversnapping an individual bar without testing the rest of the alphabet.
import {Browser} from '../../tests/lab/cdp.mjs';
import {capture} from '../../tests/lab/chrome.mjs';
import {decode,encode} from '../../tests/lab/png.mjs';
import {visual} from '../../tests/lab/score.mjs';
import {execFileSync} from 'node:child_process';

const families=['Arial','Times New Roman','DejaVu Sans','Noto Sans','Noto Serif','Lato','Liberation Mono','DejaVu Sans Mono'];
const letters='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789,.-!?';
const styles=['normal','bold','italic','italic bold'];
const cell=24, width=cell*letters.length, height=cell*8*styles.length;
const bins=process.argv.slice(2);
if(!bins.length) throw Error('usage: node tools/fonts/alphabet.mjs BEFORE AFTER');
// Keep the same line placement in the broad (9–16px) and small
// (10–13px) scores. Only remove whole rows of cells.
function small(png) {
  const img=decode(png), parts=[];
  if(img.w!==width || img.h!==height) throw Error('unexpected strip size');
  const stride=cell*4*width;
  for(let i=0;i<styles.length;i++) parts.push(img.data.subarray((8*i+1)*stride,(8*i+5)*stride));
  return encode({w:width,h:height/2,data:Buffer.concat(parts)});
}
const totals=bins.map(()=>[0,0]);
const browser=await Browser.launch();
try {
  for(const family of families) {
    let html='<!doctype html><style>body{margin:0;white-space:nowrap}i{font-style:inherit;display:inline-block;width:24px}</style>';
    for(const style of styles) for(let size=9;size<=16;size++) {
      html+='<div style="font:'+style+' '+size+'px/24px '+family+'">'+
        [...letters].map(x=>'<i>'+x+'</i>').join('')+'</div>';
    }
    const ref=(await capture(browser,'data:text/html,'+encodeURIComponent(html),{width,height,shot:'full'})).png;
    const narrow=small(ref);
    for(const [i,bin] of bins.entries()) {
      const got=execFileSync(bin,['screenshot','--viewport',width+'x'+height,'--html',html],
        {timeout:18000,maxBuffer:16000000});
      const all=visual(ref,got).changed, tiny=visual(narrow,small(got)).changed;
      totals[i][0]+=all;
      totals[i][1]+=tiny;
      console.log(bin,family,'changed',all,'small',tiny);
    }
  }
  for(const [i,bin] of bins.entries()) console.log(bin,'total changed',totals[i][0],'small',totals[i][1]);
} finally { await browser.close(); }
