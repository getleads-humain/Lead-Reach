// Sweep CJK punctuation pairs and measure the resulting line widths,
// including the opt-out and an explicit OpenType request.
import {Browser} from '../../tests/lab/cdp.mjs';
import {execFileSync} from 'node:child_process';

const text = [
  '首都です。（人口）', '。「', '（（', '。）', '。、', '。！', '。「、」', '（（あ））',
  '。あ「イ」。「や」（の）', '「気」', 'あ（い）う', 'あ、い', 'あ、、い', 'あ。。い',
  'あ）」い', 'あ」「い', 'あ「」い', 'あ（）い', 'あ（「い', 'あ・。い', 'あ：。い',
  'あ。・い', 'あ。：い', 'あ「：い', 'あ。」い', 'あ」”い', 'あ！「い', 'あ？「い',
  'あ！！い', 'あ；。い', 'あ，。い', 'あ、（い', 'あ、］い', 'あ】《い', 'あ【【い',
  'あ‘い’。', 'あ、！い', 'あ」「」（）い'
];
const modes = ['', 'text-spacing-trim:space-all', 'font-feature-settings:"chws"', 'font-feature-settings:"halt"'];
let html = '<!doctype html><meta charset=utf-8><style>body{margin:0;font:20px/25px "Noto Sans CJK JP"}span{display:inline-block}</style>';
for (const mode of modes) for (const t of text) html += "<span style='"+mode+"'>"+t+'</span><br>';
const code = 'JSON.stringify(Array.from(document.querySelectorAll("span"),e=>e.getBoundingClientRect().width))';
const browser = await Browser.launch();
try {
  const page = await browser.page({width:1280,height:720});
  await page.send('Page.enable');
  const frameId = (await page.send('Page.getFrameTree')).frameTree.frame.id;
  await page.send('Page.setDocumentContent',{frameId,html});
  const ref = JSON.parse(await page.eval(code));
  if (ref[1] !== 30 || ref[text.length+1] !== 40) throw Error('reference lacks CJK punctuation positioning');
  for (const bin of process.argv.slice(2)) {
    const raw = execFileSync(bin,['render','--html',html,'--outputs','data','--script',code],{timeout:15000});
    const rows = JSON.parse(JSON.parse(raw).data);
    if (rows.length !== ref.length) throw Error('missing output');
    for (const [j,mode] of modes.entries()) {
      const match = text.filter((_,i)=>Math.abs(rows[j*text.length+i]-ref[j*text.length+i])<=1/32);
      console.log(bin,mode||'normal',match.length+'/'+text.length);
    }
  }
} finally { await browser.close(); }
