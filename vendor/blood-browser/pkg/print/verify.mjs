#!/usr/bin/env node
// Run with Node 22+, poppler-utils, qpdf, and Google Chrome. No Internet.
// node pkg/print/verify.mjs path/to/blood-browser [--compare]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { generate } from '../../tests/corpus/generate.mjs';
import { Browser, load, withTimeout } from '../../tests/lab/cdp.mjs';
import { serve } from '../../tests/lab/server.mjs';
import { decode } from '../../tests/lab/png.mjs';
import { visual, textSimilarity } from '../../tests/lab/score.mjs';

const bin = path.resolve(process.argv[2] || 'out/blood-browser');
const run = promisify(execFile);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-pdf-'));
const tool = (cmd, ...args) => execFileSync(cmd, args, { timeout: 20000, encoding: 'utf8', maxBuffer: 8<<20 });
async function render(file, ...args) {
  const start = performance.now();
  await run(bin, ['pdf', ...args, '-o', file], { timeout: 30000 });
  const ms = performance.now()-start;
  tool('qpdf','--check',file);
  return { ms, bytes:fs.statSync(file).size, pages:+tool('qpdf','--show-npages',file).trim() };
}
function inspect(file) {
  const text = tool('pdftotext','-layout',file,'-');
  tool('pdftoppm','-png','-r','96',file,file);
  const pages = fs.readdirSync(temp).filter(f => f.startsWith(path.basename(file)+'-') && f.endsWith('.png')).sort();
  assert.ok(pages.length);
  return { text, pages:pages.map(f => path.join(temp,f)) };
}
async function checks() {
  const file = path.join(temp,'checks.pdf');
  const html = `<!doctype html><meta charset=utf-8><title>Office β &amp; Authors</title>
  <style>@page {size:5in 6in;margin:0.4in} body{font:18px Arial}
  @media print { .screen{display:none} h2{break-before:page} }
  h2{font-family:"Nimbus Roman"} h1{background:linear-gradient(90deg,red,orange,green);padding:10px;border-radius:20px}</style>
  <h1>First</h1><p>Office café Ω Ж</p><p><a href="https://example.test/x">link</a></p>
  <p class=screen>Hidden</p><h2>Second</h2>End.`;
  assert.equal((await render(file,'--html',html,'--header-footer','--print-background')).pages,2);
  assert.match(tool('pdfinfo',file),/360 x 432 pts/);
  assert.match(tool('pdfinfo',file),/Office β & Authors/);
  assert.match(tool('pdfinfo','-url',file),/example\.test\/x/);
  assert.match(tool('pdffonts',file),/CID TrueType.*yes\s+yes\s+yes/);
  if (fs.existsSync('/usr/share/fonts/opentype/urw-base35/NimbusRoman-Bold.otf'))
    assert.match(tool('pdffonts',file),/CID Type 0C.*yes\s+yes\s+yes/);
  const raw = fs.readFileSync(file,'latin1');
  assert.match(raw,/\/Outlines/);
  assert.match(raw,/\/Type \/Outlines \/Count 2 \/First (\d+) 0 R \/Last \1 0 R/);
  assert.match(raw,/\/ShadingType 2/);
  const [a,b] = inspect(file).text.split('\f');
  assert.match(a,/First[\s\S]*Office café Ω Ж/);
  assert.doesNotMatch(a,/Second|Hidden/);
  assert.match(b,/Second/);
  assert.match(b,/2\s*\/\s*2/);
  assert.equal((await render(file,'--html',html,'--page-ranges','2')).pages,1);
  assert.doesNotMatch(fs.readFileSync(file,'latin1'),/\/ShadingType/);
  const second = tool('pdftotext',file,'-');
  assert.doesNotMatch(second,/First/);
  assert.match(second,/Second/);

  await render(file,'--html',`<!doctype html><style>@page{size:300px 240px;margin:0}body{margin:0}
    div{transform:translate(40px,30px)}a{display:block;width:60px;height:20px;transform:scale(1.5);transform-origin:0 0}</style>
    <div><a href="https://example.test/x">link</a></div>`);
  assert.match(fs.readFileSync(file,'latin1'),/\/Subtype \/Link \/Rect \[30 135 97.5 157.5\]/);

  const table = `<!doctype html><style>@page{size:4in 4in;margin:0.25in}
    table{width:100%;border-collapse:collapse} th,td{font:18px/30px Arial;border:1px solid red}</style>
    <table><thead><tr><th><a href="https://example.test/header">Table heading</a></th></tr></thead><tbody>
    ${Array.from({ length:25 }, (_,i) => '<tr><td>Row '+i+'</td></tr>').join('')}</tbody></table>`;
  const { pages } = await render(file,'--html',table);
  assert.ok(pages > 1);
  assert.equal(tool('pdfinfo','-url',file).match(/example\.test\/header/g)?.length,pages);
  const text = tool('pdftotext','-layout',file,'-');
  assert.equal(text.match(/Table heading/g)?.length,pages);
  assert.deepEqual([...text.matchAll(/Row\s+(\d+)/g)].map(m=>+m[1]),Array.from({length:25},(_,i)=>i));
  await render(file,'--html','<!doctype html><input value=Visible><input type=password value=Sensitive>');
  const labels = tool('pdftotext',file,'-');
  assert.match(labels,/Visible/);
  assert.doesNotMatch(labels,/Sensitive/);
  await render(file,'--html','<!doctype html><p>Outside</p><svg width="300" height="90"><foreignObject width="220" height="80"><div>Inside</div></foreignObject></svg><p>After</p>');
  const embedded = tool('pdftotext',file,'-');
  assert.match(embedded,/Outside[\s\S]*Inside[\s\S]*After/);
  assert.equal(embedded.match(/Outside/g).length,1);
  await render(file,'--html','<!doctype html><div style="width:72px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">visible prefix hidden tail</div>');
  const truncated = tool('pdftotext',file,'-');
  assert.match(truncated,/vis[^\n]*…/);
  assert.doesNotMatch(truncated,/hidden|tail/);
  const small = `<!doctype html><style>@page{size:300px 120px;margin:0}body{margin:0;font:15px/20px Arial}</style>`;
  for (const [body,expected] of [
    ['<div style="height:30px;break-after:page">Top</div><div style="break-before:page;margin-top:8px">End</div>', ['Top','End']],
    ['<p style="page-break-after:always">Top</p><p style="break-after:page">End</p>', ['Top','End']],
    ['<div style="height:80px">Top</div><div style="orphans:3">A<br>B<br>C<br>D<br>E</div>', ['Top','ABCDE']],
    ['<div style="height:30px">Top</div><div style="widows:3">A<br>B<br>C<br>D<br>E<br>F</div>', ['TopABC','DEF']],
    ['<div style="height:70px">Top</div><div style="break-inside:avoid">A<br>B<br>C<br>D</div>', ['Top','ABCD']]
  ]) {
    await render(file,'--html',small+body);
    assert.deepEqual(tool('pdftotext','-layout',file,'-').split('\f').slice(0,-1).map(s=>s.replace(/\s/g,'')),expected,body);
  }
  const blocks = [70,40,60,55,80,40,70,50].map((h,i) => '<section style="break-inside:avoid;height:'+h+'px">item'+i+'</section>');
  await render(file,'--html',small+'<main style="columns:2;column-gap:4px">'+blocks.join('')+'</main><footer>End</footer>');
  const cols = tool('pdftotext','-layout',file,'-').split('\f');
  assert.deepEqual(cols[0].match(/item\d/g).sort(),['item0','item1','item2','item3']);
  assert.deepEqual(cols[1].match(/item\d/g).sort(),['item4','item5','item6','item7']);
  assert.match(cols[2],/End/);
  const jpg = fs.readFileSync(new URL('../../tests/corpus/assets/photo1.jpg',import.meta.url));
  const image = '<img width=140 height=80 src="data:image/jpeg;base64,'+jpg.toString('base64')+'">';
  await render(file,'--html',small+'<div style="height:70px">Top</div>'+image+'<div>End</div>');
  assert.ok(fs.readFileSync(file).includes(jpg));
  assert.match(tool('pdfimages','-list',file),/^\s*2\s+0\s+image.*jpeg/m);
  assert.doesNotMatch(tool('pdfimages','-list',file),/^\s*1\s+0\s+image/m);
  const paintFile = path.join(temp,'paint.pdf');
  await render(paintFile,'--print-background','--html',small+`
    <div style="width:120px;height:40px;overflow:hidden;background:blue">
    <div style="width:200px;height:40px;opacity:.5;background:red"></div></div>
    <div style="width:120px;height:40px;background:repeating-conic-gradient(red 0 25%,blue 0 50%) 0/20px 20px"></div>`);
  const {w,data} = decode(fs.readFileSync(inspect(paintFile).pages[0]));
  const pixel = (x,y) => data.subarray((y*w+x)*4,(y*w+x)*4+3);
  assert.ok(pixel(20,20)[0] > 110 && pixel(20,20)[2] > 110 && pixel(20,20)[1] < 5);
  assert.ok(pixel(150,20).every(c=>c===255));
  assert.notDeepEqual(pixel(5,45),pixel(15,45));
  assert.deepEqual(pixel(5,45),pixel(25,45));
  const policyFile = path.join(temp,'policy.pdf');
  await render(policyFile,'--html',small+`
    <div style="height:40px;background:linear-gradient(red,blue)"></div>
    <section style="print-color-adjust:exact"><div style="height:40px;background:lime"></div></section>`);
  const policy = decode(fs.readFileSync(inspect(policyFile).pages[0]));
  const rgb = y => [...policy.data.subarray(4*(y*policy.w+50),4*(y*policy.w+50)+3)];
  assert.deepEqual(rgb(20),[255,255,255]);
  assert.deepEqual(rgb(60),[0,255,0]);
  const fixed = small+`<div style="position:fixed;right:5px;bottom:5px"><a href="https://example.test/pinned">Pinned</a></div>
    <div>One</div><div style="break-before:page">Two</div><div style="break-before:page">Three</div>`;
  assert.equal((await render(file,'--html',fixed,'--page-ranges','1,3')).pages,2);
  const fixedText = tool('pdftotext','-layout',file,'-').split('\f');
  for(const s of fixedText.slice(0,2)) assert.equal(s.match(/Pinned/g)?.length,1);
  assert.match(fixedText[0],/One/);
  assert.match(fixedText[1],/Three/);
  assert.equal(tool('pdfinfo','-url',file).match(/example\.test\/pinned/g)?.length,2);
  const marginDoc = `<!doctype html><style>
    @page {size:360px 192px;margin:32px;@top-left{content:"Report"}@bottom-center{content:counter(page) " of " counter(pages);font-size:10px}}
    @page :first {@top-left {content:"Cover"}}
    @page :left {@top-right {content:"Even"}}
    div { break-before:page }</style>First<div>Second</div><div>Third</div>`;
  await render(file,'--html',marginDoc,'--page-ranges','2-3');
  const numbered=tool('pdftotext','-layout',file,'-').split('\f');
  assert.match(numbered[0],/Report[\s\S]*Even[\s\S]*Second[\s\S]*2 of 3/);
  assert.match(numbered[1],/Report[\s\S]*Third[\s\S]*3 of 3/);
  assert.doesNotMatch(numbered[1],/Even|Cover/);
  await render(file,'--html',`<!doctype html><style>
    @page {size:400px 500px;margin:50px 60px 70px 80px;
      @left-middle{content:"West"} @right-bottom{content:"East"}
      @top-left-corner{content:"North"} @bottom-right-corner{content:"South"}}
    </style>Center`,'--scale','1.5');
  const bounds = tool('pdftotext','-bbox',file,'-');
  const sideLabels = new Map([...bounds.matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(\w+)<\/word>/g)]
    .map(m=>[m[5],m.slice(1,5).map(x=>Number(x)/.75)]));
  for (const [label,x,y] of [['West',40,240],['East',370,423]]) {
    const [l,t,r,b] = sideLabels.get(label);
    assert.ok(Math.abs((l+r)/2-x)<2 && Math.abs((t+b)/2-y)<3);
  }
  assert.ok(Math.abs(sideLabels.get('North')[2]-80)<2);
  assert.ok(Math.abs(sideLabels.get('South')[0]-340)<2);
  console.log('passed: margin boxes, page counters, nested outlines, transformed and repeated links, foreignObject and print color policy');
  const sizeFile = path.join(temp,'size.pdf');
  await render(sizeFile,'--paper','legal','--landscape','--margin','0','--scale','2','--html',
    '<style>body{margin:0}div{height:500px}</style><div>A</div><div>B</div>');
  assert.match(tool('pdfinfo',sizeFile),/1008 x 612 pts/);
  assert.equal(+tool('qpdf','--show-npages',sizeFile),3);
  console.log('passed: clips, opacity, repeated gradient, orientation and scale');
  console.log('passed: joined breaks, trailing margins, widows, orphans, break-inside and unsplit JPEG passthrough');
  console.log('passed: structure, title, fonts, media, navigation, backgrounds, page ranges, numbering and repeating table headers');
}

