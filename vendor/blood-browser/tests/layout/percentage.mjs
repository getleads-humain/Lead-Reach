// Replaced sizes after loading a real intrinsic size; the static probe
// cannot supply it. Run from the repository root with a release binary.
import {execFileSync} from 'node:child_process';
import {Browser} from '../lab/cdp.mjs';

const bin = process.argv[2];
if (!bin) throw Error('usage: node tests/layout/percentage.mjs BIN');
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="360" height="120"><rect width="360" height="120"/></svg>';
const pic='data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64');
const labels=[], cases=[];
for (const parent of ['height:50%','height:75%;box-sizing:border-box;padding:4px','max-height:50%','height:100%;max-height:50%','height:40px','height:auto']) {
  for (const child of ['height:100%','max-height:100%','height:50%','height:100%;max-height:100%','height:auto']) {
    for (const display of ['block','flex']) {
      labels.push([parent,child,display].join(' / '));
      cases.push(`<div style="width:300px;height:80px;display:flex;align-items:center">
        <a style="display:${display};align-items:center;${parent}"><img style="display:block;max-width:100%;${child}" src="${pic}"></a>
      </div>`);
    }
  }
}
const html='<!doctype html><body>'+cases.join('');
const browser=await Browser.launch({});
try {
  const page=await browser.page({width:1280,height:720});
  await page.eval('document.open();document.write('+JSON.stringify(html)+');document.close()');
  await page.eval('Promise.all(Array.from(document.images,e=>e.decode()))');
  const expr='Array.from(document.querySelectorAll("a"),d=>[d.offsetWidth,d.offsetHeight,d.firstChild.offsetWidth,d.firstChild.offsetHeight])';
  const ref=await page.eval(expr);
  const got=JSON.parse(execFileSync(bin,['eval','--html',html,'--script',expr],{encoding:'utf8',timeout:15000}));
  if (ref.length!==cases.length || got.length!==cases.length) throw Error('missing elements');
  let misses=0;
  for (let i=0;i<cases.length;i++) {
    if (ref[i].join(',')!==got[i].join(',')) {
      misses++;
      console.error(labels[i], 'expected', ref[i], 'got', got[i]);
    }
  }
  console.log(`matched ${cases.length-misses}/${cases.length}`);
  if (misses) process.exitCode=1;
} finally { await browser.close(); }
