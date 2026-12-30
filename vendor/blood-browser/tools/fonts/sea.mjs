// Independent Khmer and Myanmar glyph strips. A width-only check misses
// an incorrectly ordered medial or a misplaced mark on a substituted base.
import {Browser} from '../../tests/lab/cdp.mjs';
import {visual} from '../../tests/lab/score.mjs';
import {execFileSync} from 'node:child_process';

const samples = [
  ['Khmer', 'កខគឃងចឆជឈញដឋឌឍណតថទធនបផពភមយរលវសហអ',
    'សុខភាព សៀវភៅ កម្ពុជា សួស្តី ខ្ញុំ ទៅ សាលារៀន ទីក្រុង ការសិក្សា ភាសាខ្មែរ'],
  ['Myanmar', 'ကခဂဃငစဆဇဈညဋဌဍဎဏတထဒဓနပဖဗဘမယရလဝသဟအ',
    'ကျောင်းသား မြန်မာ စာအုပ် ပညာ အလုပ် ကျောင်း မင်္ဂလာပါ စာကြည့်တိုက် စက္ကူ'],
];
const sizes = [10,11,12,13,14,15,16,17,18,19,20,22,24,28,32,36,40,44,48,52];
const width=1400, height=sizes.length*160;
const measure='JSON.stringify(Array.from(document.querySelectorAll("span"),t=>t.getBoundingClientRect().width))';
const browser=await Browser.launch();
try {
  const page=await browser.page({width,height});
  await page.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  await page.send('Page.enable');
  const frameId=(await page.send('Page.getFrameTree')).frameTree.frame.id;
  for (const [family,alphabet,words] of samples) {
    let html='<!doctype html><meta charset=utf-8><style>body{margin:0}div{white-space:nowrap;height:80px}</style>';
    for (const size of sizes) for (const text of [alphabet,words]) {
      html+='<div style="font:'+size+'px/80px Noto Sans '+family+'"><span>'+text+'</span></div>';
    }
    await page.send('Page.setDocumentContent',{frameId,html});
    await page.eval('document.fonts.ready.then(()=>1)');
    const ref=Buffer.from((await page.send('Page.captureScreenshot',{format:'png'})).data,'base64');
    const widths=JSON.parse(await page.eval(measure));
    for (const bin of process.argv.slice(2)) {
      const raw=execFileSync(bin,['render','--json','--html',html,'--viewport',width+'x'+height,
        '--outputs','screenshot,data','--script',measure],{timeout:20000,maxBuffer:16000000});
      const data=JSON.parse(raw).data, got=JSON.parse(data.data);
      if (got.length!==widths.length) throw Error('missing lines');
      const good=widths.filter((w,i)=>Math.abs(w-got[i])<=1/32);
      const score=visual(ref,Buffer.from(data.screenshot.base64,'base64'));
      console.log(bin,family,'widths within 1/32px',good.length+'/'+got.length,'changed pixels',score.changed);
    }
  }
} finally { await browser.close(); }
