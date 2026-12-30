// One fresh Chrome context per URL. No user profile, stored credentials,
// cookies, request headers from scripts, form submissions or live redirects
// outside the same per-request gate (Chrome follows Location).
import fs from 'node:fs';
import https from 'node:https';
import dns from 'node:dns/promises';
import {createRequire} from 'node:module';
import {args, mkdir, pool, sha, sleep, writeJson} from '../lab/util.mjs';
import {launch, visit, root} from './chrome.mjs';
const dep = createRequire(root+'/package.json');
const robots = dep('robots-parser'), ip = dep('ipaddr.js');
const bot = 'BrowserFixtureBot';
const origins = new Map(), pending = new Map();

export function eligible(url) {
  const u = new URL(url);
  return u.protocol === 'https:' && !u.port && !u.username && !u.password &&
    /^[a-z0-9.-]+\.[a-z]{2,}$/.test(u.hostname) && url.length <= 4096 &&
    !/\.(?:mp[34]|mov|ogg|m4[av]|webm|wav|m3u8)(?:[?#]|$)/i.test(url);
}
async function get(url, address, max) {
  const r = await new Promise((ok,no)=>https.get(url,{
    agent:false, family:4, lookup:(_h,_o,cb)=>cb(null,address,4),
    signal:AbortSignal.timeout(9000), headers:{'user-agent':bot+'/1.0','accept-language':'en-US,en;q=0.9','accept-encoding':'identity'}
  },ok).on('error',no));
  const chunks = [];
  for await (const chunk of r) {
    max -= chunk.length;
    if(max < 0 || /^(audio|video)\//i.test(r.headers['content-type'])) throw Error('limit');
    chunks.push(chunk);
  }
  if(r.headers['content-encoding'] && r.headers['content-encoding'] !== 'identity') throw Error('encoding');
  const headers = Object.entries(r.headers)
    .filter(([name])=>/^(content-type|location|access-control-.*|cross-origin-.*|content-security-policy|x-frame-options|x-content-type-options|referrer-policy|vary|cache-control|link)$/.test(name))
    .map(([name,value])=>({name,value}));
  return {status:r.statusCode,headers,data:Buffer.concat(chunks)};
}
async function policy(u) {
  // Check and pin a public IPv4 address before opening any socket.
  const {address} = await dns.lookup(u.hostname,{family:4});
  if(ip.parse(address).range()!=='unicast') throw Error('address');
  const path = u.origin+'/robots.txt';
  const r = await get(path,address,1024*1024);
  if(![200,404,410].includes(r.status)) throw Error('robots '+r.status);
  const body = r.status===200 ? r.data.toString('utf8') : '';
  if(/<(!doctype|html)/i.test(body)) throw Error('robots html');
  const rules = robots(path,body);
  let delay = Math.max(400,(rules.getCrawlDelay(bot)||0)*1000);
  for(const [,n,t] of body.matchAll(/^\s*request-rate:\s*(\d+)\s*\/\s*(\d+)/gim)) delay = Math.max(delay,1000*t/n);
  return {address,rules,next:Date.now()+Math.max(2000,delay),delay};
}
async function fetchOnce(url,signal) {
  const u = new URL(url);
  if(!origins.has(u.origin)) origins.set(u.origin,policy(u));
  const p = await origins.get(u.origin);
  if(p.rules.isAllowed(url,bot)!==true) throw Error('robots');
  const now = Date.now(), at = Math.max(now,p.next);
  if(at-now>40000 || p.stopped) throw Error('rate');
  p.next = at+p.delay;
  await sleep(at-now);
  if(signal.aborted || p.stopped) throw Error('stopped');
  const r = await get(url,p.address,8<<20);
  if([429,503].includes(r.status)) p.stopped=true;
  const body=sha(r.data);
  fs.writeFileSync(root+'/bytes/'+body,r.data);
  return {body,headers:r.headers,status:r.status};
}
async function record(browser,url,dir) {
  const resources=[], missed=[], seen=new Set();
  let bytes=0, document;
  const lookup = async (key,kind,signal)=>{
    if(!eligible(key)||['Media','Ping','EventSource'].includes(kind)||seen.size>=180||bytes>48<<20) {
      missed.push([kind,'policy']); return;
    }
    const first=!seen.has(key);
    seen.add(key);
    try {
      if(!pending.has(key)) pending.set(key,fetchOnce(key,signal));
      const r=await pending.get(key);
      const data=fs.readFileSync(root+'/bytes/'+r.body);
      if(first) {
        bytes+=data.length;
        resources.push({url:key,kind,...r});
        if(kind==='Document' && r.status===200 && !document) document=key;
      }
      return {...r,data};
    } catch(e) { missed.push([kind,e.message]); }
  };
  let loaded=false, settled=false, error='';
  try {
    ({loaded,settled}=await visit(browser,url,lookup,45000,(_page,r)=>r));
  } catch(e) { error=e.message; }
  writeJson(dir+'/index.json',{url,document,loaded,settled,error,resources,missed});
  console.log(new URL(url).hostname,document?'saved':'skip',resources.length,missed.length,loaded,settled,document?'':missed[0]?.[1]||error.slice(0,40));
}
if(process.argv[1]===new URL(import.meta.url).pathname) {
  const a=args();
  if(!a.live) throw Error('requires explicit --live');
  process.umask(0o077);
  mkdir(root+'/bytes'); mkdir(root+'/pages');
  const todo=fs.readFileSync(new URL('./urls.txt',import.meta.url),'utf8').split(/\s+/).filter(x=>x.startsWith('https://'))
    .filter(x=>!fs.existsSync(root+'/pages/'+new URL(x).hostname)).slice(0,+a.limit||Infinity);
  const b=await launch();
  try {
    await pool(todo,Math.min(+a.jobs||8,12), async url=>{
      const dir=root+'/pages/'+new URL(url).hostname;
      fs.mkdirSync(dir);
      await record(b,url,dir);
    });
  } finally { await b.close(); }
}
