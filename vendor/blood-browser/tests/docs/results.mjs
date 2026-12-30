// Drift and failure-path checks for results, isolated from the real archive.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {demo,full,pages,speed} from '../../apps/web/tests/sample-bench.mjs';
import {conformance,control,eligibility,benchmarks} from '../../tools/docs/results.mjs';

const read = f=>fs.readFileSync(new URL('../../'+f,import.meta.url),'utf8');
const log = read('docs/CONFORMANCE.md');
const original = conformance(log);
assert.equal(original.suites.length,4);
assert.throws(()=>conformance(log.replace('Blood Browser pinned at','Blood Browser at')),/missing pin/);
assert.throws(()=>conformance(log.replaceAll('| Suite | Passed / run','| Other | Passed / run')),/missing table/);
assert.throws(()=>conformance(log.replaceAll('| WPT reftests |','| Reftests |')),/missing suite/);
const wrongRate = log.replace(/(\| WPT reftests \| [\d, /]+\| )([\d.]+)%/,(_,row,rate)=>row+(Number(rate)+1)+'%');
assert.throws(()=>conformance(wrongRate),/percentage disagrees/);
assert.throws(()=>conformance(log.replace('test262 pinned at','test262 at')),/missing pin/);
const suites = control(log);
for(const label of ['Playwright page, over CDP','Playwright library, launch','Puppeteer, over CDP','Selenium','WPT WebDriver BiDi'])
  assert(suites.some(([name])=>name===label),label);
assert.throws(()=>control(log.replace(/(\| Selenium \| )\d+/,(_,row)=>row+'1')),/percentage disagrees/);
const gates = [{id:'small',pass:true},{id:'gen/a',pass:true},{id:'gen/b',pass:false},
  {id:'gen/c',pass:true,noMarkdown:'no words'}];
assert.deepEqual(eligibility(gates),{total:3,shots:2,markdown:1});
assert.throws(()=>eligibility([...gates,gates[1]]));

const root = fs.mkdtempSync(path.join(os.tmpdir(),'docs-results-'));
const kept = process.env.BENCH_SAMPLE;
try {
  const generate = ()=>{
    let text;
    benchmarks({code:String,table:(head,rows)=>[head,...rows].map(r=>r.join(' | ')),make:(_slug,_title,_description,body)=>{text=body.join('\n');}},root);
    return text;
  };
  assert.match(generate(),/no final speed comparison yet/);
  const dir = path.join(root,'final');
  full(speed(pages(demo(dir))));
  // Made-up figures never get into the docs.
  delete process.env.BENCH_SAMPLE;
  assert.throws(generate,/sample figures/);
  process.env.BENCH_SAMPLE='1';
  const text = generate();
  assert.equal(text.match(/^Machine: /gm).length,4);
  assert(!/undefined|NaN/.test(text),text);
  full(dir,{steal:0.9});
  assert.throws(generate);
  full(dir); demo(dir,{end:false});
  assert.throws(generate,/isn't a finished run/);
} finally {
  if (kept===undefined) delete process.env.BENCH_SAMPLE; else process.env.BENCH_SAMPLE=kept;
  fs.rmSync(root,{recursive:true,force:true});
}
