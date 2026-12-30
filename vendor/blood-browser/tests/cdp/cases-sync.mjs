// Run with the Playwright branch of tests/cdp/run.mjs (--lib sync).
export const cases=[];
const t=(name,fn)=>cases.push({name,fn});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const xhr=(page,path)=>page.evaluate(url=>{
  const x=new XMLHttpRequest();
  x.open('GET',url,false);
  x.send();
  return [x.status,x.responseText];
},path);
t('sync XHR holds past the old fallback deadline and can be fulfilled',async({page,base,eq,server})=>{
  await page.goto(base+'/');
  const hits=[];
  await page.route('**/plain.txt?sync',async r=>{
    await delay(700);
    hits.push(r.request().url());
    await r.fulfill({status:201,body:'held response'});
  });
  const result=await xhr(page,'/plain.txt?sync');
  eq(result,[201,'held response']);
  eq(hits,[base+'/plain.txt?sync']);
  eq(server.seen.filter(r=>r.path==='/plain.txt' && r.query==='?sync').length,0);
});
t('sync XHR can change method, headers and body and preserve observer identity',async({page,base,eq})=>{
  await page.goto(base+'/');
  const starts=[];
  page.on('request',r=>starts.push(r.url()));
  await page.route('**/api/echo',r=>r.continue({method:'POST',postData:'new',headers:{'X-Sent':'yes'}}));
  const result=await xhr(page,'/api/echo');
  const value=JSON.parse(result[1]);
  eq([value.method,value.body,value.headers['x-sent']], ['POST','new','yes']);
  eq(starts,[base+'/api/echo']);
});
t('sync XHR abort unblocks script with NetworkError',async({page,base,eq})=>{
  await page.goto(base+'/');
  await page.route('**/plain.txt',r=>r.abort('failed'));
  eq(await page.evaluate(()=>{const x=new XMLHttpRequest();x.open('GET','/plain.txt',false);try{x.send();return x.status}catch(e){return e.name}}),'NetworkError');
});
t('read a paused sync response and replace it before script sees it',async({page,context,base,eq})=>{
  await page.goto(base+'/');
  const s=await context.newCDPSession(page);
  await s.send('Fetch.enable',{patterns:[{urlPattern:'*/chunks',requestStage:'Response'}]});
  const pause=new Promise(r=>s.once('Fetch.requestPaused',r));
  const result=xhr(page,'/chunks');
  const {requestId}=await pause;
  const got=await s.send('Fetch.getResponseBody',{requestId});
  eq(got.base64Encoded?Buffer.from(got.body,'base64').toString():got.body,'abcdef');
  await s.send('Fetch.fulfillRequest',{requestId,responseCode:200,body:Buffer.from('instead').toString('base64')});
  eq(await result,[200,'instead']);
});
t('worker importScripts obeys a route',async({page,base,eq})=>{
  await page.goto(base+'/');
  await page.route('**/script.js',r=>r.fulfill({contentType:'text/javascript',body:'self.value=777;'}));
  const result=await page.evaluate(()=>new Promise((resolve,reject)=>{
    const source='importScripts('+JSON.stringify(location.origin+'/script.js')+');postMessage(self.value)';
    const w=new Worker(URL.createObjectURL(new Blob([source],{type:'text/javascript'})));
    w.onmessage=e=>{w.terminate();resolve(e.data)};
    w.onerror=e=>reject(new Error(e.message));
  }));
  eq(result,777);
});
t('a page session never hears half of a worker request',async({page,context,base,eq})=>{
  await page.goto(base+'/');
  const s=await context.newCDPSession(page);
  await s.send('Network.enable');
  const open=new Set();
  s.on('Network.requestWillBeSent',e=>open.add(e.requestId));
  s.on('Network.requestWillBeSentExtraInfo',e=>open.add(e.requestId));
  s.on('Network.loadingFinished',e=>open.delete(e.requestId));
  const result=await page.evaluate(()=>new Promise((resolve,reject)=>{
    const source='importScripts('+JSON.stringify(location.origin+'/worker-import.js')+');const x=new XMLHttpRequest;x.open("GET",'+JSON.stringify(location.origin+'/plain.txt')+',false);x.send();postMessage([self.fromImport,x.status,x.responseText])';
    const w=new Worker(URL.createObjectURL(new Blob([source],{type:'text/javascript'})));
    w.onmessage=e=>resolve(e.data);
    w.onerror=e=>reject(new Error(e.message));
  }));
  eq(result,[7,200,'plain body']);
  await delay(300);
  eq([...open],[]);
});

