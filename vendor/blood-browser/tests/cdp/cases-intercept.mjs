// Run with run.mjs --lib intercept. Each test has a new browser context.
export const cases = [];
const t = (name, fn) => cases.push({ name, fn });
const cdp = async (context, page, patterns) => {
  const s = await context.newCDPSession(page);
  await s.send('Fetch.enable', { patterns });
  return s;
};
const pause = s => new Promise(resolve => s.once('Fetch.requestPaused', resolve));
const response = urlPattern => [{urlPattern, requestStage:'Response'}];
const text = v => v.base64Encoded ? Buffer.from(v.body ?? v.data, 'base64').toString() : v.body ?? v.data;

t('network cache hit, bypass, restore and clear', async ({ context, page, base, server, eq }) => {
  await page.goto(base + '/');
  const s = await context.newCDPSession(page);
  await s.send('Network.enable');
  const url = '/cached?cache';
  const fetchIt = () => page.evaluate(u => fetch(u).then(r => r.text()), url);
  const count = () => server.seen.filter(x => x.path === '/cached' && x.query === '?cache').length;
  const before = count();
  await fetchIt(); await fetchIt();
  eq(count() - before, 1);
  await s.send('Network.setCacheDisabled', { cacheDisabled:true });
  await fetchIt();
  eq(count() - before, 2);
  await s.send('Network.setCacheDisabled', { cacheDisabled:false });
  await s.send('Network.clearBrowserCache');
  await fetchIt();
  eq(count() - before, 3);
});

t('navigation reload leaves history index alone', async ({ context, page, base, eq }) => {
  await page.goto(base + '/');
  await page.goto(base + '/second');
  const s = await context.newCDPSession(page);
  const before = await s.send('Page.getNavigationHistory');
  await page.reload();
  const after = await s.send('Page.getNavigationHistory');
  eq(after.currentIndex, before.currentIndex);
  await page.goBack();
  eq(await page.title(), 'Home');
});

t('navigation fragment and back share one document', async ({ page, base, eq }) => {
  await page.goto(base + '/');
  await page.evaluate(() => window.marker = 5);
  await page.goto(base + '/#a');
  await page.goBack();
  eq([page.url(), await page.evaluate(() => window.marker)], [base + '/', 5]);
});

t('response intercept navigation: read and fulfill', async ({ context, page, base, eq, ok }) => {
  const s = await cdp(context, page, response('*/second'));
  const paused = pause(s);
  const nav = page.goto(base + '/second');
  const {requestId, responseStatusCode} = await paused;
  eq(responseStatusCode, 200);
  ok(text(await s.send('Fetch.getResponseBody', {requestId})).includes('Second page'));
  await s.send('Fetch.fulfillRequest', {requestId, responseCode:201, responseHeaders:[{name:'Content-Type', value:'text/html'}], body:Buffer.from('<title>patched</title>').toString('base64')});
  eq((await nav).status(), 201);
  eq(await page.title(), 'patched');
});

t('script response is held before execution', async ({ context, page, base, eq }) => {
  const s = await cdp(context, page, response('*/script.js'));
  const paused = pause(s);
  const nav = page.goto(base + '/assets');
  const {requestId} = await paused;
  eq(await page.evaluate(() => typeof window.fromScript), 'undefined');
  await s.send('Fetch.failRequest', {requestId, errorReason:'Aborted'});
  await nav;
  eq(await page.evaluate(() => typeof window.fromScript), 'undefined');
});

t('per-request response interception preserves body and changes status', async ({ context, page, base, eq }) => {
  await page.goto(base + '/');
  const s = await cdp(context, page, [{urlPattern:'*/plain.txt'}]);
  const start = pause(s);
  const fetchIt = page.evaluate(async () => { const r = await fetch('/plain.txt'); return [r.status, await r.text()]; });
  const a = await start;
  const reply = pause(s);
  await s.send('Fetch.continueRequest', {requestId:a.requestId, interceptResponse:true});
  const b = await reply;
  eq(b.responseStatusCode, 200);
  await s.send('Fetch.continueResponse', {requestId:b.requestId, responseCode:202, responsePhrase:'Accepted', responseHeaders:b.responseHeaders});
  eq(await fetchIt, [202,'plain body']);
});

