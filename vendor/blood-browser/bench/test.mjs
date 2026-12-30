import test from 'node:test';
import assert from 'node:assert/strict';
import {spread} from './report.mjs';
import {pngOK} from './browsers.mjs';

test('linear interpolation (including two middle samples)',()=>{
  assert.deepEqual(spread([4,8,2,6]),[5,2.6,7.4]);
  assert.deepEqual(spread([7]),[7,7,7]);
});
test('a partial PNG or wrong viewport must not stop the clock',()=>{
  const header=Buffer.alloc(32);
  header.write('PNG',1);
  header.writeUInt32BE(800,16);
  header.writeUInt32BE(600,20);
  const bytes=Buffer.concat([header,Buffer.from('0000000049454e44ae426082','hex')]);
  const p={width:800,height:600};
  assert.ok(pngOK(bytes,p));
  assert.ok(!pngOK(bytes.subarray(0,-1),p));
  assert.ok(!pngOK(bytes,{...p,width:799}));
});

import {ids,select,words} from './pages.mjs';
import {workload,order} from './warm.mjs';

test('40 fixed candidates and nested quick selection',()=>{
  assert.equal(new Set(ids).size,40);
  const server={url:p=>p.path};
  assert.deepEqual(select(server,true).map(p=>p.id),ids.slice(0,3));
});
test('paired rotation balances order; high fan-out repeats complete mixes',()=>{
  for(let col=0;col<3;col++) assert.equal(new Set([0,1,2].map(i=>order(i)[col])).size,3);
  const items=workload(['a','b','c'],32,1,false);
  assert.equal(items.length,66);
  for(const p of ['a','b','c']) assert.equal(items.filter(x=>x===p).length,22);
});
test('content gate may ignore Markdown markup, not missing words',()=>{
  assert.equal(words('[cat](/foo) *and* dog'),'cat and dog');
  assert.notEqual(words('dog'),words('cat and dog'));
});

import fs from 'node:fs';
import os from 'node:os';
import {report} from './report.mjs';

test('reject incomplete, mismatched and ungated archived work',()=>{
  const dir=fs.mkdtempSync(os.tmpdir()+'/report-');
  try {
    const from=new URL('./results/progress/',import.meta.url);
    const gates=JSON.parse(fs.readFileSync(new URL('gates.json',from)));
    const rows=fs.readFileSync(new URL('raw.jsonl',from),'utf8').trim().split('\n').map(JSON.parse);
    function save() {
      fs.writeFileSync(dir+'/gates.json',JSON.stringify(gates));
      fs.writeFileSync(dir+'/raw.jsonl',rows.map(r=>JSON.stringify(r)).join('\n'));
    }
    save();
    assert.equal(report(dir).excluded,3);
    const index=rows.findIndex(x=>x.c===4);
    rows[index].c=2;
    save();
    assert.throws(()=>report(dir),/unpaired/);
    rows[index].c=4;
    gates.find(g=>g.id==='service control').pass=false;
    save();
    assert.throws(()=>report(dir),/ungated/);
    gates.find(g=>g.id==='service control').pass=true;
    rows.splice(index,1);
    save();
    assert.throws(()=>report(dir),/incomplete/);
  } finally { fs.rmSync(dir,{recursive:true}); }
});

import {decide,viewportCrop} from './pages.mjs';
import {audit} from './markdown.mjs';
import {encode,decode} from '../tests/lab/png.mjs';
test('no text counts for neither Markdown latency nor throughput; visual gate is independent',()=>{
  const checks=Object.fromEntries(['blood','chrome','shell'].map(n=>[n,{visual:1,markdown:1}]));
  const empty=Object.fromEntries(Object.keys(checks).map(n=>[n,{markdown:Buffer.alloc(0)}]));
  const gate={pass:false,checks,audit:audit('',empty)};
  decide(gate);
  assert.ok(gate.pass && gate.noMarkdown);
  checks.blood.visual=.98;
  const bad={pass:false,checks};
  decide(bad);
  assert.equal(bad.pass,false);
});

import {automationTable} from './automation.mjs';
test('CDP report requires the entire checkout transcript from all three engines',()=>{
  const phases=['connect','context','page','contextAndPage','flow','total'];
  const trial=name=>({name,i:0,states:['Cart empty','Items: 1','Items: 2','Receipt: 2 books, $24'],
    ms:Object.fromEntries(phases.map(p=>[p,1]))});
  const rows=['blood','chrome','shell'].map(trial);
  assert.match(automationTable(rows,1),/contextAndPage/);
  assert.throws(()=>automationTable(rows.slice(1),1));
  rows[0].states[2]='Items: 1';
  assert.throws(()=>automationTable(rows,1));
});

import {exclusion} from './pages.mjs';
test('report exactly the failed checks in the current lab verdict',()=>{
  const row={pass:false,status:'fail',checks:{visual:false,text:true,title:true,errors:false}};
  assert.equal(exclusion(row),'lab mismatch: visual, errors');
});