t('disabling Fetch releases a synchronous XHR',async({context,page,base,eq})=>{
  await page.goto(base+'/');
  const c=await context.newCDPSession(page);
  await c.send('Fetch.enable',{patterns:[{urlPattern:'*/plain.txt*'}]});
  const paused=new Promise(r=>c.once('Fetch.requestPaused',r));
  const result=xhr(page,'/plain.txt?disable');
  await paused;
  await c.send('Fetch.disable');
  eq((await result)[0],200);
});
t('non-persisted pageshow and document timestamps follow load',async({page,base,eq,ok})=>{
  await page.addInitScript(()=>{
    window.sequence=[];
    for (const name of ['DOMContentLoaded','load','pageshow'])
      addEventListener(name,e=>sequence.push(name==='pageshow'?[name,e.persisted]:name));
  });
  await page.goto(base+'/');
  await page.waitForFunction(()=>sequence.length===3);
  const [seq,t1,t2]=await page.evaluate(()=>[sequence,performance.timing.domContentLoadedEventEnd,performance.timing.loadEventEnd]);
  eq(seq,['DOMContentLoaded','load',['pageshow',false]]);
  ok(t1>0 && t2>=t1);
});
t('an explicit Referer does not leak through a no-referrer document',async({page,base,other,eq})=>{
  await page.route('**/policy',r=>r.fulfill({contentType:'text/html',headers:{'referrer-policy':'no-referrer'},body:'<script>fetch("/plain.txt?policy")</script>'}));
  const observed=page.waitForRequest(r=>r.url().endsWith('?policy'));
  await page.goto(base+'/policy',{referer:other+'/source'});
  const request=await observed;
  eq((await request.allHeaders()).referer,undefined);
});
t('window.stop exists in child frames and releases the parent',async({page,base,eq})=>{
  await page.route('**/child-stop',r=>r.fulfill({contentType:'text/html',body:'<script>setTimeout(()=>window.stop(),50)</script><link rel="stylesheet" href="/blocked.css">'}));
  await page.route('**/blocked.css',()=>{});
  await page.goto(base+'/');
  await page.setContent('<iframe src="/child-stop"></iframe>');
  eq(await page.frames()[1].evaluate(()=>typeof window.stop),'function');
});
t('link commit cannot be mistaken for the subsequent history traversal',async({page,base,eq})=>{
  await page.goto(base+'/');
  await page.setContent('<a href="/second">next</a>');
  await page.click('a');
  const back=await page.goBack();
  eq(back.url(),base+'/');
  eq((await page.goForward()).url(),base+'/second');
});
t('worker under a frame has that frame as its request owner',async({page,base,eq})=>{
  await page.goto(base+'/');
  await page.setContent('<iframe src="/second"></iframe>');
  const child=page.frames()[1], pending=page.waitForEvent('worker');
  await child.evaluate(()=>{window.w=new Worker(URL.createObjectURL(new Blob(['self.onmessage=()=>{}'], {type:'text/javascript'})))});
  const w=await pending;
  const request=page.waitForRequest(base+'/plain.txt?worker-frame');
  await w.evaluate(url=>fetch(url).then(r=>r.text()),base+'/plain.txt?worker-frame');
  eq((await request).frame()===child,true);
});
t('storage from a transient target is available after it closes',async({context,page,base,eq})=>{
  await page.goto(base+'/');
  const tab=await context.newPage();
  await tab.goto(base+'/second');
  await tab.evaluate(()=>localStorage.setItem('test','new'));
  await tab.close();
  eq(await page.evaluate(()=>localStorage.getItem('test')),'new');
});
t('attachment ends a click navigation and completes separately',async({page,base,eq})=>{
  await page.goto(base+'/downloads');
  const [d]=await Promise.all([page.waitForEvent('download'),page.click('#att')]);
  eq(await d.failure(),null);
  eq(d.suggestedFilename(),'data.bin');
  eq(page.url(),base+'/downloads');
});
t('a failed download is announced even before headers',async({page,base,eq})=>{
  await page.goto(base+'/');
  await page.setContent('<a download="file.txt" href="/drop">broken</a>');
  const [d]=await Promise.all([page.waitForEvent('download'),page.click('a')]);
  eq(await d.failure(),'canceled');
});
t('a transport rewrite does not replace the document address',async({page,base,eq})=>{
  await page.route('**/route-alias',r=>r.continue({url:base+'/second'}));
  await page.goto(base+'/route-alias');
  eq(await page.evaluate(()=>location.href),base+'/route-alias');
  eq(page.url(),base+'/route-alias');
});
t('a synthetic redirect has one chain and one terminal response',async({page,base,eq})=>{
  await page.route('**/fake-hop',r=>r.fulfill({status:302,headers:{location:base+'/second'}}));
  const result=await page.goto(base+'/fake-hop');
  eq(result.url(),base+'/second');
  eq(result.request().redirectedFrom().url(),base+'/fake-hop');
});
t('binary post data preserves bytes through the network inspector',async({page,context,base,eq})=>{
  await page.goto(base+'/');
  const wire=await context.newCDPSession(page);
  await wire.send('Network.enable');
  const req=new Promise(resolve=>wire.on('Network.requestWillBeSent',p=>{
    if(p.request.url.includes('?postbytes'))resolve(p.requestId);
  }));
  const bytes=[0,255,194,225,12,10,0];
  await page.evaluate(b=>fetch('/api/echo?postbytes',{method:'POST',body:new Uint8Array(b)}).then(r=>r.text()),bytes);
  const post=await wire.send('Network.getRequestPostData',{requestId:await req});
  eq(Array.from(Buffer.from(post.postData,post.base64Encoded?'base64':'utf8')),bytes);
});
t('an invalid request header leaves the pause usable for retry',async({page,context,base,ok})=>{
  await page.goto(base+'/');
  const wire=await context.newCDPSession(page);
  await wire.send('Fetch.enable',{patterns:[{urlPattern:'*/plain.txt*'}]});
  const pause=new Promise(r=>wire.once('Fetch.requestPaused',r));
  const result=page.evaluate(()=>fetch('/plain.txt?bad-header').then(r=>r.ok));
  const {requestId}=await pause;
  const bad=await wire.send('Fetch.continueRequest',{requestId,headers:[{name:'X-Field',value:'a\nb'}]}).then(()=>false,()=>true);
  await wire.send('Fetch.continueRequest',{requestId});
  ok(bad && await result);
});
t('blank form submission sends POST body to new page only',async({page,base,eq})=>{
  await page.goto(base+'/');
  const wrong=[];
  page.on('request',r=>{if(r.url().includes('/api/echo'))wrong.push(r.url())});
  await page.setContent('<form target="_blank" method="post" action="/api/echo"><input name="name" value="hello"><button>Submit</button></form>');
  const [popup]=await Promise.all([page.waitForEvent('popup'),page.click('button')]);
  await popup.waitForURL('**/api/echo');
  await popup.waitForLoadState();
  const response=JSON.parse(await popup.evaluate(()=>document.body.textContent));
  eq([response.method,response.body],['POST','name=hello']);
  eq(wrong,[]);
  eq(page.url(),base+'/');
});
t('a prefetch loads a body without executing it',async({page,base,eq,ok})=>{
  await page.goto(base+'/');
  const response=page.waitForResponse('**/prefetched.js?spec');
  await page.setContent('<link rel="prefetch" href="/prefetched.js?spec">');
  ok((await (await response).text()).includes('fromScript'));
  eq(await page.evaluate(()=>window.fromScript),undefined);
});
t('a non-durable resource is gone after document replacement',async({page,base,ok})=>{
  const response=await page.goto(base+'/');
  await page.goto(base+'/second');
  ok(await response.body().then(()=>false,()=>true));
});
t('an uncaught error at worker startup reaches the inspector',async({page,base,ok})=>{
  await page.goto(base+'/');
  const error=page.waitForEvent('pageerror');
  await page.evaluate(()=>{window.w=new Worker('data:text/javascript,throw new Error("worker-start")')});
  ok((await error).message.includes('worker-start'));
});
t('the worker close evaluation completes before its target is destroyed',async({page,base})=>{
  await page.goto(base+'/');
  const created=page.waitForEvent('worker');
  await page.evaluate(()=>{window.w=new Worker('data:text/javascript,self.onmessage=()=>{}')});
  const w=await created;
  await Promise.all([w.waitForEvent('close'),w.evaluate(()=>self.close())]);
});
t('a blob upload can be read on demand',async({page,context,base,eq,ok})=>{
  await page.goto(base+'/');
  const wire=await context.newCDPSession(page);
  await wire.send('Network.enable');
  const req=new Promise(resolve=>wire.on('Network.requestWillBeSent',p=>{
    if(p.request.url.includes('?blob-upload'))resolve(p);
  }));
  await page.evaluate(()=>fetch('/api/echo?blob-upload',{method:'POST',body:new Blob(['abc'])}).then(r=>r.text()));
  const p=await req;
  ok(p.request.hasPostData);
  eq(p.request.postData,undefined);
  const post=await wire.send('Network.getRequestPostData',{requestId:p.requestId});
  eq(post.base64Encoded?Buffer.from(post.postData,'base64').toString():post.postData,'abc');
});
t('history state set in beforeunload survives reload but not its JS realm',async({page,base,eq})=>{
  await page.goto(base+'/');
  await page.evaluate(()=>{
    window.before='old';
    addEventListener('beforeunload',()=>{
      const v={answer:42};
      v.self=v;
      history.replaceState(v,'');
    });
  });
  await page.reload();
  eq(await page.evaluate(()=>[typeof window.before,history.state?.answer,history.state?.self===history.state]),['undefined',42,true]);
});
t('an invalid fulfillment header leaves a request paused',async({page,context,base,ok})=>{
  await page.goto(base+'/');
  const wire=await context.newCDPSession(page);
  await wire.send('Fetch.enable',{patterns:[{urlPattern:'*/plain.txt*'}]});
  const pause=new Promise(r=>wire.once('Fetch.requestPaused',r));
  const result=page.evaluate(()=>fetch('/plain.txt?bad-response').then(r=>r.ok));
  const {requestId}=await pause;
  const bad=await wire.send('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[{name:'X-Field',value:'a\nb'}]}).then(()=>false,()=>true);
  await wire.send('Fetch.continueRequest',{requestId});
  ok(bad && await result);
});