t('response stream can be read in parts then replaced', async ({ context, page, base, eq }) => {
  await page.goto(base + '/');
  const s = await cdp(context, page, response('*/chunks'));
  const paused = pause(s);
  const fetchIt = page.evaluate(() => fetch('/chunks').then(r => r.text()));
  const {requestId} = await paused;
  const {stream} = await s.send('Fetch.takeResponseBodyAsStream', {requestId});
  let result = '';
  for (let i=0; i<10; i++) {
    const part = await s.send('IO.read', {handle:stream, size:2});
    result += text(part);
    if (part.eof) break;
  }
  eq(result,'abcdef');
  await s.send('IO.close', {handle:stream});
  await s.send('Fetch.fulfillRequest', {requestId, responseCode:200, body:Buffer.from('done').toString('base64')});
  eq(await fetchIt, 'done');
});

t('auth challenge on fetch, not document', async ({ browser, base, eq }) => {
  const ctx = await browser.newContext({httpCredentials:{username:'user',password:'pass'}});
  try {
    const page = await ctx.newPage();
    await page.goto(base + '/');
    eq(await page.evaluate(() => fetch('/auth').then(r => r.status)), 200);
  } finally { await ctx.close(); }
});

t('offline can still fulfill a route', async ({ context, page, base, eq }) => {
  await page.goto(base + '/');
  await page.route('**/plain.txt', r => r.fulfill({body:'mock'}));
  await context.setOffline(true);
  eq(await page.evaluate(() => navigator.onLine), false);
  eq(await page.evaluate(() => fetch('/plain.txt').then(r=>r.text())), 'mock');
  eq(await page.evaluate(() => fetch('/api/data').then(()=>false,()=>true)), true);
});

t('connection latency does not stall the command channel', async ({context, page, base, ok, eq}) => {
  await page.goto(base + '/');
  const s = await context.newCDPSession(page);
  await s.send('Network.emulateNetworkConditions', { offline:false, latency:280, downloadThroughput:-1, uploadThroughput:-1 });
  const start = Date.now();
  await page.evaluate(() => { window.done = false; window.x = fetch('/plain.txt').then(r=>r.text()).then(t=>{window.done=true;return t}); });
  await page.waitForTimeout(70);
  eq(await page.evaluate(()=>window.done),false);
  eq(await page.evaluate(()=>window.x),'plain body');
  ok(Date.now() - start >= 250);
});

t('download URL-encoded name, attachment beats fallback', async ({page, base, eq}) => {
  await page.goto(base+'/');
  const wait = page.waitForEvent('download');
  await page.evaluate(() => { const a=document.createElement('a'); a.href='/download-name'; a.download='link.txt'; document.body.appendChild(a); a.click(); });
  const download=await wait;
  eq(download.suggestedFilename(), 'héllo.txt');
  eq(await download.failure(), null);
});

t('download cancel during transfer', async ({page, base, eq}) => {
  await page.goto(base+'/');
  const wait = page.waitForEvent('download');
  await page.evaluate(() => { const a=document.createElement('a'); a.href='/download-slow'; document.body.appendChild(a); a.click(); });
  const download = await wait;
  await download.cancel();
  eq(await download.failure(), 'canceled');
});

t('data URL download', async ({page, base, eq}) => {
  const fs = await import('node:fs/promises');
  await page.goto(base+'/');
  const wait = page.waitForEvent('download');
  await page.evaluate(() => { const a=document.createElement('a'); a.href='data:text/plain,abc'; a.download='made.txt'; document.body.appendChild(a); a.click(); });
  const download = await wait;
  eq(download.suggestedFilename(), 'made.txt');
  eq(await fs.readFile(await download.path(), 'utf8'), 'abc');
});

t('Playwright records and replays HAR without origin access', async ({browser, base, server, eq}) => {
  const fs = await import('node:fs/promises');
  const dir = await fs.mkdtemp('/tmp/route-har-');
  const path = dir + '/network.har';
  try {
    const record = await browser.newContext({ recordHar: {path} });
    try {
      const p = await record.newPage();
      await p.goto(base + '/?har');
      eq(await p.evaluate(()=>fetch('/plain.txt?har').then(r=>r.text())), 'plain body');
    } finally { await record.close(); }
    const before = server.seen.filter(x=>x.query==='?har').length;
    const replay = await browser.newContext();
    try {
      await replay.routeFromHAR(path);
      const p = await replay.newPage();
      await p.goto(base + '/?har');
      eq(await p.evaluate(()=>fetch('/plain.txt?har').then(r=>r.text())), 'plain body');
      eq(server.seen.filter(x=>x.query==='?har').length,before);
    } finally { await replay.close(); }
  } finally { await fs.rm(dir, {recursive:true,force:true}); }
});