async function compare() {
  // Two samples at fixed quantiles in 17 component categories, plus one
  // document from each of the 26 responsive site templates.
  const groups = Map.groupBy(generate().pages, p => p.category);
  const cases = [];
  for (const [k,v] of groups) {
    if (['script','broken','huge'].includes(k)) continue;
    if (k.startsWith('site-')) cases.push(v[2]);
    else for (const q of [.2,.7]) cases.push(v[Math.floor(v.length*q)]);
  }
  assert.equal(cases.length,60);
  const server = await serve();
  const results = [];
  let browser;
  try {
    browser = await Browser.launch({args:['--no-sandbox']});
    console.log('Chrome',browser.version);
    for (const test of cases) {
      const row = { id:test.id };
      results.push(row);
      try {
        const file = path.join(temp,String(results.length));
        const ref = file+'-ref.pdf', got = file+'-got.pdf';
        const url = server.url(test);
        const page = await browser.page(test);
        try {
          await load(page,url,{...test,quiet:30});
          const {data} = await withTimeout(page.send('Page.printToPDF',{
            printBackground:true, preferCSSPageSize:true, paperWidth:8.5, paperHeight:11,
            marginLeft:.4, marginTop:.4, marginRight:.4, marginBottom:.4
          }),20000,'Chrome print');
          fs.writeFileSync(ref,Buffer.from(data,'base64'));
        } finally { await page.close(); }
        Object.assign(row,await render(got,url,'--print-background',...(test.dark?['--dark']:[])));
        const a = inspect(ref), b = inspect(got);
        row.referencePages = a.pages.length;
        row.text = textSimilarity(a.text,b.text);
        row.visual = 0;
        for (let i=0;i<Math.min(a.pages.length,b.pages.length);i++) {
          row.visual += visual(fs.readFileSync(a.pages[i]),fs.readFileSync(b.pages[i])).visual;
        }
        // Missing and extra sheets receive zero.
        row.visual /= Math.max(a.pages.length,b.pages.length);
      } catch(e) { row.error = String(e).slice(0,400); process.exitCode = 1; }
      console.log(JSON.stringify(row));
    }
  } finally { if(browser) await browser.close(); await server.close(); }
  const ok = results.filter(r=>!r.error), sum = k => ok.reduce((a,r)=>a+r[k],0);
  const n = sum('pages');
  console.log(JSON.stringify({ documents:results.length, validated:ok.length, pages:n, referencePages:sum('referencePages'),
    matchingCounts:ok.filter(r=>r.pages===r.referencePages).length,
    bytesPerPage:sum('bytes')/n, msPerPage:sum('ms')/n,
    visualMean:sum('visual')/results.length, textMean:sum('text')/results.length,
    visual99:ok.filter(r=>r.visual>=.99).length, text99:ok.filter(r=>r.text>=.99).length,
    both99:ok.filter(r=>r.visual>=.99 && r.text>=.99).length }));
}
try {
  await checks();
  if (process.argv.includes('--compare')) await compare();
} finally {
  if (process.env.KEEP_PDF) console.log('outputs:',temp);
  else fs.rmSync(temp,{recursive:true,force:true});
}
