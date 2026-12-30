// Ten jobs through documented client APIs. No engine adapter or live sites.
// The first five are tested as written in the MDX. For job ten supply the
// locally built Docker image; do not silently substitute a host process.
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {reverseProxy} from './gateway.mjs';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import os from 'node:os';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {freePort,REPO,run,sleep} from '../lab/util.mjs';
import {decode} from '../lab/png.mjs';
import {shop} from './shop.mjs';

const {chromium}=createRequire(new URL('../cdp/package.json',import.meta.url))('playwright-core');
const {values:opts}=parseArgs({options:{bin:{type:'string'},image:{type:'string'},
  chrome:{type:'string',default:'/usr/bin/google-chrome'}}});
assert(opts.bin && opts.image,'node tests/docs/jobs.mjs --bin PATH --image LOCAL_TAG');
const bin=fs.realpathSync(opts.bin);
fs.accessSync(bin, fs.constants.X_OK);
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'bb-jobs-'));
const name='bb-shop-'+randomBytes(8).toString('hex');
const children=new Set();
let container=false;
delete process.env.BLOOD_BROWSER_TOKEN;
for (const k in process.env) if (/^(https?|all|no)_proxy$/i.test(k)) delete process.env[k];

function start(exe,args) {
  const child=spawn(exe,args,{cwd:tmp,detached:true,stdio:'ignore'});
  children.add(child);
  return child;
}
function stop() {
  if(container) spawnSync('docker',['rm','-f',name],{stdio:'ignore',timeout:12000});
  for(const child of children) try {process.kill(-child.pid,'SIGKILL');} catch {}
  children.clear();
  container=false;
}
process.on('exit',stop);
for(const signal of ['SIGINT','SIGTERM']) process.on(signal,()=>process.exit(130));
async function execute(exe,args,timeout=15000) {
  const result=await run(exe,args,{cwd:tmp,timeout,children});
  assert.equal(result.code,0,result.stderr||result.stdout.toString()||result.error||result.signal);
  return result.stdout.toString();
}
const cli=(...args)=>execute(bin,args);
async function ready(server,url,headers={}) {
  for(let n=0;n<160 && server.exitCode===null;n++) {
    try {
      const r=await fetch(url,{headers,signal:AbortSignal.timeout(600)});
      const value=await r.json();
      if(r.ok && (value.ready||value.webSocketDebuggerUrl)) return;
    } catch {}
    await sleep(50);
  }
  throw Error('listener unavailable: '+url);
}

async function cart(browser,url) {
  const page=await browser.newPage();
  try {
    page.setDefaultTimeout(5000);
    await page.goto(url);
    const button=page.locator('#add');
    await button.click();
    await button.click();
    return [await page.title(),await page.locator('output').textContent()];
  } finally {await page.close();}
}

async function replay(browser,store) {
  const archive=path.join(tmp,'shop.har');
  const read=async context=>{
    try {
      const page=await context.newPage();
      page.setDefaultTimeout(5000);
      await page.goto(store.url+'/');
      return await page.locator('#shelf.ready').textContent();
    } finally {await context.close();}
  };
  const names=await read(await browser.newContext({recordHar:{path:archive,content:'embed'}}));
  assert.equal(names,'MintUSD 12.50RoseEarl GreyUSD 8.00');
  const before=store.hits.length;
  const playback=await browser.newContext();
  await playback.routeFromHAR(archive,{notFound:'abort'});
  assert.equal(await read(playback),names);
  assert.deepEqual(store.hits.slice(before),[],'HAR replay contacted the shop');
}

async function snapshot(store) {
  const port=await freePort();
  const url='http://127.0.0.1:'+port;
  const service=start(bin,['serve','--port',String(port),'--workers','2']);
  await ready(service,url+'/ready');
  const before=store.hits.length;
  const r=await fetch(url+'/v1/render',{method:'POST',signal:AbortSignal.timeout(8000),
    headers:{'Content-Type':'application/json'},body:JSON.stringify({
      url:store.url+'/product/mint',actions:[{click:'#add'}],selector:'output',
      outputs:['html','markdown','data'],script:'[document.title,document.querySelector("output").textContent]'
    })});
  assert.equal(r.status,200);
  assert.deepEqual(await r.json(),{html:'<output>1</output>',markdown:'1\n',data:['Mint','1']});
  assert.equal(store.hits.slice(before).filter(u=>u==='/product/mint').length,1);
}

