// Static documents, not formulas for expected geometry. Keep a name on every variant
// so "compare.mjs --only flex-42" reproduces a single failure.
export const cases = [];
const counts = {};
const box = (style, contents = '', tag = 'div') => `<${tag} style="${style}">${contents}</${tag}>`;
const span = (style, text) => box(style, text, 'span');
const child = (w,h,more='') => box(`width:${w}px;height:${h}px;${more}`);
function add(group, body) {
  const i = counts[group] = (counts[group] || 0) + 1;
  cases.push({group, id:`${group}-${i}`, html:`<!doctype html><html><head></head><body style="margin:0;font:16px/20px Arial">${body}</body></html>`});
}
for(const width of [72,147,250,375]) {
  const w = `width:${width}px;`;
  for(const pad of [0,5,13]) {
    const p = `padding:${pad}px;`;
    for(const sizing of ['content-box','border-box']) {
      add('sizing',box(w+p+`box-sizing:${sizing};height:120px`,box(`width:63%;height:50%;min-width:40px;max-width:160px;margin-left:auto;margin-right:auto;${p}`)));
    }
    for(const m of [-12,0,9,23]) {
      add('collapse',box(w+p,child(32,20,'margin-bottom:16px')+box(`margin-top:${m}px;margin-bottom:4px`)+box('margin-top:10px',child(42,19,'margin-top:6px'))));
    }
    for(const position of ['absolute','relative','fixed','sticky']) {
      add('position',box(w+p+'position:relative;height:90px;margin:18px',child(20,15)+child(31,21,`position:${position};right:10%;bottom:4px`)+child(10,11)));
    }
    add('contents',box(w+p,span('','start')+box('display:contents',child(34,22)+box('display:none',child(22,20)))+span('','last')));
    add('ratio',box(w+p,box('width:70%;aspect-ratio:2;max-height:90px')+'<canvas style="width:60px"></canvas>'));
    for(const side of ['left','right']) {
      add('float',box(w+p,child(40,47,`float:${side}`)+box('display:flow-root;height:20px')+child(50,20,'clear:both')));
    }
  }
  for(const align of ['left','center','right','justify']) {
    for(const indent of [0,9]) {
      add('text',box(w+`text-align:${align};text-indent:${indent}px`,span('','One two three four five six seven eight.')+'<br>'+span('letter-spacing:1px;word-spacing:3px','nine ten 11')));
    }
  }
  for(const ws of ['normal','pre','nowrap','pre-wrap','pre-line','break-spaces']) {
    add('space',box(w+`white-space:${ws}`,span('','a    b   c\nxy\tlong   line of text   ')));
  }
  for(const style of ['overflow-wrap:anywhere','word-break:break-all','direction:rtl','line-height:28px']) {
    add('break', box(w+style,span('','a supercalifragilisticexpialidocious test a&#173;b&#173;c')));
  }
  for(const v of ['top','bottom','middle','baseline','super']) {
    add('inline',box(w,span('','Text ')+span(`display:inline-block;width:49px;height:29px;vertical-align:${v}`,'box')+span('padding:3px',' next word')));
  }
  for(const dir of ['row','row-reverse','column','column-reverse']) {
    for(const wrap of ['nowrap','wrap','wrap-reverse']) {
      for(const align of ['center','stretch','flex-end']) {
        const s = `${w}display:flex;height:113px;flex-direction:${dir};flex-wrap:${wrap};align-items:${align};gap:5px`;
        add('flex',box(s,child(60,40,'flex-grow:1')+child(77,29,'order:2;flex-grow:2;max-width:94px')+child(81,50)));
      }
    }
  }
  for(const justify of ['space-between','space-evenly','space-around','center','flex-end']) {
    for(const margin of ['auto','0px']) {
      add('justify',box(w+`display:flex;justify-content:${justify};align-items:center`,child(29,40)+child(20,30,`margin-left:${margin}`)+child(17,20)));
    }
  }
  for(const columns of ['1fr 2fr','30px 1fr','1fr 1fr 1fr','25% 1fr 20px']) {
    for(const align of ['center','stretch','end']) {
      add('grid',box(w+`display:grid;grid-template-columns:${columns};gap:4px;align-items:${align}`,
        box('height:30px')+box('height:50px')+box('height:24px;grid-column:span 2')+box('height:12px')));
    }
  }
  for(const layout of ['fixed','auto']) {
    for(const spacing of [0,3,7]) {
      const row = body => box('',body,'tr');
      const cell = (s,html='') => box('padding:0;'+s,html,'td');
      add('table',box(w+`table-layout:${layout};border-spacing:${spacing}px`,
        row(cell('width:25%;height:22px')+cell('height:40px'))+row(cell('height:17px')+cell('height:21px')),'table'));
      add('span',box(w+`table-layout:${layout};border-spacing:${spacing}px`,
        row('<td colspan="2" style="padding:0;height:20px"></td>')+row(cell('height:15px')+cell('height:22px')),'table'));
    }
  }
  for(const n of [2,3,4]) {
    add('columns',box(w+`column-count:${n};column-gap:4px;white-space:pre`,span('','a\nb\nc\nd\ne\nf')));
  }
}

import { regressions } from './regressions.mjs';
regressions(add);

// Exercise the lab's static geometry reductions using the same doctype and
// default body margins as the pixel runner.
import fs from 'node:fs';
const minima = JSON.parse(fs.readFileSync(new URL('../lab/minima.json',import.meta.url)));
for (const name of ['grid','areas','vertical','clamp','input','collapse']) {
  cases.push({group:'minima',id:'minima-'+name,html:'<!doctype html>'+minima[name]});
}

import { gridTracks } from './grid_tracks.mjs';
gridTracks(add);

import {quirksCases} from './quirks.mjs';
quirksCases(cases);
