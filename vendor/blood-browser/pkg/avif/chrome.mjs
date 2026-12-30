// Compare decoded pixels on opaque white, including Chrome's profile and orientation handling.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { Browser } from '../../tests/lab/cdp.mjs';
const [, , bin, ...files] = process.argv;
const browser = await Browser.launch();
try {
  const page = await browser.page({ width: 800, height: 600 });
  for (const src of files) {
    const name = path.basename(src);
    const data = fs.readFileSync(src).toString('base64');
    const result = await page.eval(`(async () => {
      const img = new Image();
      img.src='data:image/${path.extname(src).slice(1)};base64,${data}';
      try { await img.decode(); } catch { return null; }
      const w=img.naturalWidth,h=img.naturalHeight;
      const c=document.createElement('canvas');
      c.width=w; c.height=h;
      const ctx=c.getContext('2d');
      ctx.fillStyle='white'; ctx.fillRect(0,0,w,h); ctx.drawImage(img,0,0);
      const bytes=ctx.getImageData(0,0,w,h).data;
      let s='';
      for (let i=0;i<bytes.length;i+=32768) s+=String.fromCharCode(...bytes.subarray(i,i+32768));
      return [w,h,btoa(s)];
    })()`);
    if (!result) { console.log(name, 'Chrome rejected'); continue; }
    const [w,h,s] = result;
    const ref = Buffer.from(s, 'base64');
    const run = spawnSync(bin, [src, 'paint'], { timeout:15000, maxBuffer: 67108864 });
    const got = run.stdout;
    if (run.status || !run.stderr.toString().startsWith(w+' '+h+' ') || ref.length!==got.length) {
      console.log(name, w, h, 'Blood reject/size',run.status,run.stderr.toString().slice(0,100)); continue;
    }
    let exact=0, near=0, max=0, total=0;
    for (let i=0;i<got.length;i+=4) {
      let error=0;
      for (let k=i;k<i+3;k++) {
        got[k]=255-got[i+3]+Math.round(got[k]*got[i+3]/255);
        error=Math.max(error,Math.abs(ref[k]-got[k]));
      }
      got[i+3]=255;
      if (!error) exact++;
      if (error<=2) near++;
      max=Math.max(error,max); total+=error;
    }
    console.log(name, w,h, 'exact',exact,'within2',near,'of',w*h,'max',max,'mean',(total/w/h).toFixed(3));
    if (process.env.DUMP) {
      for (const [side,buf] of [['chrome',ref],['blood',got]]) {
        fs.writeFileSync(path.join(process.env.DUMP,name+'.'+side+'.rgba'),buf);
      }
    }
  }
  await page.close();
} finally { await browser.close(); }