async function behindProxy() {
  const token=randomBytes(32).toString('hex');
  fs.writeFileSync(path.join(tmp,'token'),token,{mode:0o600});
  const auth={Authorization:'Bearer '+token};
  const port=await freePort();
  const server=start('docker',['run','--rm','--pull=never','--network','host','--name',name,
    '--user',process.getuid()+':'+process.getgid(),
    '--mount','type=bind,src='+path.join(tmp,'token')+',dst=/run/token,readonly',
    opts.image,'serve','--port',String(port),'--token-file','/run/token','--workers','1']);
  container=true;
  await ready(server,'http://127.0.0.1:'+port+'/ready',auth);
  const gateway=await reverseProxy(port);
  try {
    const mdx=fs.readFileSync(path.join(REPO,'apps/web/content/docs/server.mdx'),'utf8');
    const [sample]=mdx.matchAll(/^```python\n([\s\S]*?)^```$/gm);
    fs.writeFileSync(path.join(tmp,'verify.py'),sample[1]);
    const result=await run('python3',['verify.py'],{cwd:tmp,timeout:25000,children,
      env:{PROXY_PORT:String(gateway.address().port)}});
    assert.equal(result.code,0,result.stderr);
    assert.equal(result.stdout.toString(),'# Invoice 701\n');
    const {w,h,data}=decode(fs.readFileSync(path.join(tmp,'check.png')));
    assert.deepEqual([w,h],[320,180]);
    assert(data.some(v=>v<80));
  } finally {gateway.close();gateway.closeAllConnections();}
}

const store=await shop();
const begin=performance.now();
try {
  const output=await execute(path.join(REPO,'tests/docs/run'),['--bin',bin,'--shop-only'],90000);
  assert.match(output,/5 shop jobs passed/);
  console.log('1–5 passed: catalogue, sign-in/export, monitor, batch PNG, PDF archive');
  const port=await freePort();
  const endpoint='http://127.0.0.1:'+port;
  const listener=start(bin,['serve','--cdp','--port',String(port)]);
  await ready(listener,endpoint+'/json/version');
  const client=await chromium.connectOverCDP(endpoint);
  try {
    const chrome=await chromium.launch({executablePath:opts.chrome,
      args:['--disable-lcd-text','--font-render-hinting=slight']});
    const mint=store.url+'/product/mint';
    try {assert.deepEqual(await cart(chrome,mint),['Mint','2']);}
    finally {await chrome.close();}
    assert.deepEqual(await cart(client,mint),['Mint','2']);
    console.log('6 passed: unchanged cart function in Chrome and Blood Browser');
    await replay(client,store);
    console.log('7 passed: replay dynamic catalogue with no origin requests');
  } finally {await client.close();}

  const source=store.url+'/shipping';
  const links=JSON.parse(await cli('links',source));
  assert.equal(links.length,1);
  assert(links[0].internal && links[0].url===store.url+'/returns');
  await cli('markdown','--selector','article','-o','article-{n}.md',source,links[0].url);
  assert.equal(fs.readFileSync(path.join(tmp,'article-1.md'),'utf8'),
    '# Shipping\n\nLeaves in **two days**.\n\n[Returns]('+links[0].url+')\n');
  assert.match(fs.readFileSync(path.join(tmp,'article-2.md'),'utf8'),/^# Returns\n\nReturn unopened tins within 30 days\./);
  console.log('8 passed: linked knowledge-base articles to Markdown');
  await snapshot(store);
  console.log('9 passed: three outputs from one HTTP checkout action');
  await behindProxy();
  console.log('10 passed: Docker behind a loopback reverse proxy, 401 then authenticated PNG and Markdown');
  console.log('10/10 jobs in '+((performance.now()-begin)/1000).toFixed(2)+'s');
} finally {
  stop();
  store.close();
  fs.rmSync(tmp,{recursive:true,force:true});
}
