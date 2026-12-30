// Publish only aggregate counts, never fixture names, local paths or log text.
// Fail closed when a report's layout changes. No build-time dependency on Blood.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {REPO} from '../../tests/lab/util.mjs';
import {bench} from '../../apps/web/lib/bench.ts';

const read = file=>fs.readFileSync(path.join(REPO,file),'utf8');
const number = n=>n.toLocaleString('en-US');
const link = (label,file)=>'['+label+'](https://github.com/context-dot-dev/blood-browser/blob/main/'+file+')';
function integer(value) {
  assert.match(value,/^\d+(,\d{3})*$/);
  const n = Number(value.replaceAll(',',''));
  assert(Number.isSafeInteger(n));
  return n;
}
function fraction(s) {
  const match = s.match(/^([\d,]+)\s*\/\s*([\d,]+)(?:\s*\([\d.]+%\))?$/);
  assert(match,'expected pass/total, got '+s);
  const [passed,total] = match.slice(1).map(integer);
  assert(passed<=total && total>0);
  return number(passed)+' / '+number(total);
}
function revision(value) {
  assert.match(value,/^[0-9a-f]{7,40}$/);
  return value.slice(0,8);
}

// A percentage as printed, to the precision printed.
function percent(name,ratio,printed) {
  const [passed,total] = ratio.split('/').map(s=>integer(s.trim()));
  const digits = (printed.split('.')[1] ?? '').replace('%','').length;
  assert.equal(Number(printed.replace('%','')),Number((100*passed/total).toFixed(digits)),'percentage disagrees: '+name);
}

