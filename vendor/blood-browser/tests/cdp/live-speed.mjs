// Local Playwright comparison. From the repository root:
//   npm ci --prefix tests/cdp && npm ci --prefix bench/color-animation
//   node tests/cdp/node_modules/playwright-core/cli.js install chromium --no-shell
//   node tests/cdp/live-speed.mjs form-react-40-1-1-300 5 BEFORE AFTER chrome
//   node tests/cdp/live-speed.mjs fields-react-40-50-8-300 5 BEFORE AFTER chrome
// Case: task-app-delayMs-pages-tabs-rows. "read" gets the visible article text;
// "fields" extracts controls and their labels instead. No external traffic or submissions.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const [mode, repeats, ...bins] = process.argv.slice(2);
const [task, app, delay, pages, tabs, rows] = mode.split('-');
assert.equal(mode.split('-').length, 6);
assert(['form','read','fields'].includes(task) && ['react','plain'].includes(app));
for (const n of [delay,pages,tabs,rows,repeats]) assert(/^\d+$/.test(n) && Number.isSafeInteger(+n));
assert(+pages >= +tabs && +tabs && +repeats && bins.length && (+rows || task === 'form'));

const dir = new URL('../../bench/color-animation/', import.meta.url);
const {build} = createRequire(new URL('package.json', dir))('esbuild');
const bundle = await build({
  stdin: {resolveDir:fileURLToPath(dir), loader:'jsx', contents:`
    import React from 'react';
    import {createRoot} from 'react-dom/client';
    import {flushSync} from 'react-dom';
    function Login() {
      const [email, setEmail] = React.useState('');
      const [password, setPassword] = React.useState('');
      const [status, setStatus] = React.useState('Draft');
      return <form onSubmit={e=>{e.preventDefault(); setStatus(email + ':' + password.length)}}>
        <label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>
        <label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)}/></label>
        <button disabled={!email || !password}>Continue</button><output>{status}</output>
      </form>;
    }
    const root = createRoot(document.querySelector('main'));
    flushSync(()=>root.render(<>
      {window.login && <Login/>}
      {window.trips.map(t=><article key={t.id}>
        <h2>{t.name}</h2><p>{t.text}</p>
        {window.save && <><input type="checkbox" id={t.id}/><label htmlFor={t.id}>Save {t.name}</label></>}
      </article>)}
    </>));
  `},
  bundle:true, write:false, minify:true, define:{'process.env.NODE_ENV':'"production"'}
});
const script = bundle.outputFiles[0].text;
const style = 'body{font:16px sans-serif}main{max-width:640px;margin:auto}form label,output{display:block}input,button{padding:8px}article{border-bottom:1px solid #ddd}';
const login = task === 'form', save = task !== 'read';
const form = `<form><label>Email<input type="email"></label><label>Password<input type="password"></label>
<button>Continue</button><output>Draft</output></form>
<script>document.querySelector('form').onsubmit=function(e){
e.preventDefault();document.querySelector('output').textContent=this.elements[0].value+':'+this.elements[1].value.length}</script>`;
function trips(page) {
  return Array.from({length:+rows}, (_,i)=>({
    id:`trip-${page}-${i}`, name:`Trip ${page} / ${i}`, text:'The early train stops at five stations on the way to the coast.'
  }));
}
function documentFor(page) {
  const head = '<!doctype html><meta charset=utf-8><title>Trips</title>';
  const items = trips(page);
  if (app === 'react') return `${head}<link rel=stylesheet href="/style.css"><script defer src="/app.js"></script>
    <main></main><script>window.login=${login};window.save=${save};window.trips=${JSON.stringify(items)}</script>`;
  return `${head}<style>${style}</style><main>${login ? form : ''}${items.map(t=>
    `<article><h2>${t.name}</h2><p>${t.text}</p>${save ? `<input type="checkbox" id="${t.id}"><label for="${t.id}">Save ${t.name}</label>` : ''}</article>`
  ).join('')}</main>`;
}
const server = createServer((req,res)=>{
  let type, body;
  if (req.url === '/app.js') [type,body] = ['text/javascript',script];
  else if (req.url === '/style.css') [type,body] = ['text/css',style];
  else if (/^\/\d+$/.test(req.url)) [type,body] = ['text/html',documentFor(req.url.slice(1))];
  else return res.writeHead(404).end();
  const send = ()=>{
    res.writeHead(200, {'Content-Type':type, 'Cache-Control':'no-store'});
    res.end(body);
  };
  if (+delay) setTimeout(send,+delay); else send();
});

const now = () => performance.now();
async function trial(bin) {
  const start = now();
  const browser = await chromium.launch({
    executablePath:bin === 'chrome' ? chromium.executablePath() : resolve(bin), chromiumSandbox:true
  });
  const launched = now();
  try {
    const ctx = await browser.newContext();
    ctx.setDefaultTimeout(10000);
    const pool = await Promise.all(Array.from({length:+tabs}, ()=>ctx.newPage()));
    const ready = now();
    const samples = [];
    let next = 0;
    await Promise.all(pool.map(async page=>{
      const errors = [];
      page.on('pageerror', e=>errors.push(e.message));
      page.on('requestfailed', r=>errors.push(r.url()));
      page.on('response', r=>{ if (!r.ok()) errors.push(r.url()); });
      while (next < +pages) {
        const id = next++;
        const begin = now();
        const response = await page.goto(`http://127.0.0.1:${server.address().port}/${id}`, {waitUntil:'load'});
        const loaded = now();
        assert.equal(response.status(),200);
        if (login) {
          await page.getByLabel('Email').fill('user@example.test');
          await page.getByLabel('Password').fill('example');
          await page.getByRole('button',{name:'Continue'}).click();
          assert.equal(await page.locator('output').textContent(),'user@example.test:7');
        } else if (save) {
          const fields = await page.evaluate(()=>Array.from(document.querySelectorAll('input'),
            el=>[el.id, el.labels[0].textContent]));
          assert.deepEqual(fields, trips(id).map(t=>[t.id,'Save '+t.name]));
        } else {
          const content = await page.locator('main').innerText();
          assert.equal(content.replaceAll('\n',''), trips(id).map(t=>t.name+t.text).join(''));
        }
        const end = now();
        assert.deepEqual(errors,[]);
        samples.push({goto:loaded-begin, action:end-loaded});
      }
    }));
    const end = now();
    assert.equal(samples.length,+pages);
    const p50 = key => samples.map(s=>s[key]).sort((a,b)=>a-b)[Math.floor(samples.length/2)];
    return {mode,bin,launch:launched-start,setup:ready-launched,work:end-ready,total:end-start,
      goto:p50('goto'),action:p50('action')};
  } finally { await browser.close(); }
}

server.listen(0,'127.0.0.1');
await once(server,'listening');
try {
  for (let i=0; i<+repeats; i++) {
    for (const bin of bins) console.log(JSON.stringify(await trial(bin)));
    bins.push(bins.shift());
  }
} finally { server.close(); }
