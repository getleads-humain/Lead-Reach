import test from 'node:test';
import assert from 'node:assert/strict';
import {compare,classify} from './majority.mjs';
function rounds(bits){
  return bits.map(row=>Array.from(row,t=>({pass:{content:t==='1',visual:t==='1'},failed:false})));
}
test('loss and gain need a majority flip, not a single run',()=>{
  const {lost,summary:{content:c}}=compare(rounds(['110','100','010']),rounds(['011','001','110']));
  assert.deepEqual(c,{a:[2,1,1],b:[2,1,2],spread:1,base:2,next:2,gains:1,losses:1,aMedian:1,bMedian:2,withinSpread:true});
  assert.deepEqual([...lost],[[0,['content','visual']]]);
});
test('a stable baseline has no loss budget',()=>{
  const {summary}=compare(rounds(['1','1','1']),rounds(['0','0','1']));
  assert.equal(summary.content.withinSpread,false);
  const a=rounds(['1','1','0','1','0']),b=rounds(['0','1','0','1','0']);
  assert.equal(classify(a,b,0,'visual'),'persistentPixelMismatch');
  assert.equal(classify(b,a,0,'content'),'baselineAlsoFails');
  assert.equal(classify(a,a,0,'visual'),'candidateRecovers');
});

test('total gate uses median run, independent of the majority counts',()=>{
  const a=rounds(['110','011','101']),b=rounds(['100','100','111']);
  const c=compare(a,b).summary.content;
  assert.equal(c.base,3);
  assert.equal(c.aMedian,2);
  assert.equal(c.spread,0);
  assert.equal(c.bMedian,1);
  assert.equal(c.withinSpread,false);
});

test('the first loss stays visible even when five replays recover',async()=>{
  const {initialMiss}=await import('./majority.mjs');
  const a=rounds(['1','1','1']),b=rounds(['0','1','0']);
  b[0][0].status=b[2][0].status=422;
  b[0][0].failed=b[2][0].failed=true;
  assert.equal(initialMiss(a,b,0,'visual'),'evaluationRejected');
  const retry=rounds(['1','0','1','0','1']);
  assert.equal(classify(retry,retry,0,'visual'),'candidateRecovers');
});

test('missing or non-boolean votes cannot decide a majority or a replay',()=>{
  for(const value of [undefined,null,'false']){
    const a=rounds(['1','1','1']),b=rounds(['1','1','1']);
    b[0][0].pass.visual=value;
    assert.throws(()=>compare(a,b),/visual vote/);
    const replay=rounds(['1','1','1','1','1']);
    replay[2][0].pass.content=value;
    assert.throws(()=>classify(replay,replay,0,'content'),/content vote/);
  }
});