// The rows of the first table whose first heading starts with `header`.
function table(text,header) {
  const lines = text.split('\n');
  const start = lines.findIndex(line=>line.startsWith('| '+header));
  assert(start>=0 && /^\|[-:| ]+\|$/.test(lines[start+1]),'missing table: '+header);
  const list = [];
  for (const line of lines.slice(start+2)) {
    if (!line.startsWith('|')) break;
    list.push(line.split('|').slice(1,-1).map(s=>s.trim().replace(/[`*]/g,'')));
  }
  assert(list.length);
  return list;
}

/** The language and web platform suites, from docs/CONFORMANCE.md. */
export function conformance(log) {
  const names = {'WPT testharness.js files':'WPT harness files','WPT reftests':'WPT reference tests',
    'WPT crash tests':'WPT crash tests','test262, every variant':'JavaScript variants (test262)'};
  const found = new Map(table(log,'Suite | Passed / run').map(([name,ratio,rate])=>{
    percent(name,ratio,rate);
    return [name,fraction(ratio)];
  }));
  const pin = name=>{
    const match = log.match(new RegExp(name+' pinned at `([a-f0-9]{7,40})`'));
    assert(match,'missing pin: '+name);
    return match[1].slice(0,8);
  };
  return {
    bloodPin:pin('Blood Browser'), jsPin:pin('test262'), wptPin:pin('web-platform-tests'),
    suites:Object.entries(names).map(([key,name])=>{ assert(found.has(key),'missing suite: '+key); return [name,found.get(key)]; })
  };
}

/** The clients' own suites, from docs/CONFORMANCE.md: both passed, of those Chrome passed. */
export function control(log) {
  const rows = table(log,'Suite | Both / Chrome').map(([name,ratio,printed])=>{
    percent(name,ratio,printed);
    return [name,fraction(ratio)];
  });
  assert.equal(new Set(rows.map(([name])=>name)).size,rows.length,'a suite twice');
  return rows;
}

export function eligibility(gates) {
  const pages = gates.filter(g=>g.id.includes('/'));
  assert(pages.length && pages.every(g=>typeof g.pass==='boolean'));
  assert.equal(new Set(pages.map(g=>g.id)).size,pages.length,'duplicate benchmark case');
  const pass = pages.filter(g=>g.pass);
  return {total:pages.length,shots:pass.length,markdown:pass.filter(g=>!g.noMarkdown).length};
}

export function results({make,table:rows,code}) {
  const log = read('docs/CONFORMANCE.md');
  const c = conformance(log);
  make('about/conformance','Conformance results','Check how Blood Browser does on public test suites.',[
    'These results are for Blood Browser revision '+code(c.bloodPin)+'. Don’t combine pass rates across suites.','',
    '## Language and web platform','',
    ...rows(['Test','Passed / run'],c.suites),'',
    'Test262 '+code(c.jsPin)+' counts strict and non-strict variants separately. The web platform run uses WPT '+code(c.wptPin)+'.',
    'A harness file passes only if every subtest passes. A reference test compares two renders by the same browser, not a screenshot against Chrome.','',
    '## Browser control','',
    'Each row counts tests that both browsers passed out of those that passed in Chrome for Testing.','',
    ...rows(['Suite','Both passed / Chrome passed'],control(log)),'',
    'See the '+link('client pass masks','tests/suites/history/'+c.bloodPin+'.json')+' and '+link('docs/CONFORMANCE.md','docs/CONFORMANCE.md')+' for exclusions and reproduction commands.'
  ]);

  benchmarks({make,table:rows,code});
}

export function benchmarks({make,table,code},root=path.join(REPO,'bench/results')) {
  const local = file=>fs.readFileSync(path.join(root,file),'utf8');
  // The website's own reader: it refuses unfinished runs, a modified checkout and a machine that was busy.
  const final = bench(path.join(root,'final'));
  const lines = [];
  const figure = v=>v>=100?number(Math.round(v)):v>=10?v.toFixed(1):v.toFixed(2);
  for (const group of final?.groups ?? []) {
    lines.push('## '+group.title,'',group.text,'','Machine: '+group.machine+'.','');
    const names = [...new Set(group.measures.flatMap(m=>m.values.map(v=>v.name)))];
    lines.push(...table(['Measurement',...names],group.measures.map(m=>[m.title+' ('+m.unit+')',...names.map(name=>{
      const v=m.values.find(v=>v.name===name);
      if(!v) return '';
      return v.value===null?'didn’t finish':figure(v.value)+(v.note?' ('+v.note+')':'');
    })])),'');
    const waits = new Map();
    for (const {name,wait} of group.measures.flatMap(m=>m.values)) waits.set(wait,(waits.get(wait) ?? new Set()).add(name));
    for (const [wait,who] of waits) lines.push('- '+[...who].join(', ')+': '+wait[0].toLowerCase()+wait.slice(1)+'.');
    lines.push('');
  }
  if (!final) lines.push('There is no final speed comparison yet. Pilot runs check which pages qualify. They don’t establish which browser is faster.','');
  const runs = [];
  for (const entry of fs.readdirSync(root,{withFileTypes:true})) {
    if (!entry.isDirectory() || !fs.existsSync(path.join(root,entry.name,'raw.jsonl'))) continue;
    const dir = 'bench/results/'+entry.name;
    const rows = local(entry.name+'/raw.jsonl').trim().split('\n').map(JSON.parse);
    const meta = rows[0], end = rows.at(-1);
    if (!['--latency','--pilot','--throughput','--full'].includes(meta.mode)) continue;
    assert(end.end && !meta.quick,'incomplete run: '+dir);
    const counts = eligibility(JSON.parse(local(entry.name+'/gates.json')));
    assert.match(entry.name,/^[a-z0-9-]+$/);
    runs.push({date:meta.date,row:[link(entry.name,dir+'/gates.json'),code(revision(meta.commit))+(meta.dirty?' (modified)':''),
      fraction(counts.shots+'/'+counts.total),fraction(counts.markdown+'/'+counts.total),
      Number.isFinite(end.steal)?(100*end.steal).toFixed(1)+'%':'unknown']});
  }
  runs.sort((a,b)=>a.date.localeCompare(b.date));
  // Pilot runs only say which pages were fit to be timed. Once there is a final comparison they say nothing new.
  const pilots = final ? [] : ['## Which pages count?','',
    ...table(['Run','Revision','Screenshot','Markdown','CPU steal'],runs.map(r=>r.row)),'',
    'Each fraction is eligible pages over selected pages. The links show exclusions. Startup and service controls are separate. A page can qualify for a picture but have no words to compare.','',
    'CPU steal is time the VM lost to other workloads. Runs above 5% or with unknown steal are unsuitable for speed comparisons. “Modified” means the checkout differed from the named commit.',''];
  make('about/benchmarks','Benchmarks',final?'Compare its speed and memory with headless Chromium.':'See how many pages qualified for timing.',[
    ...lines,...pilots,
    'The crawl and the Puppeteer script are the public scripts and demo site of the [Lightpanda demo repository](https://github.com/lightpanda-io/demo), used unchanged.','',
    'For a single job, '+code('--timings')+' reports stage durations in microseconds, not client latency. See the '+link('benchmark log','docs/BENCHMARKS.md')+' for the method, what was left out and raw measurements.'
  ]);
}
