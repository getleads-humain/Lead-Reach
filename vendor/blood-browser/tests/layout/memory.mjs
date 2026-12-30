// One cold process per synthetic document. 'allocated' is cumulative heap
// traffic, not live storage; the peak includes parsing, styling and fonts.
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(),'layout-mem-'));
const probe = process.env.LAYOUT_PROBE || '/tmp/layout-probe';
const count = Number(process.argv[2] || 20000);
if (!Number.isInteger(count) || count < 1 || count > 100000) throw Error('expected count in 1..100000');
const cases = {
  blocks: '<div></div>',
  text: '<div>Small sample</div>',
  links: '<p><b>Go</b> <a href="#">Next</a></p>',
  flex: '<div style="display:flex"><span>First</span><span>Second</span></div>',
  grid: '<section style="display:grid;grid-template-columns:1fr 1fr"><i></i><i></i></section>',
  hidden: '<div hidden><i>Hidden</i></div>'
};
try {
  for (const [name,body] of Object.entries(cases)) {
    const file = path.join(dir,name+'.memory.html');
    fs.writeFileSync(file,'<!doctype html><body style="font:14px/20px Arial">'+body.repeat(count));
    console.log(name,execFileSync(probe,[file],{encoding:'utf8',timeout:30000}).trim());
  }
} finally { fs.rmSync(dir,{recursive:true,force:true}); }
