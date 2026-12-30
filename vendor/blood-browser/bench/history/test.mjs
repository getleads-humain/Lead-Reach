import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {demo,steal} from './record.mjs';
import {book} from './table.mjs';
const old=readFileSync(new URL('../results/demo-merged/raw.jsonl',import.meta.url),'utf8').trim().split('\n').map(JSON.parse);
const clean=name=>({name,before:{steal:0},during:{steal:.001},after:{steal:0}});
test('neither a noisy window nor a failed round can qualify',()=>{
  assert.equal(demo(old.slice(1,-1)).automation100.blood.ms,undefined);
  assert.throws(()=>steal({...clean('x'),during:{steal:.010001}}));
  assert.equal(steal({...clean('x'),rejected:'steal'}),null);
});
test('only Blood and headless Chrome are recorded',()=>{
  const g=demo(old.slice(1,-1));
  for(const s of Object.values(g)) assert.deepEqual(Object.keys(s),['blood','shell']);
});
test('a table renders without invented numbers',()=>{
  const text=book([{commit:'abc12345',day:'test',public:demo(old.slice(1,-1))}]);
  assert.match(text,/headless Chrome/);
  assert.doesNotMatch(text,/NaN|undefined|Infinity/);
});
import {acceptable} from './host.mjs';
test('all-core probe must actually load the VM and respect the same steal bound',()=>{
  assert.ok(acceptable({busy:.98,steal:.01}));
  for(const sample of [{busy:.1,steal:0},{busy:1,steal:.01001},{busy:1},{busy:NaN,steal:0}])
    assert.equal(acceptable(sample),false);
});
