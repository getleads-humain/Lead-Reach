// Glyph outline and positioning probe. Compare each line with the lab scorer,
// trimming the blank right margin so that smaller sizes aren't easier to pass.
import {Browser} from '../../tests/lab/cdp.mjs';
import {capture} from '../../tests/lab/chrome.mjs';
import {decode, encode} from '../../tests/lab/png.mjs';
import {visual} from '../../tests/lab/score.mjs';
import {execFileSync} from 'node:child_process';
import {mkdirSync, writeFileSync} from 'node:fs';

const args = process.argv.slice(2);
const [bin, dir] = args.filter(a => !a.startsWith('--'));
if (dir) mkdirSync(dir, {recursive:true});
const shot = args.includes('--full') ? 'full' : 'viewport';
const sizes = [10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,26,28,30,32,36,40,48,64];
const width = 1280;
const browser = await Browser.launch();
try {
  for (const family of ['Arial','Times New Roman','monospace','system-ui','DejaVu Sans','Noto Sans','Noto Serif','Lato','Liberation Mono','DejaVu Sans Mono','Synth']) {
    let html = '<!doctype html><style>body{margin:0;white-space:nowrap}</style>', height = 0;
    if (family === 'Synth') html += '<style>@font-face{font-family:Synth;src:local("Liberation Sans")}</style>';
    const rows = [];
    for (const style of ['normal','bold','italic','bold italic']) for (const size of sizes) {
      const h = Math.ceil(1.6*size);
      rows.push({style,size,h,y:height});
      html += `<div style="font:${style} ${size}px/${h}px ${family};padding-left:${4+size%4/4}px">Half AV office, Tops 123. gyQw!</div>`;
      height += h;
    }
    const a = (await capture(browser,'data:text/html,'+encodeURIComponent(html),{width,height,shot})).png;
    const b = execFileSync(bin,['screenshot','--viewport',width+'x'+height,'--html',html],{timeout:15000,maxBuffer:16000000});
    if (dir) {
      writeFileSync(dir+'/'+family+'-ref.png',a);
      writeFileSync(dir+'/'+family+'.png',b);
    }
    const [ref, got] = [a,b].map(decode);
    let pass = 0, changed = 0;
    for (const {style,size,h,y} of rows) {
      const w = Math.min(width, 10+size*19);
      const crop = img => encode({w,h,data:Buffer.concat(Array.from({length:h},(_,i)=>img.data.subarray(4*width*(y+i),4*(width*(y+i)+w))))});
      const v = visual(crop(ref),crop(got));
      if (v.visual >= .99) pass++;
      else if (dir) console.log(family,style,size,v.changed,v.visual.toFixed(5));
      changed += v.changed;
    }
    console.log(family,pass+'/'+rows.length,'changed',changed);
  }
} finally { await browser.close(); }
