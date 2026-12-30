import test from 'node:test';
import assert from 'node:assert/strict';
import {offset,classify} from './residual.mjs';
import {encode} from '../lab/png.mjs';
import fs from 'node:fs';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

test('a viewport mismatch does not stop diagnostics for other pages',t=>{
  const home=fs.mkdtempSync(os.tmpdir()+'/residual-'),root=home+'/sites';
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  for(const dir of ['run/a','refs/a-k','run/b','refs/b-k','regions/k'])fs.mkdirSync(root+'/'+dir,{recursive:true});
  fs.writeFileSync(root+'/run/results.json',JSON.stringify([
    {id:'a',key:'k',visual:.5,size:[[2,1],[1,1]]},{id:'b',key:'k',visual:0,changed:1}
  ]));
  fs.writeFileSync(root+'/regions/k/geometry.json','{"regions":[]}');
  const pixel=v=>encode({w:1,h:1,data:Buffer.from([v,v,v,255])});
  fs.writeFileSync(root+'/refs/a-k/ref.png',encode({w:2,h:1,data:Buffer.alloc(8,255)}));
  fs.writeFileSync(root+'/run/a/got.png',pixel(255));
  fs.writeFileSync(root+'/refs/b-k/ref.png',pixel(0));
  fs.writeFileSync(root+'/regions/k/control.png',pixel(0));
  fs.writeFileSync(root+'/run/b/got.png',pixel(255));
  const result=spawnSync(process.execPath,[fileURLToPath(new URL('./residual.mjs',import.meta.url)),'run'],
    {env:{...process.env,BB_LAB:home},encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  assert.match(result.stderr,/^Skipping viewport mismatch: a$/m);
  assert.deepEqual(JSON.parse(fs.readFileSync(root+'/run/residual.json')).map(r=>r.id),['b']);
});

test('distinguish a vertical translation from a textureless region',()=>{
  const a=new Uint8Array(64*64),b=new Uint8Array(a.length);
  for(let i=0;i<60*64;i++){a[i]=(i*i*31+17*i)%251;b[i+64]=a[i];}
  assert.equal(offset(a,b,64,64,[10,20,50,45]),'y1');
  assert.equal(offset(b,b,64,64,[10,20,50,45]),'aligned');
  assert.equal(offset(new Uint8Array(a.length),b,64,64,[10,20,50,45]),undefined);
});
test('partition mismatches, including overlapping labels and pixels outside boxes',()=>{
  const solid=v=>encode({w:4,h:3,data:Buffer.from(Array(12).fill([v,v,v,255]).flat())});
  const m=classify(solid(255),solid(0),[['text',1,0,2,2],['img',0,-2,3,7]]);
  assert.equal(m.changed,12);
  assert.deepEqual(m.hits,{outside:3,text:2,img:7});
});

import {gaps} from './impact.mjs';
import {textSimilarity,visual} from '../lab/score.mjs';
test('trigram gaps preserve multiplicity and distinguish missing from added text',()=>{
  const delta=(x,y)=>gaps({ref:x.length,got:y.length,dice:textSimilarity(x,y)});
  assert.deepEqual(delta('abcabc','abc'),{lost:3,added:0});
  assert.deepEqual(delta('abcd','abce'),{lost:1,added:1});
  assert.deepEqual(delta('','abcd'),{lost:0,added:2});
});

import {summary} from './compare.mjs';
test('a small viewport mismatch keeps its score but cannot pass the visual gate',()=>{
  const white=w=>encode({w,h:1,data:Buffer.alloc(w*4,255)});
  const resized=visual(white(200),white(199));
  assert.ok(resized.visual>=.99);
  const report=summary([resized,visual(white(200),white(200))]);
  assert.equal(report.images,2);
  assert.equal(report.visual,1);
});
