// Local supplemental visual probes: the generated color suite does not
// exercise an opted-in dark document. No recordings or network resources.
import {execFileSync} from 'node:child_process';
import {Browser,load} from '../lab/cdp.mjs';
import {visual} from '../lab/score.mjs';

const bins=process.argv.slice(2);
if (!bins.length) throw Error('usage: node tests/paint/scheme.mjs BINARY ...');
const cases=[
  ['normal', ''],
  ['meta', '<meta name=color-scheme content=dark>'],
  ['choice', '<meta name=color-scheme content="light dark">'],
  ['override', '<meta name=color-scheme content=dark><style>:root{color-scheme:light}</style>'],
  ['root', '<style>html{color-scheme:only dark}</style>'],
  ['subtree', '<style>section{color-scheme:dark}</style>'],
  ['inverse', '<style>html{color-scheme:dark}section{color-scheme:light}</style>'],
  ['alpha', '<style>:root{color-scheme:dark}body{background:#ff884440}</style>'],
];
const size={width:400,height:240};
const scores=bins.map(()=>0);
const b=await Browser.launch();
try {
  for (const dark of [false,true]) for (const [name,head] of cases) {
    const html='<!doctype html>'+head+`
      <style>body{margin:12px;font:16px Arial}section{padding:10px;background:Canvas;color:CanvasText}
      div{border:6px solid ButtonFace;background:Field;color:FieldText;height:45px}
      aside{height:36px;background:light-dark(#eea,#339)}
      @media(prefers-color-scheme:dark){aside{border-left:80px solid #636}}</style>
      Policy <a href="#">link</a><section><div>Field</div><aside></aside></section>`;
    const p=await b.page(size);
    try {
      const r=await load(p,'data:text/html,'+encodeURIComponent(html),{...size,dark,quiet:5});
      if(!r.settled) throw Error('reference not settled');
      const ref=Buffer.from((await p.send('Page.captureScreenshot')).data,'base64');
      const row=bins.map((bin,i)=>{
        try {
          const got=execFileSync(bin,['screenshot','--html',html,'--viewport','400x240',...(dark?['--dark']:[])],{timeout:10000});
          const v=visual(ref,got).visual;
          if(v>=.99) scores[i]++;
          return v.toFixed(5);
        } catch {return 'error';}
      });
      console.log(dark?'dark':'light',name,...row);
    } finally {await p.close();}
  }
} finally {await b.close();}
bins.forEach((bin,i)=>console.log(bin,scores[i]+'/'+(2*cases.length)));
