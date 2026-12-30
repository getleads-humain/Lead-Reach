import test from 'node:test';
import assert from 'node:assert/strict';
import {verdict,table,order} from './report.mjs';

test('a zero exit status alone does not mean all links were fetched',()=>{
  const two='INFO fetch url=a\nINFO fetch url=b\nINFO Crawler results urls=2';
  assert.ok(verdict('crawl',2,0,'',two).ok);
  for(const s of [two.replace('url=b','url=a'),two+'\nERROR fetcher',two.replace('urls=2','urls=933')])
    assert.equal(verdict('crawl',2,0,'',s).ok,false);
  assert.equal(verdict('crawl',933,0,'',two).ok,false);
});
test('unmodified Puppeteer assertions and the exact run count are mandatory',()=>{
  const text='total runs 3\ntotal duration (ms) 210';
  assert.ok(verdict('automation',3,0,text,'').ok);
  assert.ok(!verdict('automation',3,1,text,'').ok);
  assert.ok(!verdict('automation',100,0,text,'').ok);
  assert.equal(new Set([0,1,2].map(i=>order(i)[0])).size,3);
});
test('an incomplete or contended series must not receive a median',()=>{
  const meta={versions:[],tasks:[['automation',100]]};
  const rows=[0,1,2].map(round=>({round,name:'blood',kind:'automation',count:100,ok:true,duration:123,ms:150,cpuSec:1,pssMiB:3,rssMiB:4,peakMiB:5}));
  assert.match(table(meta,rows),/123 \/ 123/);
  assert.match(table(meta,rows.toReversed()),/123 \/ 123/);
  for(const round of [3,-1,1.5,undefined,'2']){
    const invalid=[rows[0],rows[1],{...rows[2],round}];
    assert.doesNotMatch(table(meta,invalid),/123 \/ 123/);
  }
  rows[1].discard=true;
  assert.doesNotMatch(table(meta,rows),/123 \/ 123/);
});
