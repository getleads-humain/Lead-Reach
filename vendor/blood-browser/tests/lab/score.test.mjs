import test from 'node:test';
import assert from 'node:assert/strict';
import { encode, decode } from './png.mjs';
import { agreement, difference, score, textSimilarity, visual } from './score.mjs';
import { shard, run } from './util.mjs';

test('RGBA round trip; tolerate AA, not a missing edge or a resize', () => {
  const panel=(m,w=3)=>encode({w,h:3,data:Buffer.from([0,125,255,0,m,255,0,125,255].flatMap(x=>[x,x,x,255]))});
  const p=panel(125);
  assert.deepEqual(encode(decode(p)),p);
  assert.equal(visual(p,panel(165)).visual,1);
  assert.equal(visual(p,panel(165),true).visual,0);
  assert.ok(visual(p,panel(255)).visual<1);
  const mask=new Uint8Array(9);
  assert.equal(visual(p,panel(255),false,mask).changed,1);
  assert.deepEqual([...mask],[0,0,0,0,1,0,0,0,0]);
  const narrow=visual(p,panel(125,2));
  assert.ok(narrow.size && narrow.visual<1);
  assert.equal(score({text:'',meta:{title:'',rects:[],errors:[]}},{title:'',text:'',rects:[],errors:[]},{...narrow,visual:1}).checks.visual,false);
});
test('text and geometry count omissions, extra nodes and reordering',()=>{
  assert.equal(textSimilarity('é a','e\u0301\n a'),1);
  assert.ok(textSimilarity('世界好','好世界')<1);
  assert.equal(agreement([['b',0,1,2,3]],[['b',1,1,2,3],['a',1,1,1,1]]),.5);
  assert.equal(agreement([],[]),1);
});
test('shards are an exact partition and invalid shards fail',()=>{
  const xs=Array.from({length:50},(_,i)=>({id:String(i)}));
  assert.deepEqual([1,2,3].flatMap(i=>shard(xs,i+'/3')).sort((a,b)=>a.id-b.id),xs);
  assert.throws(()=>shard(xs,'0/2'));
});
test('timeout stops a child',async()=>{
  assert.equal((await run('sleep',['10'],{timeout:50})).timedOut,true);
});
test('fuzzy matching counts pixels and the largest channel difference',()=>{
  const p=(...v)=>encode({w:v.length,h:1,data:Buffer.from(v.flatMap(x=>[x,0,0,255]))});
  assert.deepEqual(difference(p(1,2,3),p(1,9,4)),{max:7,pixels:2});
  assert.equal(difference(p(1),p(1,1)).max,255);
});
test('a part the engine cannot report fails its own check and no other',()=>{
  const ref={text:'a',meta:{title:'t',rects:[['body',0,0,1,1]],errors:['TypeError: x\n at y']}};
  const r=score(ref,{title:'t',text:'a',errors:['TypeError: z']},{visual:1});
  assert.deepEqual(r.checks,{visual:true,text:true,rects:false,title:true,errors:true});
  assert.equal(r.pass,false);
});
test('diagnostic mismatch mask leaves the visual score unchanged',()=>{
  const solid=x=>encode({w:2,h:1,data:Buffer.from([0,0,0,255,x,x,x,255])});
  const mask=new Uint8Array(2);
  assert.deepEqual(visual(solid(0),solid(255),false,mask),visual(solid(0),solid(255)));
  assert.deepEqual([...mask],[0,1]);
});
test('the overlap of unequal-sized images is compared without a mask',()=>{
  const solid=(w,c)=>encode({w,h:1,data:Buffer.from(Array(w).fill([c,c,c,255]).flat())});
  const diff=visual(solid(2,0),solid(3,255));
  assert.deepEqual(diff.size,[[2,1],[3,1]]);
  assert.equal(diff.changed,3);
  assert.equal(diff.visual,0);
});

test('full captures check horizontal overflow, including mismatches beyond the viewport',async()=>{
  const {captureLimits}=await import('./scorer.mjs');
  const p={width:3,height:2,shot:'full'}, png=encode({w:5,h:2,data:Buffer.alloc(40,255)});
  assert.equal(captureLimits(p,{png,meta:{scroll:[5,2]}},10),null);
  assert.deepEqual(captureLimits(p,{png,meta:{scroll:[8,2]}},5),[5,Infinity]);
  assert.equal(captureLimits(p,{png,meta:{scroll:[8,2]}},6),null);
});

test('a color mismatch in the overlapping area of different sizes counts with the missing pixels',()=>{
  const black=encode({w:1,h:1,data:Buffer.from([0,0,0,255])});
  const white=encode({w:2,h:1,data:Buffer.alloc(8,255)});
  assert.equal(visual(black,white).changed,2);
  assert.equal(visual(white,black).visual,0);
});

test('a wider and a taller screenshot share only their actual overlap',()=>{
  const wide=encode({w:3,h:2,data:Buffer.alloc(24,255)});
  const tall=encode({w:2,h:3,data:Buffer.alloc(24,255)});
  for(const [a,b] of [[wide,tall],[tall,wide]]) {
    const result=visual(a,b);
    assert.equal(result.changed,4);
    assert.equal(result.visual,0.5);
  }
});

test('PNG transparency keys match the original sample before conversion to RGBA8',()=>{
  // Two pixels per image. Only the first matches the tRNS key.
  const pixels=s=>[...decode(Buffer.from(s,'base64')).data];
  const gray2='iVBORw0KGgoAAAANSUhEUgAAAAIAAAABAgAAAACb+Tj3AAAAAnRSTlMAAQGU/a4AAAAKSURBVHicY0gAAABiAGGxmHnyAAAAAElFTkSuQmCC';
  const rgb8='iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAABnRSTlMADAAiADi4ncCAAAAAD0lEQVR4nGPgUbLgUbIEAAJ6AM7w4ikuAAAAAElFTkSuQmCC';
  const gray16='iVBORw0KGgoAAAANSUhEUgAAAAIAAAABEAAAAACB2fwVAAAAAnRSTlMqAW7/MYYAAAANSURBVHicY9Bi1GICAAEGAFglUL7sAAAAAElFTkSuQmCC';
  assert.deepEqual(pixels(gray2),[85,85,85,0,170,170,170,255]);
  assert.deepEqual(pixels(rgb8),[12,34,56,0,12,34,57,255]);
  assert.deepEqual(pixels(gray16),[42,42,42,0,42,42,42,255]);
});
