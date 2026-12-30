// Property: a shrink-to-fit toolbar whose max-content width fits the page
// neither wraps nor adds a layout unit around an atomic label.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {Browser} from '../lab/cdp.mjs';

let state = 0x78ae45c;
function pick(n) {
  state = (Math.imul(state,1664525) + 1013904223) >>> 0;
  return (state >>> 8) % n;
}
const names = ['Star','Watch','Fork','Files','Issues','Activity','News','Saved','Pull','Review','Docs','Send','Follow','Work'];
const parents = {
  flex: ['display:flex;justify-content:flex-end',''],
  float: ['display:flow-root','float:left'],
  inline: ['','display:inline-block'],
  grid: ['','display:inline-grid;grid-template-columns:max-content'],
  table: ['','display:table;border-spacing:0'],
};
const n = 400;
const dir = fs.mkdtempSync(path.join(os.tmpdir(),'bb-wrap-'));
const browser = await Browser.launch();
try {
  const page = await browser.page({width:800,height:600});
  await page.send('Page.enable');
  const id = (await page.send('Page.getFrameTree')).frameTree.frame.id;
  const cases = Array.from({length:n}, (_,i)=>{
    const count = 2 + pick(3), size = 11 + pick(6);
    const labels = Array.from({length:count},()=>`<li><a>${names[pick(names.length)]}<b>${pick(10)}.${pick(10)}k</b></a></li>`).join('');
    return `<ul style="font:${size}px/20px Arial">${labels}</ul>`;
  });
  const sheets = `<style>body{margin:0}ul{display:flex;flex-wrap:wrap;gap:8px;flex-shrink:0;list-style:none;margin:0;padding:0}
    a{display:inline-flex;gap:4px;padding:3px 12px;border:1px solid;white-space:nowrap}b{font-weight:500;padding:0 6px}</style>`;
  for (const [mode,[outside,inside]] of Object.entries(parents)) {
    const stats = {chromeWrap:0,bloodWrap:0,chromeDrift:0,bloodDrift:0};
    for (let start=0; start<n; start+=25) {
      const html = '<!doctype html>'+sheets+cases.slice(start,start+25).map(ul=>
        `<section style="${outside}"><div style="${inside}">${ul}</div></section>`).join('');
      const file = path.join(dir,'sample.html');
      fs.writeFileSync(file,html);
      await page.send('Page.setDocumentContent',{frameId:id,html});
      const chrome = await page.eval(`Array.from(document.querySelectorAll('ul,li,a'),e=>{
        const r=e.getBoundingClientRect();return [e.localName,r.y,r.width]})`);
      const tokens = execFileSync(process.env.LAYOUT_PROBE || '/tmp/layout-probe',[file],{encoding:'utf8',timeout:15000}).trim().split(/\s+/);
      const blood = [];
      for(let j=0;j<tokens.length;j+=5) if(['ul','li','a'].includes(tokens[j])) blood.push([tokens[j],+tokens[j+2],+tokens[j+3]]);
      if(!chrome.length || chrome.length !== blood.length) throw Error('missing rectangles');
      for(const [which,rects] of [['chrome',chrome],['blood',blood]]) {
        let y, width, wrapped, drift, index = start;
        for(const [tag,top,w] of rects) {
          if(tag==='ul') { y=top; wrapped=drift=false; index++; }
          if(tag==='li') {
            width=w;
            if(top!==y && !wrapped) {
              if(!stats[which+'Wrap']) console.error(which,mode,index,cases[index-1]);
              stats[which+'Wrap']++; wrapped=true;
            }
          }
          if(tag==='a' && Math.abs(w-width)>0.0001 && !drift) { stats[which+'Drift']++; drift=true; }
        }
        if(index!==start+25) throw Error('missing rows');
      }
    }
    console.log(mode,n,JSON.stringify(stats));
    if(Object.values(stats).some(Boolean)) process.exitCode = 1;
  }
} finally { await browser.close(); fs.rmSync(dir,{recursive:true,force:true}); }