t('two pushes and a replace in one task keep state and forward history', async ({ context, page, base, eq }) => {
  await page.goto(base + '/');
  await page.evaluate(() => {
    history.pushState({n:1}, '', '/first');
    history.pushState({n:2}, '', '/old');
    history.replaceState({n:3}, '', '/third');
  });
  const s = await context.newCDPSession(page);
  eq((await s.send('Page.getNavigationHistory')).entries.slice(-3).map(e=>e.url), [base+'/',base+'/first',base+'/third']);
  await page.goBack();
  eq(await page.evaluate(()=>[location.pathname, history.state.n]), ['/first',1]);
  await page.goForward();
  eq(await page.evaluate(()=>[location.pathname, history.state.n]), ['/third',3]);
});

t('the observer sees wire headers, fetch still cannot read Set-Cookie', async ({ context, page, base, eq, ok }) => {
  await page.goto(base + '/');
  await context.addCookies([{name:'key',value:'value',url:base}]);
  const response = page.waitForResponse('**/set-cookie');
  eq(await page.evaluate(()=>fetch('/set-cookie').then(r=>r.headers.get('set-cookie'))), null);
  const r = await response;
  eq((await r.request().allHeaders()).cookie, 'key=value');
  const cookies = await r.headerValues('set-cookie');
  ok(cookies.some(h=>h.includes('a=1')) && cookies.some(h=>h.includes('HttpOnly')));
});

t('route cookie changes do not override the jar', async ({ page, base, eq }) => {
  await page.goto(base + '/');
  await page.evaluate(()=>document.cookie='key=value');
  let seen;
  await page.route('**/api/echo',async r=>{
    const headers=await r.request().allHeaders();
    seen=headers.cookie;
    await r.continue({headers:{...headers,cookie:'changed=no'}});
  });
  const result=await page.evaluate(()=>fetch('/api/echo').then(r=>r.json()).then(j=>j.headers.cookie));
  eq([seen,result],['key=value','key=value']);
});

t('route skips non-network data URLs', async ({page,base,eq}) => {
  await page.goto(base+'/');
  const urls = [];
  await page.route('**/*',r=>{urls.push(r.request().url());return r.continue()});
  eq(await page.evaluate(()=>fetch('data:text/plain,abc').then(r=>r.text())), 'abc');
  eq(urls, []);
});

t('intercept real subresource redirect at response stage', async ({ context, page, base, eq }) => {
  await page.goto(base+'/');
  const s = await cdp(context, page, response('*/redirect'));
  const paused = pause(s);
  const fetchIt = page.evaluate(async () => { const r = await fetch('/redirect'); return [r.redirected, r.url, r.status]; });
  const a = await paused;
  eq(a.responseStatusCode, 302);
  await s.send('Fetch.continueRequest', {requestId:a.requestId});
  eq(await fetchIt,[true,base+'/second',200]);
});

t('a mocked fetch redirect follows Location', async ({ page, base, eq }) => {
  await page.goto(base+'/');
  await page.route('**/redirect-this', r=>r.fulfill({status:302, headers:{location:'/plain.txt'}}));
  eq(await page.evaluate(()=>fetch('/redirect-this').then(r=>r.text())), 'plain body');
});

t('context proxy credentials never become origin authorization', async ({ browser, base, eq, ok }) => {
  const {createServer} = await import('node:http');
  const seen = [];
  const proxy = createServer((req, res) => {
    seen.push(req.headers);
    if (req.headers['proxy-authorization'] !== 'Basic '+Buffer.from('local:fixture').toString('base64')) {
      res.writeHead(407,{'Proxy-Authenticate':'Basic realm="local"'});
      return res.end();
    }
    res.writeHead(200, {'content-type':'text/html'});
    res.end('<title>proxied</title>');
  });
  await new Promise(resolve=>proxy.listen(0,'127.0.0.1',resolve));
  try {
    const ctx = await browser.newContext({proxy:{server:'http://127.0.0.1:'+proxy.address().port, username:'local', password:'fixture'}});
    try {
      const p=await ctx.newPage();
      await p.goto(base+'/');
      eq(await p.title(),'proxied');
      ok(seen.length>=1);
      ok(seen.every(h=>!h.authorization));
    } finally { await ctx.close(); }
  } finally { proxy.closeAllConnections(); proxy.close(); }
});

