// Run the agent pages with the real executable. No inherited keys, proxy
// settings, client sessions, user preferences or external pages.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {parseArgs} from 'node:util';
import {REPO,run} from '../lab/util.mjs';
import {shell} from '../lab/sh.mjs';
import {shop} from './shop.mjs';
import {opening} from './public-examples.mjs';
import {provider} from './provider.mjs';

const {values:{bin}}=parseArgs({options:{bin:{type:'string'}}});
assert(bin,'supply --bin PATH');
const executable=fs.realpathSync(bin); fs.accessSync(executable,fs.constants.X_OK);
const dir=path.join(REPO,'apps/web/content/docs');
function blocks(slug,count) {
  const page=fs.readFileSync(path.join(dir,slug+'.mdx'),'utf8');
  const code=[...page.matchAll(/^```sh\n([\s\S]*?)^```$/gm)].map(m=>m[1]);
  assert.equal(code.length,count);
  assert.equal(page.split('```').length,2*count+1);
  return code;
}
const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'docs-agent-'));
const file=name=>fs.readFileSync(path.join(cwd,name),'utf8');
fs.symlinkSync(path.resolve(bin),path.join(cwd,'blood-browser'));
const site=await shop();
const model=await provider();
const visits=()=>site.hits.filter(url=>url==='/product/mint').length;
async function execute(code,success=true) {
  const result=await shell(code,{cwd,timeout:14000,env:{HOME:cwd,PATH:cwd+':'+process.env.PATH,SHOP_URL:site.url,MODEL_BASE:model.url,MODEL_ID:'docs-local'}});
  assert.equal(result.code===0,success,result.stderr||result.signal||result.error);
  return {out:result.stdout.toString().trim(),err:result.stderr};
}
try {
  await opening('agent',bin);
  const [,product,session,form,list,ask]=blocks('agent',6);
  assert.deepEqual(JSON.parse((await execute(product)).out),{name:'Mint',price:'USD 12.50'});
  const {out,err}=await execute(session);
  assert(!err.includes('Error:'),err);
  for(const s of ['Add to cart','"units":"1"','Mint','tool calls']) assert(out.includes(s),out);
  const signedIn=await execute(form);
  assert(!signedIn.err.includes('Error:'),signedIn.err);
  assert.match(signedIn.out,/"message":\s*"Welcome"/);
  assert.equal(site.hits.filter(path=>path==='/start').length,1);
  assert.match((await execute(list)).out,/docs-local/);
  const answer=await execute(ask);
  assert.equal(answer.out,'Mint');
  const steps=file('calls.jsonl').trim().split('\n').map(JSON.parse);
  assert(steps.some(s=>s.tool==='markdown' && s.ok));
  assert.deepEqual(model.calls,['list','request','answer']);
  const [record,play,edit,search]=blocks('agent-tasks',4);
  const n=visits();
  assert.equal((await execute(record)).out,'');
  assert.equal(visits()-n,2,'verification should visit the page once more');
  const trace=file('steps.jsonl').trim().split('\n').map(JSON.parse);
  assert.deepEqual(trace.at(-1),{event:'verified',replays:1});
  assert(file('product.js').includes('page.extract'));
  assert.deepEqual(JSON.parse((await execute(play)).out),{name:'Mint'});
  const before=visits();
  const action=await execute(edit);
  assert.equal(visits()-before,1,'writing a script repeated an action');
  assert.match(action.err,/Not replayed/);
  assert.match(action.out,/"units":"1"/);
  assert(file('cart.js').includes('page.click'));
  const load=await execute("blood-browser agent --no-llm --allow-private-networks --download-dir . --task '/load cart.js'");
  assert.deepEqual(JSON.parse(load.out),{units:'1'});
  const reset=await execute("blood-browser agent --no-llm --allow-private-networks --url \"$SHOP_URL/product/mint\" <<'END'\n/clear\n!document.title\n/reset\n!document.title\n/quit\nEND");
  assert.match(reset.out,/retained[\s\S]*Mint[\s\S]*reset/i);
  assert(search.includes('--search-url "$SHOP_URL/search?q="'),'use only the local shop for search');
  const results=await execute(search);
  assert(!results.err.includes('Error:'),results.err);
  assert.match(results.out,/"first":\s*"Mint"/);
  assert.equal(site.hits.filter(u=>u==='/search?q=mint%20tea').length,1);
  const negative=await execute("blood-browser agent --no-llm --task '/click #missing'",false);
  assert(negative.err.length>0);
  const check=await run('node',['tools/docs/agent.mjs','--bin',executable],{cwd:REPO,timeout:30000});
  assert.equal(check.code,0,check.stderr);
  console.log(check.stdout.toString().trim());
  console.log('10/10 agent blocks: form, local search, provider tool round trip, extraction, interactive session, verification, replay and action recording');
} finally {
  model.close();
  site.close();
  fs.rmSync(cwd,{recursive:true,force:true});
}
