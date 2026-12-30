// One service per invocation; a case is one user task, not one assertion.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { parseArgs } from 'node:util';
import { origins } from './origins.mjs';
import { encodings } from './encoding.mjs';
import { catalog } from './catalog.mjs';
import { pictures } from './pictures.mjs';
import { examples } from './examples.mjs';
import { printCases } from './pdf.mjs';
import { bundle } from './bundle.mjs';
import { documents } from './documents.mjs';
import { flows, sessions } from './flows.mjs';
import { errors } from './errors.mjs';
import { network } from './network.mjs';

const {values: opts} = parseArgs({options: {
  bin: {type:'string', default:'blood-browser'}, shard: {type:'string'},
  jobs: {type:'string', default:String(Math.min(8, os.availableParallelism()))}, match: {type:'string'},
  report: {type:'string'}, list: {type:'boolean'}, help: {type:'boolean'}
}});
if (opts.help) {
  console.log('tests/usecases/run [--bin PATH] [--jobs N] [--shard 1/4] [--match REGEX] [--list] [--report FILE]');
  process.exit();
}
if (opts.bin.includes('/')) opts.bin = path.resolve(opts.bin);
const jobs = Number(opts.jobs);
assert(Number.isInteger(jobs) && jobs >= 1 && jobs <= 64);
const start = performance.now();
const tmp = fs.mkdtempSync(os.tmpdir() + '/bb-cases-');
process.env.BB_LAB = tmp;
const {pool, run, shard, sleep, writeJson} = await import('../lab/util.mjs');
const {shell} = await import('../lab/sh.mjs');
delete process.env.BLOOD_BROWSER_TOKEN;
for (const name of Object.keys(process.env)) if (/^(https?|all|no)_proxy$/i.test(name)) delete process.env[name];
const cli = argv => run(opts.bin, argv, {timeout: 10000, cwd: tmp});
let service, base, site;
function stop() {
  if (service?.pid) try { process.kill(-service.pid, 'SIGKILL'); } catch {}
}
process.on('exit', stop);
for (const signal of ['SIGINT','SIGTERM']) process.on(signal, () => process.exit(130));

async function launch() {
  const reserve = net.createServer().listen(0, '127.0.0.1');
  await once(reserve, 'listening');
  const port = String(reserve.address().port);
  base = 'http://127.0.0.1:' + port;
  await new Promise(resolve => reserve.close(resolve));
  service = spawn(opts.bin, ['serve','--port',port,'--workers',String(jobs)], {
    detached:true, stdio:['ignore','ignore','pipe']
  });
  let log = '';
  service.stderr.on('data', b => log = (log + b).slice(-2000));
  await once(service, 'spawn');
  for (let i=0; i<200 && service.exitCode == null; i++) {
    try {
      const r = await fetch(base+'/ready', {signal:AbortSignal.timeout(500)});
      await r.text();
      if (r.ok) return;
    } catch {}
    await sleep(25);
  }
  throw Error('Cannot start service: '+log);
}

const mime = {html:'text/html', text:'text/plain', markdown:'text/markdown'};
async function api(op, body, expected, {get=false, status=200, type=mime[op] || 'application/json'}={}) {
  const init = get ? {} : {method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(body)};
  const r = await fetch(base+'/v1/'+op+(get ? '?'+new URLSearchParams(body) : ''),
    {...init, signal:AbortSignal.timeout(10000), redirect:'error'});
  const data = Buffer.from(await r.arrayBuffer());
  if (r.status!==status) assert.fail('HTTP '+r.status+' '+data.toString('utf8',0,300)+' (expected '+status+')');
  assert.equal(r.headers.get('content-type')?.split(';')[0], type);
  const output = type==='application/json' ? JSON.parse(data) : type.startsWith('text/') ? data.toString() : data;
  if (typeof expected === 'function') await expected(output, r);
  else assert.deepEqual(output,expected);
}

try {
  // Lab modules read BB_LAB on import. Shards must not race generating the same CA.
  site = await origins();
  const cases = [];
  const add = (id, test) => cases.push({id, test});
  const context = {site, add, api, cli, tmp, run, bin:opts.bin, serviceURL:()=>base, shell};
  for (const generate of [encodings,catalog,pictures,network,errors,flows,sessions,documents,bundle,printCases,examples]) {
    generate(context);
  }
  assert.equal(new Set(cases.map(c=>c.id)).size, cases.length, 'duplicate case id');
  const re = new RegExp(opts.match || '');
  const selected = shard(cases,opts.shard).filter(c=>re.test(c.id));
  if (opts.list) { for (const c of selected) console.log(c.id); }
  else {
    assert(selected.length, 'no cases selected');
    await launch();
    const groups = {}, failed = [];
    await pool(selected,jobs,async ({id,test})=>{
      const group = groups[id.split('/')[0]] ??= {pass:0,total:0};
      group.total++;
      try { await test(); group.pass++; }
      catch (e) {
        const error = String(e.stack || e).slice(0,1800);
        failed.push({id,error});
        if (failed.length <= 8) console.error(id,error);
      }
    });
    const pass = selected.length-failed.length, seconds = +((performance.now()-start)/1000).toFixed(2);
    console.table(groups);
    console.log(pass+'/'+selected.length+' in '+seconds+'s; '+failed.length+' failed');
    if (opts.report) writeJson(opts.report, {opts,seconds,groups,failed,ids:selected.map(c=>c.id)});
    if (failed.length) process.exitCode = 1;
  }
} finally {
  stop();
  await site?.close();
  fs.rmSync(tmp,{recursive:true,force:true});
}
