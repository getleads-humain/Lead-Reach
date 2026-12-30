// Compare main-document text rendering modes after one visit, with the
// identical DOM, styles, layout, images, clock and captured Chrome PNG.
import fs from 'node:fs';
import {root} from './chrome.mjs';
import {visual} from '../lab/score.mjs';
import {readJson,writeJson,quantile} from '../lab/util.mjs';

const dir=root+'/'+process.argv[2],pairs=[];
for(const r of readJson(dir+'/results.json')){
  if(r.visual==null)continue;
  const png=dir+'/'+r.id+'/got.png';
  const variants=['lcd','gray'].filter(v=>fs.existsSync(png+'.'+v+'.png'));
  if(!variants.length)continue;
  if(variants.length!==1)throw Error('Use a clean run directory');
  const v=variants[0],ref=fs.readFileSync(root+'/refs/'+r.id+'-'+r.key+'/ref.png');
  const alt=visual(ref,fs.readFileSync(png+'.'+v+'.png')).visual;
  pairs.push({id:r.id,lcd:v==='lcd'?alt:r.visual,gray:v==='gray'?alt:r.visual,
    eligible:!r.failure&&!r.soft&&!r.chromeTimeout});
}
writeJson(dir+'/pairs.json',pairs);
for(const [tag,set] of [['all',pairs],['near',pairs.filter(r=>r.gray>=.95&&r.gray<.99)]]){
  const count=f=>set.filter(f).length;
  console.log({tag,n:set.length,grayPass:count(r=>r.eligible&&r.gray>=.99),lcdPass:count(r=>r.eligible&&r.lcd>=.99),
    gained:count(r=>r.eligible&&r.gray<.99&&r.lcd>=.99),lost:count(r=>r.eligible&&r.gray>=.99&&r.lcd<.99),
    medianDelta:quantile(set.map(r=>r.lcd-r.gray),.5),
    better:count(r=>r.lcd>r.gray),worse:count(r=>r.lcd<r.gray)});
}