t('reload validates a fresh document while the consumer sees its cached bytes', async ({ context, page, base, eq, ok }) => {
  const s = await context.newCDPSession(page);
  await s.send('Network.enable');
  const codes=[];
  s.on('Network.responseReceivedExtraInfo',e=>codes.push(e.statusCode));
  await page.goto(base+'/validator');
  await page.reload();
  eq(await page.title(), 'Validated');
  ok(codes.includes(304));
});

t('a fulfilled preflight must grant the method before the actual request goes out', async ({ context, page, server, base, other, eq }) => {
  await page.goto(base+'/');
  // Chrome exposes preflight pauses under a URL pattern but rejects
  // 'Preflight' as a Fetch.enable filter. Continue the author request.
  const s = await cdp(context, page, [{urlPattern:'*/cors-probe*'}]);
  for (const allow of [false,true]) {
    const url = other+'/cors-probe?allow='+allow;
    let listener;
    const pending = new Promise((resolve,reject) => {
      listener = e => {
        if (e.request.method === 'OPTIONS') resolve(e);
        else s.send('Fetch.continueRequest', {requestId:e.requestId}).catch(reject);
      };
      s.on('Fetch.requestPaused',listener);
    });
    const fetched = page.evaluate(url => fetch(url,{method:'DELETE',headers:{'X-Probe':'ok'}}).then(r=>r.text(),()=> 'denied'),url);
    const event=await pending;
    eq(event.request.method,'OPTIONS');
    await s.send('Fetch.fulfillRequest',{requestId:event.requestId,responseCode:204,responseHeaders:[
      {name:'Access-Control-Allow-Origin',value:'*'},
      {name:'Access-Control-Allow-Headers',value:'x-probe'},
      {name:'Access-Control-Allow-Methods',value:allow?'DELETE':'GET'},
      {name:'Access-Control-Max-Age',value:'0'},
    ]});
    eq(await fetched,allow?'cross':'denied');
    s.off('Fetch.requestPaused', listener);
    eq(server.seen.filter(r=>r.path+r.query==='/cors-probe?allow='+allow).map(r=>r.method), allow?['DELETE']:[]);
  }
});

t('context permissions honor origin and reset for an open page', async ({ context, page, base, eq }) => {
  await page.goto(base+'/');
  const state = () => page.evaluate(async ()=>(await navigator.permissions.query({name:'geolocation'})).state);
  eq(await state(), 'prompt');
  await context.grantPermissions(['geolocation'], {origin:base});
  eq(await state(), 'granted');
  const second=await context.newPage();
  await second.goto(base+'/second');
  eq(await second.evaluate(async ()=>(await navigator.permissions.query({name:'geolocation'})).state), 'granted');
  await context.clearPermissions();
  eq(await state(), 'prompt');
});

t('synchronous XHR does not time out at a redirect hop', async ({page,base,eq}) => {
  await page.goto(base+'/');
  await page.route('**/*',r=>r.continue());
  eq(await page.evaluate(()=>{
    const x=new XMLHttpRequest();
    x.open('GET','/redirect',false);
    x.send();
    return [x.status, x.responseURL];
  }),[200,base+'/second']);
});

t('fulfillment distinguishes a CORS grant from missing credential permission', async ({page, base, other, eq}) => {
  await page.goto(base+'/');
  await page.route('**/allowed', r=>r.fulfill({body:'ok'}));
  await page.route('**/forbidden', r=>r.fulfill({headers:{'Access-Control-Allow-Origin':base},body:'hidden'}));
  eq(await page.evaluate(u=>fetch(u).then(r=>r.text()),other+'/allowed'),'ok');
  eq(await page.evaluate(u=>fetch(u,{credentials:'include'}).then(()=>false,()=>true),other+'/forbidden'),true);
});

