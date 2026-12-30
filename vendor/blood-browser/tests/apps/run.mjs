#!/usr/bin/env node
import {isDeepStrictEqual} from 'node:util';
import {Browser, load, withTimeout} from '../lab/cdp.mjs';
import {serve} from '../lab/server.mjs';
import {args, at, filterRegex, pool, readJson, run, shard, writeJson} from '../lab/util.mjs';

const o = args();
const mode = o._[0];
if (!['chrome','page','eval'].includes(mode))
  throw Error('run.mjs chrome|page|eval [--suite corpus|extra] [--filter FILTER (.*, literal, ^prefix, suffix$, a|b)] [--bin FILE] [--out FILE]');
const root = at('script-apps');
const server = await serve({tmp:root});
const start = performance.now();

// Use the existing two routes, viewport sizes, generated files AND API. Assert
// the ordered text of all six articles, not just the presence of SSR markup.
async function corpus() {
  const posts = await Promise.all([1,2].map(async n => {
    const response = await fetch(server.origin+'/api/posts?limit=6&page='+n);
    return (await response.json()).items;
  }));
  return readJson(at('corpus/apps/index.json')).pages.map(p => {
    const [,name,tab] = p.id.split('/');
    const group = {react:'React 19',preact:'Preact',vue:'Vue 3',svelte:'Svelte 5',solid:'Solid',
      lit:'Lit',jquery:'jQuery',alpine:'Alpine',angular:'Angular',astro:'Astro',
      next:'Next.js',nuxt:'Nuxt',htmx:'htmx'}[name] || name;
    const expected = posts[Number(tab==='older')].map(({title,body,author},i) =>
      name==='htmx' ? tab+' item '+(i+1) : title+body+(['next','astro'].includes(name)?'':author));
    const dir = at('corpus/apps',name);
    return {...p, group, expected, selector:'article', dir, script:['next','nuxt','astro'].includes(name)?null:'app.js'};
  });
}

async function chrome(browser,p,url) {
  const page = await browser.page(p);
  try {
    const read = 'Array.from(document.querySelectorAll('+JSON.stringify(p.selector)+'), n => n.textContent)';
    const result = await load(page,url,{...p,limit:5000,quiet:350});
    const text = await page.eval(read);
    if (!result.settled) result.errors.push('did not settle');
    return {text,errors:result.errors};
  } finally { await page.close(); }
}

async function blood(p,url) {
  const argv = [url,p.selector];
  if (mode==='eval') argv.push(p.dir+'/index.html',p.dir+'/'+p.script);
  const r = await run(o.bin || at('appprobe'),argv,{timeout:12000,env:{APP_WIDTH:p.width,APP_HEIGHT:p.height}});
  if (r.code!==0) throw Error(r.timedOut?'timeout':(r.error || r.signal || 'exit '+r.code)+' '+r.stderr.slice(0,500));
  return JSON.parse(r.stdout);
}

let browser;
try {
  let pages = [];
  if (!o.suite || o.suite==='corpus') pages.push(...await corpus());
  if (!o.suite || o.suite==='extra') pages.push(...readJson(root+'/index.json').map(p =>
    ({width:1280,height:720,...p,dir:root+'/'+p.id})));
  if (mode==='eval') pages = pages.filter(p => p.script);
  if (o.filter) { const filter = filterRegex(o.filter); pages = pages.filter(p => filter.test(p.id)); }
  pages = shard(pages,o.shard);
  if (!pages.length) throw Error('empty selection');
  if (mode==='chrome') browser = await Browser.launch({args:['--disable-webgl']});
  const rows = [];
  await pool(pages,+(o.jobs || 4),async (p,i) => {
    const t = performance.now(), url = server.url(p);
    let r;
    try {
      r = browser ? await withTimeout(chrome(browser,p,url),15000,p.id) : await blood(p,url);
    } catch (e) { r = {text:[],errors:[String(e)]}; }
    const pass = r.errors.length===0 && isDeepStrictEqual(r.text,p.expected);
    rows[i] = {id:p.id,group:p.group,pass,expected:p.expected,...r,ms:Math.round(performance.now()-t)};
    console.log(pass?'ok':'FAIL',p.id, (r.errors[0] ?? (pass?'':'text: '+JSON.stringify(r.text))).split('\n')[0].slice(0,140));
  });
  const ms = Math.round(performance.now()-start);
  const passed = rows.filter(r=>r.pass).length;
  const groups = {};
  for (const {group,pass} of rows) {
    const totals = groups[group] ??= {passed:0,total:0};
    totals.total++;
    if (pass) totals.passed++;
  }
  writeJson(o.out || at('script-'+mode+'.json'),{mode,chrome:browser?.version,ms,passed,groups,rows});
  if (o.table) {
    console.log('| Framework or feature | Pass / total |\n|---|---:|');
    for (const name of Object.keys(groups).sort()) {
      const g = groups[name];
      console.log('| '+name+' | '+g.passed+'/'+g.total+' |');
    }
  }
  console.log(mode,passed+'/'+rows.length,ms+'ms');
  if (passed!==rows.length) process.exitCode = 1;
} finally {
  await browser?.close();
  await server.close();
}
