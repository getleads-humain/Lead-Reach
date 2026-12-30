// Diagnostic only: ordinary viewport vs captureBeyondViewport on identical
// content. This never updates lab references and isn't a replacement score.
import {Browser, load} from '../../tests/lab/cdp.mjs';
import {capture} from '../../tests/lab/chrome.mjs';
import {serve} from '../../tests/lab/server.mjs';
import {corpus} from '../../tests/corpus/corpus.mjs';
import {direct} from '../../tests/lab/engine.mjs';
import {visual} from '../../tests/lab/score.mjs';
import {decode} from '../../tests/lab/png.mjs';

const bin = process.argv[2];
const browser = await Browser.launch();
const server = await serve();
try {
  const size = {width:800,height:600};
  for (const width of [11,45,165]) {
    const page = await browser.page(size);
    try {
      const html = `<!doctype html><html dir=rtl><body style="margin:0"><div style="width:${width}px;height:40px;background:red"></div>`;
      await load(page,'data:text/html,'+encodeURIComponent(html),size);
      const left = [];
      for (const clip of [undefined,{x:0,y:0,...size,scale:1}]) {
        const {data} = await page.send('Page.captureScreenshot',{format:'png',clip,captureBeyondViewport:!!clip});
        const img = decode(Buffer.from(data,'base64'));
        let x=0;
        while (x<img.w && img.data[x*4+1]!==0) x++;
        left.push(x);
      }
      console.log('red bar width',width,'left edge (viewport, full):',...left);
    } finally { await page.close(); }
  }
  const pages = corpus({category:'text,i18n'}).filter(p=>/rtl|i18n\/(ar|he|fa)-|bidi/.test(p.id));
  let pass=0, full=0, comparable=0;
  for (const p of pages) {
    const url=server.url(p);
    const ref=await capture(browser,url,{...p,shot:'viewport'});
    const beyond=await capture(browser,url,p);
    const control=visual(ref.png,beyond.png);
    if (!control.size) {
      comparable++;
      if (control.visual>=.99) full++;
    }
    const got=await direct({bin,'visual-only':true},{...p,shot:'viewport'},url);
    const v=visual(ref.png,got.png);
    if (v.visual>=.99) pass++;
    console.log(p.id,control.size?'different sizes':control.visual.toFixed(5),v.visual.toFixed(5));
  }
  console.log(`Chrome viewport vs full at equal dimensions: ${full}/${comparable}; Blood vs Chrome viewport: ${pass}/${pages.length}`);
} finally { await browser.close(); await server.close(); }