t('aborting an unsent fetch retires its route', async ({page,base,ok}) => {
  await page.goto(base+'/');
  let signal; const held = new Promise(resolve=>signal=resolve);
  await page.route('**/plain.txt', signal);
  await page.evaluate(()=>{window.abortIt = new AbortController(); fetch('/plain.txt',{signal:abortIt.signal}).catch(()=>{});});
  const route=await held;
  const failed=page.waitForEvent('requestfailed');
  await page.evaluate(()=>abortIt.abort());
  ok(/abort|cancel/i.test((await failed).failure().errorText));
  await route.abort();
});

t('storageState restores IndexedDB in a fresh context and isolates it by origin', async ({ browser, page, context, base, other, eq }) => {
  await page.goto(base+'/');
  await page.evaluate(()=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('db',2);
    req.onupgradeneeded=()=>{
      const store=req.result.createObjectStore('items',{keyPath:'id',autoIncrement:true});
      store.createIndex('byName','name',{unique:true});
      store.put({name:'saved',data:[42]});
    };
    req.onsuccess=()=>{req.result.close();resolve(true)};
    req.onerror=()=>reject(req.error);
  }));
  const state=await context.storageState({indexedDB:true});
  eq(state.origins.find(o=>o.origin===base).indexedDB[0].stores[0].records.length,1);
  const c=await browser.newContext({storageState:state});
  try {
    const next=await c.newPage();
    await next.goto(other+'/');
    eq(await next.evaluate(()=>indexedDB.databases()),[]);
    await next.goto(base+'/second');
    eq(await next.evaluate(()=>indexedDB.databases()),[{name:'db',version:2}]);
    eq(await next.evaluate(()=>new Promise((resolve,reject)=>{
      const r=indexedDB.open('db');
      r.onsuccess=()=>{
        const t=r.result.transaction('items').objectStore('items').index('byName').get('saved');
        t.onsuccess=()=>resolve(t.result);
        t.onerror=()=>reject(t.error);
      };
      r.onerror=()=>reject(r.error);
    })),{name:'saved',id:1,data:[42]});
  } finally {await c.close();}
});

t('routeWebSocket can answer a page without a server connection', async ({page,base,eq})=>{
  await page.routeWebSocket('**/mock', ws=>ws.onMessage(m=>ws.send('answer: '+m)));
  await page.goto(base+'/');
  eq(await page.evaluate(()=>new Promise((resolve,reject)=>{
    const ws=new WebSocket(location.origin.replace('http','ws')+'/mock');
    ws.onopen=()=>ws.send('ping');
    ws.onmessage=e=>{ws.close();resolve(e.data)};
    ws.onerror=()=>reject(new Error('unexpected network'));
  })),'answer: ping');
});

t('revoking a blob immediately after clicking does not cancel its download',async ({page,base,eq})=>{
  const fs = await import('node:fs/promises');
  await page.goto(base+'/');
  const pending = page.waitForEvent('download');
  await page.evaluate(()=>{
    const a=document.body.appendChild(document.createElement('a'));
    const u=URL.createObjectURL(new Blob(['snapshot']));
    a.href=u;a.download='text.txt';a.click();URL.revokeObjectURL(u);a.remove();
  });
  const result=await pending;
  eq(await fs.readFile(await result.path(),'utf8'),'snapshot');
});

t('attachment reached through a nested frame downloads on its owner page',async ({page,base,eq})=>{
  const fs = await import('node:fs/promises');
  await page.goto(base+'/frames');
  const nested = page.frames().find(f=>f.url()===base+'/second');
  const pending = page.waitForEvent('download');
  await nested.evaluate(()=>{const a=document.createElement('a');a.href='/file.bin';document.body.appendChild(a);a.click()});
  const result = await pending;
  eq([...await fs.readFile(await result.path())],[0,1,2,250,251]);
  eq(page.url(),base+'/frames');
});

t('paused client clock survives navigation and delivers just the due intervals', async ({page,base,eq})=>{
  await page.clock.install({time:new Date('2024-01-01T00:00:00Z')});
  await page.clock.pauseAt(new Date('2024-01-01T00:01:00Z'));
  await page.goto(base+'/');
  await page.evaluate(()=>{window.ticks=0;setInterval(()=>ticks++,1000)});
  await page.clock.runFor(2500);
  eq(await page.evaluate(()=>[Date.now(),ticks]),[1704067262500,2]);
});