test('real-page sweep needs all six client counts, balanced pages and whole-tree CPU/page',()=>{
  const dir=fs.mkdtempSync(os.tmpdir()+'/sweep-');
  try {
    const from=new URL('./results/manuals/',import.meta.url);
    fs.copyFileSync(new URL('gates.json',from),dir+'/gates.json');
    let rows=fs.readFileSync(new URL('raw.jsonl',from),'utf8').trim().split('\n').map(JSON.parse);
    function save() {fs.writeFileSync(dir+'/raw.jsonl',rows.map(r=>JSON.stringify(r)).join('\n'));}
    save();
    assert.equal(Object.keys(report(dir).cells).length,12);
    rows[1].perPageCpuSec*=2;
    save();
    assert.throws(()=>report(dir),/accounting/);
    rows[1].perPageCpuSec/=2;
    rows=rows.filter(row=>row.c!==32);
    save();
    assert.throws(()=>report(dir),/missing batch/);
  } finally {fs.rmSync(dir,{recursive:true});}
});

import {flags} from './browsers.mjs';
test('benchmark and lab use the same grayscale and slight hinting reference',()=>{
  const lab=fs.readFileSync(new URL('../tests/lab/cdp.mjs',import.meta.url),'utf8');
  assert.equal(flags.includes('--disable-lcd-text'),lab.includes("'--disable-lcd-text'"));
  assert.ok(flags.includes('--disable-lcd-text') && flags.includes('--font-render-hinting=slight'));
});

test('Classic sessions are not treated as CDP context creation',()=>{
  const phases=['connect','session','tab','flow','total'];
  const rows=['blood','chrome','shell'].map(name=>({name,i:0,
    states:['Cart empty','Items: 1','Items: 2','Receipt: 2 books, $24'],
    ms:{connect:1,session:2,tab:3,flow:4,total:10}}));
  assert.match(automationTable(rows,1,phases),/session/);
  assert.throws(()=>automationTable(rows,1));
});

test('Markdown visible text and all pairs are symmetric, including a bad reference converter',()=>{
  const keys=['blood','chrome','shell'];
  const output=a=>Object.fromEntries(keys.map((n,i)=>[n,{markdown:Buffer.from(a[i])}]));
  const variants=['1. [Alpha](https://a/b(c)) **beta**','- Alpha *beta*','Alpha beta ![photo](xyz)'];
  assert.equal(audit('Alpha beta',output(variants)).reason,undefined);
  for(let i=0;i<3;i++){
    const docs=variants.slice();
    docs[i]='wrong';
    const a=audit('Alpha beta',output(docs));
    assert.ok(a.reason.includes('visible text: '+keys[i]));
    assert.equal(Object.keys(a.pairs).length,3);
  }
  assert.ok(audit('Alpha beta',output(keys.map(()=> 'only a shell'))).reason);
  assert.equal(words('e\u0301cole &amp; **猫**'),'école 猫');
});
test('full captures crop overflowing width without mixing scanlines',()=>{
  const data=Buffer.from(Array.from({length:24},(_,i)=>i));
  const p=viewportCrop(encode({w:3,h:2,data}),{width:2,height:2});
  assert.deepEqual(decode(p).data,Buffer.concat([data.subarray(0,8),data.subarray(12,20)]));
});

import {gateCounts,cleanEnd} from './accept.mjs';
test('archive requires complete verdicts, nonempty content and CPU steal accounting',()=>{
  const read=n=>JSON.parse(fs.readFileSync(new URL('./results/audit/current/'+n+'.json',import.meta.url)));
  const gates=read('gates'),lab=read('compare');
  assert.deepEqual(gateCounts(gates,lab),{screenshot:31,markdown:26});
  assert.throws(()=>gateCounts(gates.slice(1),lab));
  const page=gates.find(g=>g.pass&&!g.noMarkdown);
  const pairs=page.audit.pairs;
  const [key]=Object.keys(pairs);
  page.audit.pairs={...pairs,unknown:pairs[key]};
  delete page.audit.pairs[key];
  assert.throws(()=>gateCounts(gates,lab),/Markdown pairs/);
  page.audit.pairs=pairs;
  page.audit.checks.chrome.visible=.6;
  assert.throws(()=>gateCounts(gates,lab));
  cleanEnd({end:1,steal:0});
  for(const record of [{steal:0},{end:1},{end:1,steal:.01001}]) assert.throws(()=>cleanEnd(record));
});

test('full sweep counts corpus only, not the controls, and verifies CPU and samples',()=>{
  const dir=fs.mkdtempSync(os.tmpdir()+'/full-sweep-');
  try {
    const from=new URL('./results/pilot/',import.meta.url);
    const gates=JSON.parse(fs.readFileSync(new URL('gates.json',from)));
    gates.push(...['small','blank','service control'].map(id=>({id,pass:true})));
    fs.writeFileSync(dir+'/gates.json',JSON.stringify(gates));
    const rows=fs.readFileSync(new URL('raw.jsonl',from),'utf8').trim().split('\n').map(JSON.parse);
    rows[0].mode='--full';
    const check=()=>{
      fs.writeFileSync(dir+'/raw.jsonl',rows.map(r=>JSON.stringify(r)).join('\n'));
      return report(dir);
    };
    assert.equal(Object.keys(check().cells).length,36);
    rows[1].samples=0;
    assert.throws(check,/accounting/);
    rows[1].samples=1;
    rows[1].pages[0]='small';
    assert.throws(check,/unbalanced/);
  } finally {fs.rmSync(dir,{recursive:true});}
});
