// Local, deterministic filter workload. Compare both the pixels and the
// engine's own paint time (not time spent in the CLI or PNG encoder).
import {execFileSync} from 'node:child_process';
import {Browser,load} from '../lab/cdp.mjs';
import {visual} from '../lab/score.mjs';

const bins=process.argv.slice(2);
if(!bins.length) throw Error('usage: node tests/paint/blur.mjs BINARY ...');
const cases={
  wide:`<style>body{margin:0}div{position:absolute;background:linear-gradient(120deg,#ff7c42,#2237be);
    width:1700px;height:930px;left:-410px;top:-320px;filter:blur(80px)}
    div+div{left:710px;top:380px;background:#db116b;border-radius:200px}
    div+div+div{left:-1050px;top:490px;background:#32eeaa;border-radius:100%}</style>
    <div></div><div></div><div></div>`,
  translated:`<style>i{display:inline-block;width:90px;height:80px;margin:80px 38px;
    transform:translateZ(0);filter:blur(32px);background:#239}</style>${'<i></i>'.repeat(12)}`
};
const b=await Browser.launch();
try {
  for(const [name,markup] of Object.entries(cases)) {
    const html='<!doctype html>'+markup;
    const size={width:1280,height:720};
    const p=await b.page(size);
    try {
      await load(p,'data:text/html,'+encodeURIComponent(html),{...size,quiet:5});
      const ref=Buffer.from((await p.send('Page.captureScreenshot')).data,'base64');
      for(const bin of bins) {
        const times=[];
        let png;
        for(let i=0;i<5;i++) {
          const r=JSON.parse(execFileSync(bin,['render','--outputs','screenshot','--html',html,'--timings','--json'],
            {timeout:30000,maxBuffer:16000000}));
          times.push(r.timings.paint/1000);
          png=Buffer.from(r.data.screenshot.base64,'base64');
        }
        times.sort((a,b)=>a-b);
        console.log(name,bin,'median paint ms',times[2].toFixed(2),'visual',visual(ref,png).visual.toFixed(5));
      }
    } finally {await p.close();}
  }
} finally {await b.close();}
