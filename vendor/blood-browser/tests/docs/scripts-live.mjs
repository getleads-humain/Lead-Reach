// Run the unedited guide with its own local server. A saved script is an
// async body for the browser, not a Node module. No model or credentials.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {REPO,run,sleep} from '../lab/util.mjs';
import {shell as runShell} from '../lab/sh.mjs';
import {decode} from '../lab/png.mjs';
import {opening} from './public-examples.mjs';

const {values:{bin}}=parseArgs({options:{bin:{type:'string'}}});
assert(bin,'supply --bin PATH');
const executable=fs.realpathSync(bin);
fs.accessSync(executable, fs.constants.X_OK);
const dir=path.join(REPO,'apps/web/content/docs');
const source=fs.readFileSync(path.join(dir,'saved-scripts.mdx'),'utf8');
const blocks=[...source.matchAll(/^```(\w+)\n([\s\S]*?)^```$/gm)];
assert.deepEqual(blocks.map(b=>b[1]),['sh','sh','js','sh']);
assert.equal(source.split('```').length,9);
await opening('saved-scripts',bin);
const [,site,script,command]=blocks.map(b=>b[2]);
const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'docs-run-'));
const env={HOME:cwd,PATH:cwd+':'+process.env.PATH};
fs.symlinkSync(path.resolve(bin),path.join(cwd,'blood-browser'));
const child=spawn('/bin/sh',['-ec',site],{cwd:REPO,env,detached:true,stdio:['ignore','pipe','inherit']});
let line='';
child.stdout.on('data',data=>{line+=data;});
const stop=()=>{try {process.kill(-child.pid,'SIGKILL');} catch {}};
process.on('exit',stop);
for(const signal of ['SIGINT','SIGTERM']) process.on(signal,()=>process.exit(130));
const file=name=>fs.readFileSync(path.join(cwd,name),'utf8');
const shell=cmd=>runShell(cmd,{cwd,timeout:15000,env:{HOME:cwd,PATH:env.PATH}});
try {
  for(let i=0;i<100 && !line.includes('\n') && child.exitCode===null;i++) await sleep(30);
  const url='http://127.0.0.1:18371';
  assert.equal(line.trim(),'export SHOP_URL='+url);
  fs.writeFileSync(path.join(cwd,'mint.js'),script);
  const job=await shell(command);
  assert.equal(job.code,0,job.stderr||file('steps.jsonl'));
  assert.deepEqual(JSON.parse(file('result.json')),{product:url+'/product/mint',units:'1'});
  const trace=file('steps.jsonl').trim().split('\n').map(JSON.parse);
  assert.deepEqual(trace.map(s=>s.tool),['goto','wait','extract','goto','click','evaluate','screenshot']);
  trace.forEach(({step,ok,ms},i)=>assert(step===i+1 && ok===true && Number.isFinite(ms)));
  const {w,h,data}=decode(fs.readFileSync(path.join(cwd,'mint.png')));
  assert(w>0 && h>0 && data.some(v=>v<80));
  assert.equal(data.subarray(0,3).toString('hex'),'c8eed1');
  const denied=await shell('blood-browser run mint.js');
  assert.notEqual(denied.code,0);
  assert.match(denied.stderr,/step 1:.*ERR_BLOCKED_BY_CLIENT/i);
  const restricted=await shell('blood-browser run mint.js --allow-private-networks --tools goto');
  assert.notEqual(restricted.code,0);
  assert.match(restricted.stderr,/step 2:.*wait: Tool not exposed/i);
  fs.writeFileSync(path.join(cwd,'realms.js'),
    'const host=[typeof document,typeof require,typeof process,typeof fetch];'+
    'return [host,await page.evaluate(()=>typeof document)];');
  const realms=await shell('blood-browser run realms.js');
  assert.equal(realms.code,0,realms.stderr);
  assert.deepEqual(JSON.parse(realms.stdout),[Array(4).fill('undefined'),'object']);
  const probe=await run('node',['tools/docs/scripts.mjs','--bin',executable],{cwd:REPO,timeout:20000});
  assert.equal(probe.code,0,probe.stderr);
  console.log('4/4 script blocks: JSON, PNG, seven trace steps and blocked loopback without permission');
  console.log(probe.stdout.toString().trim());
} finally {
  stop();
  fs.rmSync(cwd,{recursive:true,force:true});
}
