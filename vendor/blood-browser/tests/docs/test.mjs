// Offline. Only the two public openers use a local origin in place of
// example.com. The separate live suite runs their unmodified source.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {randomBytes} from 'node:crypto';
import {createServer} from 'node:http';
import {once} from 'node:events';
import os from 'node:os';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {spawn} from 'node:child_process';
import {freePort, REPO, run, sleep} from '../lab/util.mjs';
import {shopChecks} from './shop-checks.mjs';
import {inventory} from './public-inventory.mjs';
import {reverseProxy} from './gateway.mjs';
import {decode} from '../lab/png.mjs';

const root = path.join(REPO, 'apps/web/content/docs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-docs-'));
const bin = path.join(tmp, 'bin/blood-browser');
const {values:opts} = parseArgs({options:{bin:{type:'string'},'webdriver-only':{type:'boolean'},web:{type:'string'},'shop-only':{type:'boolean'},'mcp-clients-on-host':{type:'boolean'},'stress-contexts':{type:'boolean'}}});
const fast = !!opts.bin;
const focused=['webdriver-only','shop-only','stress-contexts'].filter(k=>opts[k]);
if (focused.length) assert(fast && focused.length===1,'choose one focused check and use --bin');
if (fast) {
  fs.mkdirSync(path.dirname(bin));
  fs.symlinkSync(path.resolve(opts.bin), bin);
}
delete process.env.BLOOD_BROWSER_TOKEN;
for (const k in process.env) if (/^(https?|all|no)_proxy$/i.test(k)) delete process.env[k];

