// Explicit, serial public canary. Never imported or started by offline CI.
// One visit per public example, no retries, no model, no real accounts.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {REPO,run,sleep,freePort} from '../lab/util.mjs';
import {decode} from '../lab/png.mjs';
import {connect} from '../../tools/docs/mcp.mjs';
import {inventory,examples,files} from './public-inventory.mjs';
import {opening,checkParagraph,exampleURL} from './public-examples.mjs';

const {values:{bin,only}}=parseArgs({options:{bin:{type:'string'},only:{type:'string'}}});
assert(!only||['website','help'].includes(only),'choose --only website or --only help');
assert(bin,'usage: timeout 360 node tests/docs/live.mjs --bin PATH');
inventory();
const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'docs-weekly-'));
const browser=path.join(cwd,'blood-browser');
const image=path.join(cwd,'page.png');
const env={HOME:cwd,PATH:cwd+':'+process.env.PATH,CLAUDE_CONFIG_DIR:path.join(cwd,'.claude'),
  CODEX_HOME:path.join(cwd,'.codex'),CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC:'1'};
const read=name=>fs.readFileSync(path.join(examples,files[name]),'utf8');
let listener;
function stop() {
  if(listener?.pid) try {process.kill(-listener.pid,'SIGKILL');} catch {}
  listener=undefined;
}
process.on('exit',stop);
for(const signal of ['SIGINT','SIGTERM']) process.on(signal,()=>process.exit(130));

