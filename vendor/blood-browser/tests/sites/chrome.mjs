// The browser never has direct network access. Only the opt-in recorder supplies
// a network-backed lookup. Keep URLs, bytes, CSP, SRI and origins intact.
import fs from 'node:fs';
import { Browser, load, withTimeout } from '../lab/cdp.mjs';
import { at } from '../lab/util.mjs';

export const root = at('sites');
export const viewport = {width:1280, height:720};
export const init = fs.readFileSync(new URL('./init.js',import.meta.url), 'utf8');
export const launch = () => Browser.launch({args:[
  '--proxy-server=http://127.0.0.1:1','--proxy-bypass-list=<-loopback>',
  '--disable-quic','--force-webrtc-ip-handling-policy=disable_non_proxied_udp'
]});

export async function visit(browser, url, lookup, limit, capture) {
  const page = await browser.page(viewport);
  const scope = new AbortController();
  const start = performance.now();
  const intercept = {patterns:[{urlPattern:'http*://*'}]};
  const attach = {autoAttach:true,waitForDebuggerOnStart:true,flatten:true,
    filter:[{type:'iframe',exclude:false},{exclude:true}]};
  const fulfill = async (send,{requestId,request,resourceType})=>{
    try {
      if(request.method!=='GET') throw Error('method');
      const res = await lookup(request.url, resourceType, scope.signal);
      if(!res) throw Error('missing');
      await send('Fetch.fulfillRequest',{requestId,responseCode:res.status,
        responseHeaders:res.headers,body:res.data.toString('base64')});
    } catch {
      await send('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'}).catch(()=>{});
    }
  };

  // Cross-site iframe navigations can start in the parent session but
  // finish in the child. Keep the lab's open-request set across that swap.
  const children=new Set();
  const route=({sessionId,method,params})=>{
    if(sessionId!==page.session && !children.has(sessionId)) return;
    if(method==='Target.attachedToTarget') {
      const child=params.sessionId;
      children.add(child);
      const send=(m,p)=>browser.conn.send(m,p,child);
      Promise.all([send('Network.enable'),send('Runtime.enable'),send('Page.enable'),send('Fetch.enable',intercept),
        send('Page.addScriptToEvaluateOnNewDocument',{source:init}),send('Target.setAutoAttach',attach)])
        .finally(()=>send('Runtime.runIfWaitingForDebugger')).catch(()=>{});
    } else if(method==='Target.detachedFromTarget') children.delete(params.sessionId);
    else if(method==='Fetch.requestPaused') fulfill((m,p)=>browser.conn.send(m,p,sessionId),params);
    else if(sessionId!==page.session && (method.startsWith('Network.') || method==='Runtime.exceptionThrown')) {
      page.listener({sessionId:page.session,method,params});
    }
  };
  browser.conn.listeners.add(route);
  try {
    await page.send('Target.setAutoAttach',attach);
    await page.send('Fetch.enable',intercept);
    await page.send('Network.setBypassServiceWorker',{bypass:true});
    await page.send('Page.addScriptToEvaluateOnNewDocument',{source:init});
    const result = await withTimeout(load(page,url,{...viewport,limit,quiet:500}),limit+6000,'load');
    return await withTimeout(capture(page,result,start),6000,'capture');
  } finally {
    scope.abort();
    browser.conn.listeners.delete(route);
    await withTimeout(page.close(),3000,'close').catch(()=>{});
  }
}