const png = (file, width, height) => (_, cwd) => {
  const {w,h,data} = decode(fs.readFileSync(path.join(cwd,file)));
  assert.deepEqual([w,h], [width,height]);
  assert(data.some(b => b !== 255), 'blank white picture');
};
const json = expected => out => assert.deepEqual(JSON.parse(out),expected);
const file = (cwd,name) => fs.readFileSync(path.join(cwd,name),'utf8');
const checks = {
  'guides/shop': shopChecks,
  selenium: [(out,cwd)=>{
    assert.equal(out,'Search café\n');
    const {w,h,data} = decode(fs.readFileSync(path.join(cwd,'results.png')));
    assert(w>0 && h>0 && data.some(b=>b!==255),'missing screenshot');
  }],
  webdriver: ['webdriver-server',out=>assert.equal(JSON.parse(out).value.ready,true),"Menu ['Tea', 'Coffee']\n"],
  bidi: ['Route\n','saved\n','1 true\n'],
  'guides/contexts': [(out,cwd)=>{
    const rows = out.trim().split('\n').map(s=>JSON.parse(s));
    assert.deepEqual(rows,[['language=en','Atlas'],['',null],['language=en','Atlas']]);
    const state = JSON.parse(file(cwd,'visit.json'));
    assert.equal(state.cookies[0].name,'language');
    assert.deepEqual(state.origins[0].localStorage,[{name:'book',value:'Atlas'}]);
  }],
  'guides/har': [(out,cwd)=>{
    assert.equal(out,'Tea 7\nTea 7\n');
    const {entries} = JSON.parse(file(cwd,'shop.har')).log;
    for (const path of ['/','/stock']) assert(entries.some(e=>
      new URL(e.request.url).pathname===path && e.response.status===200 && e.response.content.text));
  }],
  commands: [json({markdown:'# Final\n',html:'<h1>Final</h1>'}),json({text:'Tea\n\nCoffee',data:2})],
  cdp: ['cdp-server', out=>assert.match(JSON.parse(out).webSocketDebuggerUrl,/^ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\//), 'page reader\n'],
  'guides/scraping': ['## Walks\n\nSee [the map](https://guide.test/map).\n','See the map.\n',
    json([{url:'https://guide.test/map',text:'Map',internal:true,rel:''}]),
    out => {
      const {title,description,json_ld} = JSON.parse(out);
      assert.deepEqual([title,description,json_ld],['Walks','Day trips',[{name:'River path'}]]);
    }],
  'guides/extraction': [json({title:'Menu',items:[
    {id:6,name:'Tea',url:'https://cafe.test/tea',price:4},
    {id:7,name:'Coffee',url:'https://cafe.test/coffee',price:null}
  ]}),json({amount:19.5}),
    json({heading:'Menu',note:'',subtitle:null}),
    out=>assert.equal(JSON.parse(out).title,'River Cafe'),
    (_,cwd)=>assert.equal(file(cwd,'prices.csv'),'Item,USD\r\nTea,4\r\n')],
  'guides/screenshots': [png('page.png',320,600),png('card.png',96,48),async (_,cwd)=>{
    const text = await command('pdftotext',['walk.pdf','-'],{cwd,timeout:5000});
    assert.match(text,/Field notes/);
    assert.match(text,/Meet at noon/);
  }],
  'guides/waiting': ['Done','Ready','North','Saved'],
  'guides/forms': ['Welcome, Ada','"m"',json(['Kyoto',true])],
  'guides/sessions': ['"theme=dark"','theme=dark\n'],
  'guides/interception': ['200 Local guide\n','Final\n'],
  'guides/files': ['notes.txt: Meet at noon\n',(out,cwd)=>{
    assert.equal(out,'trip.txt\n');
    assert.equal(file(cwd,'saved-trip.txt'),'Meet at noon');
  }],
  'guides/proxies': ['Via proxy'],
  service: ['http-server',(out,cwd)=>{
    assert.deepEqual(JSON.parse(out),{ready:true});
    assert.equal(file(cwd,'notes.md'),'## Notes\n');
  },'Tea & coffee',out=>assert.equal(JSON.parse(out).data,'Map'),'400 bad_request\n'],
  server: [(out,cwd)=>{
    assert.equal(out,'# Invoice 701\n');
    png('check.png',320,180)(out,cwd);
  }],
  security: ['http-server',json({ok:true}),'cdp-server','Private tab\n'],
  limits: [(out,cwd)=>{
    assert.equal(out,'{"ok":true}{"ready":true}');
    assert.match(file(cwd,'metrics.txt'),/blood_browser_queue 0\n/);
  }],
  'guides/parallel': [out=>assert.deepEqual(out.trim().split('\n').map(s=>JSON.parse(s).content),['North','South']),
    (_,cwd)=>assert.deepEqual([1,2].map(n=>file(cwd,'stop-'+n+'.txt')),['North','South']),
    out=>assert.deepEqual(out.trim().split('\n').map(s=>JSON.parse(s).content),['North','South'])],
  'about/troubleshooting': [out=>assert.equal(JSON.parse(out.slice(out.indexOf('{'))).content,'Local check')],
  install: [/prerequisites/, /system font files: [1-9]/],
  cli: ['Final', 'Draft', '# Field notes\n\nTake **care**.\n', png('notes.png',640,360), '2', json({drinks:['Tea','Coffee']})],
  playwright: ['cdp-server', 'Saved\n'],
  migrate: ['cdp-server','1\n1\n'],
  puppeteer: ['cdp-server', '["Tea","Coffee"]\n'],
};

// `bash` marks the lines that need GitHub or Docker: tests/docs/oneline runs those.
function fences(source,usage=false) {
  const result = [];
  let block;
  for (const line of source.split('\n')) {
    if (block) {
      if (line === '```') { if (block.lang !== 'bash') result.push(block); block = null; }
      else block.code += line + '\n';
    } else if (line.match(/^\s*(```|~~~)/)) {
      assert.match(line, usage?/^```text$/:/^```(sh|js|python|bash)$/, 'unsupported sample');
      block = {lang:line.slice(3), code:''};
    }
  }
  assert(!block, 'unclosed sample');
  return result;
}

const servers = new Set();
function stop(child) {
  try { process.kill(-child.pid,'SIGKILL'); } catch {}
  servers.delete(child);
}
process.on('exit', () => { for (const child of servers) stop(child); });
for (const sig of ['SIGINT','SIGTERM']) process.on(sig, () => process.exit(130));

async function start(code, cwd, env, mode) {
  const child = spawn('/bin/sh',['-ec',code],{cwd:mode==='shop-server'?REPO:cwd,env,detached:true,
    stdio:['ignore',mode==='shop-server'?'pipe':'ignore','ignore']});
  let printed='';
  child.stdout?.on('data',b=>{printed+=b;});
  servers.add(child);
  const url = 'http://127.0.0.1:' + {
    'cdp-server':env.CDP_PORT+'/json/version', 'http-server':env.BB_PORT+'/ready',
    'shop-server':env.SHOP_PORT+'/', 'webdriver-server':env.WD_PORT+'/status'
  }[mode];
  const headers = fs.existsSync(path.join(cwd,'token')) ? {Authorization:'Bearer '+file(cwd,'token')} : {};
  for (let i=0; i<100 && child.exitCode === null; i++) {
    try {
      const r = await fetch(url,{headers,signal:AbortSignal.timeout(300)});
      const body = await r.text();
      if (r.ok && (mode!=='cdp-server' || JSON.parse(body).webSocketDebuggerUrl)) {
        if (mode==='shop-server') assert.equal(printed.trim(),'export SHOP_URL='+env.SHOP_URL);
        if (headers.Authorization) {
          const denied = await fetch(url,{signal:AbortSignal.timeout(300)});
          await denied.text();
          assert.equal(denied.status,401,'listener did not require a token');
        }
        return child;
      }
    } catch (e) { if (e instanceof assert.AssertionError) throw e; }
    await sleep(30);
  }
  throw Error('Could not start '+code);
}

async function command(cmd, args, options) {
  const c = await run(cmd,args,options);
  assert.equal(c.code,0,c.error || c.stderr || c.signal || c.stdout.toString());
  return c.stdout.toString();
}

// The landing runner rewrites its allowlist. Run an unchanged copy in
// the disposable tree and compare results, never edit the web checkout.
async function landing(web) {
  const stage = path.join(tmp,'apps/web');
  fs.mkdirSync(path.join(stage,'tests'),{recursive:true});
  fs.mkdirSync(path.join(tmp,'tests'),{recursive:true});
  fs.symlinkSync(path.join(REPO,'tests/cdp'),path.join(tmp,'tests/cdp'));
  fs.cpSync(path.join(web,'examples'),path.join(stage,'examples'),{recursive:true});
  fs.copyFileSync(path.join(web,'tests/samples.mjs'),path.join(stage,'tests/samples.mjs'));
  fs.unlinkSync(path.join(stage,'examples/passed.json'));
  console.log(await command('node',['tests/samples.mjs','--bin',bin],
    {cwd:stage,env:{TMPDIR:tmp},timeout:60000}));
  assert.deepEqual(JSON.parse(file(stage,'examples/passed.json')),JSON.parse(file(web,'examples/passed.json')),
    'Landing examples changed: rerun the web sample test and rebuild the site');
}

// Pair each deliberately failing example with its printed diagnosis. A
// changed message, exit code or successful-but-empty result fails the page.
function diagnoses() {
  const source=file(root,'about/troubleshooting.mdx');
  const sections=source.split(/^```sh\n[\s\S]*?^```$/gm).slice(2);
  assert(sections.length>0);
  return sections.map(section=>{
    const row=section.match(/^\s*Exit (\d+): `([^`\n]+)`/);
    assert(row,'example missing its diagnostic');
    return {exit:Number(row[1]),message:row[2]};
  });
}

async function page(slug, blocks) {
  const expected = slug==='about/troubleshooting'?[...checks[slug],...diagnoses()]:checks[slug]??[];
  assert.equal(blocks.length,expected.length,'every sample needs a check: '+slug);
  if (!blocks.length) return;
  const install = slug === 'install';
  const cwd = install ? REPO : fs.mkdtempSync(path.join(tmp,'page-'));
  if (!install) fs.symlinkSync(path.join(REPO,'tests/cdp/node_modules'),path.join(cwd,'node_modules'));
  const env = {...process.env, PREFIX:tmp, CDP_PORT:String(await freePort()), WD_PORT:String(await freePort()), BB_PORT:String(await freePort())};
  while (env.CDP_PORT === env.BB_PORT) env.BB_PORT = String(await freePort());
  if (!install) env.PATH = path.dirname(bin)+':'+env.PATH;
  if (slug==='guides/shop') {
    env.SHOP_PORT=String(await freePort());
    env.SHOP_URL='http://127.0.0.1:'+env.SHOP_PORT;
  }
  const local = [];
  let proxy;
  try {
    if (slug === 'bidi') {
      const [listener] = fences(file(root,'webdriver.mdx'));
      local.push(await start(listener.code,cwd,env,'webdriver-server'));
    }
    if (['guides/interception','guides/files','guides/contexts','guides/har'].includes(slug)) {
      const [listener] = fences(file(root,slug === 'guides/interception' ? 'puppeteer.mdx' : 'playwright.mdx'));
      local.push(await start(listener.code,cwd,env,'cdp-server'));
    }
    if (slug === 'security' || slug === 'server') fs.writeFileSync(path.join(cwd,'token'),randomBytes(32).toString('hex'),{mode:0o600});
    if (slug === 'guides/sessions' || slug === 'limits') {
      const [service] = fences(file(root,'service.mdx'));
      local.push(await start(service.code,cwd,env,'http-server'));
    }
    if (slug === 'server') {
      const [service] = fences(file(root,'security.mdx'));
      local.push(await start(service.code,cwd,env,'http-server'));
      proxy=await reverseProxy(Number(env.BB_PORT));
      env.PROXY_PORT=String(proxy.address().port);
    }
    if (slug === 'guides/proxies') {
      env.PAGE_URL = 'http://127.0.0.1:'+await freePort()+'/trips';
      proxy = createServer((req,res)=>{
        res.setHeader('content-type','text/html');
        res.end(req.url === env.PAGE_URL ? '<p>Via proxy</p>' : 'Wrong route');
      });
      proxy.listen(0,'127.0.0.1');
      await once(proxy,'listening');
      env.PROXY_URL = 'http://127.0.0.1:'+proxy.address().port;
    }
    for (const [i,{lang,code}] of blocks.entries()) {
      const check = expected[i];
      console.log(slug+' #'+(i+1)+' ('+lang+')');
      if (['cdp-server','http-server','webdriver-server','shop-server'].includes(check)) {
        assert.equal(lang,'sh');
        local.push(await start(code,cwd,env,check));
        continue;
      }
      const script = lang === 'js' ? 'sample.mjs' : 'sample.py';
      if (lang !== 'sh') fs.writeFileSync(path.join(cwd,script),code);
      const [cmd,args] = {sh:['/bin/sh',['-ec',code]],js:['node',[script]],python:['python3',[script]]}[lang];
      if(check?.exit) {
        assert.equal(lang,'sh');
        const result=await run(cmd,args,{cwd,env,timeout:7000});
        assert.equal(result.code,check.exit,result.stderr||result.signal);
        assert.equal(result.stderr.trim(),check.message);
        assert.equal(result.stdout.length,0);
        continue;
      }
      const out = await command(cmd,args,{cwd,env,timeout:install ? 1500000 : 15000});
      if (typeof check === 'function') await check(out,cwd,env);
      else if (check instanceof RegExp) assert.match(out,check);
      else assert.equal(out,check);
    }
  } finally { local.forEach(stop); proxy?.close(); }
}

// Playwright closes its temporary restore target as soon as the storage
// evaluation returns. Under load this used to beat the localStorage update
// to the context. Keep the same assertions, including the snapshot file.
async function stressContexts() {
  const slug='guides/contexts';
  const sample=fences(file(root,slug+'.mdx'));
  const errors=[];
  await Promise.all(Array.from({length:4},async()=>{
    for(let i=0;i<20;i++) {
      try { await page(slug,sample); } catch (e) { errors.push(e); }
    }
  }));
  console.log((80-errors.length)+'/80 context restores passed');
  if(errors.length) throw errors[0];
}

try {
  if(opts['stress-contexts']) await stressContexts();
  else await suite();
} finally { fs.rmSync(tmp,{recursive:true,force:true}); }

async function suite() {
  if (!focused.length) inventory();
  const files = fs.readdirSync(root,{recursive:true});
  assert(!files.some(p=>p.endsWith('.md')), 'use MDX for all pages so samples are checked');
  const slugs = files.filter(p=>p.endsWith('.mdx')).map(p=>p.slice(0,-4));
  const nav = JSON.parse(fs.readFileSync(path.join(root,'meta.json'))).pages.filter(s=>!s.startsWith('---'));
  if (!opts['webdriver-only']) assert.deepEqual(nav.slice().sort(),slugs.sort(),'missing page or navigation entry');
  for (const slug of Object.keys(checks)) assert(slugs.includes(slug),'missing page: '+slug);
  for(const name of ['mcp','mcp-server','mcp-tools','saved-scripts','script-api','agent','agent-tasks','agent-commands']) assert(nav.includes(name),'missing docs page: '+name);
  let count = 0;
  for (const slug of ['install', ...nav.filter(s=>s!=='install')]) {
    if (opts['shop-only'] && slug!=='guides/shop') continue;
    if (opts['webdriver-only'] && !['selenium','webdriver','bidi'].includes(slug)) continue;
    const source = fs.readFileSync(path.join(root,slug+'.mdx'),'utf8');
    if (slug === 'selenium') {
      const version = await command('python3',['-c','import selenium; print(selenium.__version__)'],{timeout:5000});
      assert(source.includes(version.trim()),'use Selenium version in the quickstart');
    }
    if (['playwright','puppeteer','migrate'].includes(slug)) {
      const library = (slug==='migrate'?'puppeteer':slug)+'-core';
      const client = JSON.parse(file(REPO,'tests/cdp/node_modules/'+library+'/package.json'));
      assert(source.includes(client.version),slug+': document the client version under test');
    }
    if (slug === 'install' && fast) { console.log('Using --bin instead of install samples'); continue; }
    if (!opts['webdriver-only']) for (const [,link] of source.matchAll(/\]\(\/docs\/([^#)]+)[^)]*\)/g)) assert(slugs.includes(link),link);
    if (slug==='agent-commands'||slug==='mcp-tools') {
      // A synopsis is output, not a command with literal brackets. Verify
      // the entire window against the real help and count it separately.
      const usage=fences(source,true);
      assert.equal(usage.length,1,slug);
      const help=await command(bin,[slug==='mcp-tools'?'mcp':'agent','--help'],{timeout:5000});
      const lines=help.split('\n').filter(line=>line.startsWith('blood-browser '));
      assert.equal(lines.length,slug==='mcp-tools'?2:1,slug);
      assert.equal(usage[0].code,lines.join('\n')+'\n',slug);
      console.log(slug+' usage matches --help');
      continue;
    }
    const blocks = fences(source);
    // Client setup must never run under a developer's real HOME. The
    // dedicated runner reads both pages and checks every fence in isolation.
    if (slug==='mcp' || slug==='mcp-server') {
      if (slug==='mcp') {
        const flags=opts['mcp-clients-on-host']?['--server-only']:[];
        console.log(await command('python3',['tests/docs/mcp-live.py','--bin',bin,...flags],{timeout:150000}));
        if (flags.length) {console.log('MCP registration runs on the host after docker cp'); continue;}
      }
    } else if (slug==='saved-scripts') {
      console.log(await command('node',['tests/docs/scripts-live.mjs','--bin',bin],{timeout:60000}));
    } else if (slug==='agent' || slug==='agent-tasks') {
      if(slug==='agent') console.log(await command('node',['tests/docs/agent-live.mjs','--bin',bin],{timeout:90000}));
    } else await page(slug,blocks);
    count += blocks.length;
  }
  if (opts['shop-only']) {
    assert.equal(count,shopChecks.length);
    console.log((count-1)+' shop jobs passed');
  } else if (opts['webdriver-only']) {
    assert(count>=7);
    console.log(count+' WebDriver samples passed');
  } else {
    console.log(count+' MDX samples passed in '+slugs.length+' pages');
    await command('node',['tests/docs/dispatch.mjs'],{timeout:10000});
    await command('node',['tests/docs/results.mjs'],{timeout:10000});
    await command('node',['tests/docs/mcp.mjs'],{timeout:10000});
    console.log(await command('node',['tools/docs/reference.mjs','--bin',bin],{timeout:55000}));
    console.log(await command('tests/usecases/run',['--bin',bin,'--match','^examples/'],{timeout:60000}));
    if (opts.web) {
      await landing(opts.web);
      console.log(await command('node',['tests/docs/site.mjs','--bin',bin,'--web',opts.web],{timeout:600000}));
    }
  }
}
