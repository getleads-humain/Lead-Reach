// Local Chrome pixel checks for inherited icon paints and the input bounds
// of backdrop-filter. No text or external assets in these fixtures.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {Browser,load} from '../lab/cdp.mjs';
import {decode} from '../lab/png.mjs';

const bin=process.argv[2];
if(!bin) throw Error('usage: node tests/paint/icon-backdrop.mjs BINARY');
const size={width:260,height:180};
const shape='<path d="M3 3H21V21H3Z"/>';
const icon=body=>`<svg width="48" height="48" viewBox="0 0 24 24">${body}</svg>`;
const html=`<!doctype html><style>
body{margin:0} header{height:60px;background:black}
aside{position:absolute;top:25px;width:100px;height:30px;backdrop-filter:blur(20px)}
main{margin-top:30px;background:#203044;display:flex;color:white;height:48px}
svg{display:block}
</style><header><aside style="left:20px"></aside>
<aside style="left:140px;border-radius:12px"></aside></header><main>
<span style="fill:currentColor">${icon(shape)}</span>
<span style="fill:white;color:black">${icon(shape)}</span>
<span style="fill:#ff0000;stroke:lime;stroke-width:3px;paint-order:stroke fill">
${icon('<defs fill="black"><g id="square">'+shape+'</g></defs><use href="#square"/>')}</span>
<span id="host" style="fill:currentColor;color:#00ffff"></span>
<span style="fill:lime;fill-opacity:.5;visibility:hidden">${icon('<g visibility="visible">'+shape+'</g>')}</span>
</main><script>document.getElementById('host').attachShadow({mode:'open'}).innerHTML=
  '${icon('<defs><g id="square">'+shape+'</g></defs><use href="#square"/>')}';</script>`;

function sample(b,x,y) {
  const pos=4*(y*b.w+x);
  return [...b.data.subarray(pos,pos+3)];
}
const chrome=await Browser.launch();
try {
  const page=await chrome.page(size);
  await load(page,'data:text/html,'+encodeURIComponent(html),{...size,quiet:5});
  for(const scale of [1,1.5,2]) {
    await page.send('Emulation.setDeviceMetricsOverride',{...size,deviceScaleFactor:scale,mobile:false});
    await page.eval('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(1))))');
    const ref=decode(Buffer.from((await page.send('Page.captureScreenshot')).data,'base64'));
    const res=JSON.parse(execFileSync(bin,['render','--html',html,'--outputs','screenshot','--json',
      '--width',String(size.width),'--height',String(size.height),'--scale',String(scale)],
      {timeout:20000,maxBuffer:4000000}));
    const got=decode(Buffer.from(res.data.screenshot.base64,'base64'));
    assert.equal(got.w,ref.w);
    assert.equal(got.h,ref.h);
    for(const left of [20,140]) {
      let high=0;
      for(let y=Math.ceil(25*scale);y<Math.floor(55*scale);y++) {
        for(let x=left*scale;x<(left+100)*scale;x++) {
          high=Math.max(high,...sample(got,x,y),...sample(ref,x,y));
        }
      }
      assert.equal(high,0,`backdrop leakage at ${scale}x, left=${left}`);
    }
    for(const x of [24,72,100,104,120,168,216]) {
      const px=Math.floor(x*scale), py=Math.floor(114*scale);
      const a=sample(ref,px,py), b=sample(got,px,py);
      assert.ok(a.every((v,i)=>Math.abs(v-b[i])<=1),`icon x=${x} at ${scale}x: ${b}, wanted ${a}`);
    }
    console.log(`${scale}x: two black backdrops, seven SVG samples passed`);
  }
  await page.close();
} finally {await chrome.close();}