function picture(data=fs.readFileSync(image)) {
  const {w,h,data:rgba}=decode(data);
  assert(w>0 && h>0 && rgba.some((v,i)=>i%4!==3 && v<120),'empty or blank screenshot');
}
async function exec(command,...args) {
  const settings=Object.entries(env).map(([k,v])=>k+'='+v);
  const result=await run('env',['-i',...settings,command,...args],{cwd,timeout:45000});
  assert.equal(result.code,0,result.stderr.slice(0,300)||result.error||result.signal);
  return result.stdout.toString().trim();
}
async function client(id) {
  const source=read(id);
  const [,start]=source.match(/^(?:#|\/\/) First: blood-browser (serve --(?:cdp|webdriver))$/m);
  const filename=path.join(cwd,files[id]);
  fs.writeFileSync(filename,source);
  listener=spawn(browser,start.split(' '),{cwd,env,stdio:'ignore',detached:true});
  try {
    const endpoint=start.endsWith('--cdp')?'/json/version':'/status';
    let ready=false;
    for(let i=0;i<100 && listener.exitCode===null;i++) {
      await sleep(45);
      try {
        const response=await fetch('http://127.0.0.1:9222'+endpoint,{signal:AbortSignal.timeout(300)});
        const result=await response.json();
        if(response.ok && (result.webSocketDebuggerUrl||result.value?.ready)) {ready=true;break;}
      } catch {}
    }
    assert(ready && listener.exitCode===null,'could not start listener on 9222');
    fs.rmSync(image,{force:true});
    const title=await exec(id==='selenium'?'python3':'node',filename);
    assert.equal(title,'Example Domain','page title changed');
    picture();
  } finally {stop();}
}

async function mcp() {
  for(const dir of [env.CLAUDE_CONFIG_DIR,env.CODEX_HOME]) fs.mkdirSync(dir);
  await exec('bash','-ec',read('mcp'));
  const config=JSON.parse(await exec('codex','mcp','get','blood-browser','--json')).transport;
  assert.equal(config.command,browser);
  assert.deepEqual(config.args,['mcp']);
  const claude=JSON.parse(fs.readFileSync(path.join(env.CLAUDE_CONFIG_DIR,'.claude.json')));
  const saved=Object.values(claude.projects).map(p=>p.mcpServers?.['blood-browser']).find(Boolean);
  assert.equal(saved.command,config.command);
  assert.deepEqual(saved.args,config.args);
  // Drive the registered process through the SDK. No model query or login.
  const sdk=await connect(config.command);
  try {
    const call=async(name,args={})=>{
      const r=await sdk.callTool({name,arguments:args});
      assert(!r.isError,name+' failed');
      return r.content;
    };
    await call('goto',{url:exampleURL});
    checkParagraph((await call('markdown'))[0].text);
    const shot=(await call('screenshot')).find(c=>c.type==='image');
    assert.equal(shot?.mimeType,'image/png');
    picture(Buffer.from(shot.data,'base64'));
  } finally {await sdk.close();}
}

// The executable has three public examples outside the website. Accept
// only reviewed destinations; never follow arbitrary URLs from help text.
async function helpExamples() {
  await test('run --help',async()=>{
    const help=await exec(browser,'run','--help');
    const line=help.match(/^\s*Example: (.*)$/m)?.[1];
    assert.equal(line,'await page.goto("https://example.org"); return await page.markdown();');
    fs.writeFileSync(path.join(cwd,'help.js'),line);
    checkParagraph(await exec(browser,'run','help.js'));
  });
  await test('agent --help',async()=>{
    const help=await exec(browser,'agent','--help');
    const commands=help.match(/^\s*(\/goto https?:.*)$/m)?.[1].split(/\s{2,}/);
    assert.deepEqual(commands,['/goto https://example.org','/tree','/elements']);
    const result=await run('env',['-i','HOME='+cwd,'PATH='+env.PATH,browser,'agent','--no-llm'],
      {cwd,timeout:40000,input:commands.join('\n')+'\n/quit\n'});
    assert.equal(result.code,0,result.stderr);
    assert(!result.stderr.includes('Error:'),'agent command failed');
    checkParagraph(result.stdout.toString());
  });
  await test('HTTP service welcome page',async()=>{
    const port=await freePort();
    const base='http://127.0.0.1:'+port;
    listener=spawn(browser,['serve','--port',String(port),'--workers','1'],{cwd,env,stdio:'ignore',detached:true});
    try {
      let help;
      for(let i=0;i<100 && listener.exitCode===null;i++) {
        await sleep(45);
        try {
          const r=await fetch(base+'/',{signal:AbortSignal.timeout(400)});
          if(r.ok) {help=await r.text();break;}
        } catch {}
      }
      const resource=help?.match(/^GET (\/v1\/text\?url=\S+)$/m)?.[1];
      assert.equal(resource,'/v1/text?url=example.com');
      const r=await fetch(base+resource,{signal:AbortSignal.timeout(35000)});
      assert.equal(r.status,200);
      checkParagraph(await r.text());
    } finally {stop();}
  });
}

let failures=0, total=0;
async function test(label,fn) {
  total++;
  try {await fn();console.log('PASS',label);}
  catch(e) {failures++;console.error('FAIL',label,e.message.slice(0,350));}
  await sleep(700);
}
try {
  fs.symlinkSync(path.resolve(bin),browser);
  fs.symlinkSync(path.join(REPO,'tests/cdp/node_modules'),path.join(cwd,'node_modules'));
  process.env.HOME=cwd;
  if(only!=='help') {
    const checks={
      html:s=>{checkParagraph(s);assert.match(s,/^<!DOCTYPE html>/i);assert.match(s,/<a [^>]*href="https?:\/\//);},
      screenshot:()=>picture(),
      eval:s=>assert.equal(JSON.parse(s),'Example Domain'),
      extract:s=>{
        const item=JSON.parse(s);
        checkParagraph(item.about);
        assert.match(item.more,/^https?:\/\//,'missing link destination');
      }
    };
    const lines=read('cli').trim().split('\n').filter(l=>l.trim() && !l.startsWith('#'));
    assert.deepEqual(lines.map(l=>l.split(' ')[1]),Object.keys(checks));
    for(const line of lines) {
      const key=line.split(' ')[1];
      await test('CLI '+key,async()=>checks[key](await exec('bash','-ec',line)));
    }
    for(const name of ['playwright','puppeteer','selenium']) await test(name,()=>client(name));
    await test('MCP registration and tool calls',mcp);
    for(const slug of ['agent','saved-scripts']) await test(slug,()=>opening(slug,bin,{live:true}));
  }
  if(only!=='website') await helpExamples();
  console.log((total-failures)+'/'+total+' live public checks');
  if(failures) process.exitCode=1;
} finally {
  stop();
  fs.rmSync(cwd,{recursive:true,force:true});
}
