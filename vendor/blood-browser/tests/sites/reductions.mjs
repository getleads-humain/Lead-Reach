// Standalone reductions. No archives needed: even the synthetic HTTPS
// response is in memory, and the Blood probe has no live network backend.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {args,mkdir,sha,writeJson,run} from '../lab/util.mjs';
import {root,launch,visit,init} from './chrome.mjs';
import {visual} from '../lab/score.mjs';
import {decode} from '../lab/png.mjs';

const line='Directory / About us / Documentation / Contact';
const paragraph='<div>'+line+'</div>';
const cases={};
for(const [id,font] of Object.entries({
  default:'16px serif', regular:'16px/24px Arial',small:'14px/20px Arial',
  fraction:'15px/21.5px Arial', ratio:'15px/1.45 Arial', system:'16px/1.4 system-ui',
  mono:'15px/1.45 monospace', monoLiberation:'15px/1.45 "Liberation Mono"',
  monoDejaVu:'15px/1.45 "DejaVu Sans Mono"', bold:'bold 18px/23px Arial',
}))cases[id]='<style>body{font:'+font+'}</style>'+paragraph.repeat(26);
for(const [id,style] of Object.entries({
  icon:'width:1em;height:1em',auto:'height:1em',max:'max-width:1em',flex:'height:1em;flex:none',
  absolute:'position:absolute;height:1em', percent:'height:100%',
}))cases[id]='<div style="font:20px Arial;height:30px;display:flex"><svg style="'+style+
  '" viewBox="0 0 16 16"><rect width="16" height="16"/></svg></div>';
for(const [id,attr] of Object.entries({
  em:'width="1em" height="1em"',px:'width="20" height="20"',
  class:'class="square"',percent:'width="100%" height="100%"'
}))cases['attr-'+id]='<style>.square{width:1em;height:1em}</style><button style="display:flex;font-size:20px;'+
  'border:0;background:white;width:60px;height:60px;padding:0"><svg '+attr+
  ' viewBox="0 0 16 16"><rect width="16" height="16"/></svg></button>';
for(const [id,css] of Object.entries({
  direct:'background-image:linear-gradient(45deg,black,black)',
  variable:'--text:black;--ink:var(--text);background-image:linear-gradient(45deg,var(--ink),var(--ink))',
  fill:'background-color:black'
}))cases['clip-'+id]='<span style="font:bold 42px Arial;'+css+
  ';background-clip:text;-webkit-background-clip:text;color:transparent">Section heading</span>';
cases.table='<table style="border-collapse:collapse;font:15px/1.45 Arial">'+
  '<tr><td style="padding:5px;border-bottom:1px solid #ccc">Documentation</td></tr>'.repeat(20)+'</table>';

function ink(png) {
  const {w,h,data}=decode(png);
  let min=w,max=-1,rows=[],prev=-2;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    if(data[(y*w+x)*4]>160)continue;
    if(prev<y-1)rows.push(y);
    min=Math.min(min,x);max=Math.max(max,x);prev=y;
  }
  return {min,max,bottom:prev,rows};
}
const a=args();
if(!a.bin)throw Error('--bin siteprobe required');
const dir=mkdir(root+'/reductions');
mkdir(dir+'/bytes');
const fonts=execFileSync('find',['/usr/share/fonts','/usr/local/share/fonts','-type','f'],{encoding:'utf8'}).split('\n')
  .filter(x=>/\.(ttf|otf|ttc|otc|woff2?)$/i.test(x)).sort();
const browser=await launch();
try {
  for(const [id,markup] of Object.entries(cases)){
    if(a.only&&!id.includes(a.only))continue;
    const url='https://example.test/',data=Buffer.from('<!doctype html>'+markup),body=sha(data);
    const entry={url,body,status:200,headers:[{name:'content-type',value:'text/html; charset=utf-8'}]};
    fs.writeFileSync(dir+'/bytes/'+body,data);
    writeJson(dir+'/manifest.json',{url,init,fonts,resources:[entry]});
    const png=dir+'/'+id+'.png';
    const [ref,r]=await Promise.all([
      visit(browser,url,key=>key===url?{...entry,data}:null,4000,async p=>
        Buffer.from((await p.send('Page.captureScreenshot',{format:'png'})).data,'base64')),
      run(a.bin,[dir,dir+'/manifest.json',png],{timeout:8000})
    ]);
    if(r.code!==0)throw Error(id+': '+r.stderr.slice(0,200));
    fs.writeFileSync(dir+'/'+id+'-ref.png',ref);
    const got=fs.readFileSync(png);
    console.log(JSON.stringify({id,changed:visual(ref,got).changed,chrome:ink(ref),blood:ink(got)}));
  }
} finally {await browser.close();}
