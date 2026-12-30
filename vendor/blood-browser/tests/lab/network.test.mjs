import test from 'node:test';
import { Server } from 'node:net';
import assert from 'node:assert/strict';
import { proxies } from './proxy.mjs';
import { localize } from './replay.mjs';
import { serve } from './server.mjs';
import { run } from './util.mjs';
import { corpus } from '../corpus/corpus.mjs';

test('a proxy bind failure releases earlier listeners', async t => {
  const listen = Server.prototype.listen;
  const servers = [];
  t.after(() => { for (const s of servers) if (s.listening) s.close(); });
  t.mock.method(Server.prototype, 'listen', function (port, ...args) {
    // Force the second proxy onto the first one's ephemeral port.
    if (servers.length === 1) port = servers[0].address().port;
    servers.push(this);
    return listen.call(this, port, ...args);
  });
  await assert.rejects(proxies(), { code: 'EADDRINUSE' });
  assert.equal(servers.length, 2);
  assert.equal(servers[0].listening, false);
});

test('corpus, failure modes, direct TLS and authenticated transports', async t => {
  const pages = corpus({category:'gen'});
  assert.ok(pages.length >= 1500);
  assert.equal(new Set(pages.map(p => p.id)).size, pages.length);
  const s = await serve({tls:true});
  t.after(() => s.close());
  const px = await proxies();
  t.after(() => px.close());
  assert.equal((await fetch(s.url(pages[0]))).status, 200);
  assert.equal((await fetch(s.origin+'/x/status/503')).status, 503);
  assert.match(await (await fetch(s.origin+'/x/delay/15')).text(), /waited 15/);
  const curl = (...argv) => run('curl', ['-fsS','--max-time','3','--noproxy','','--cacert',s.tls.ca,'--proxy-cacert',s.tls.ca,...argv]);
  const tls = 'https://127.0.0.1:';
  for (const [name, url] of Object.entries(px.urls).slice(0,6)) {
    const proxy = url.replace('socks5:', 'socks5h:');
    for (const dest of ['http://only-via-proxy.lab:'+s.port, tls+s.tls.good]) {
      const r = await curl('-x', proxy, dest+'/api/products/1');
      assert.equal(r.code,0,name+': '+r.stderr);
      assert.equal(JSON.parse(r.stdout).id,1);
    }
    if (name.endsWith('Auth')) {
      assert.notEqual((await curl('-x',proxy.replace(/\/\/.*@/,'//'),s.origin)).code,0);
    }
  }
  assert.notEqual((await curl('-x','',tls+s.tls.expired)).code,0);
});

test('Chrome captures the requested CSS viewport and rejects missing documents', {timeout:30000}, async t=>{
  const {Browser}=await import('./cdp.mjs');
  const {capture}=await import('./chrome.mjs');
  const {decode}=await import('./png.mjs');
  const server=await serve();
  t.after(()=>server.close());
  const browser=await Browser.launch();
  t.after(()=>browser.close());
  const p={width:400,height:300};
  const page=await capture(browser,server.origin+'/',p);
  const image=decode(page.png);
  assert.deepEqual([image.w,image.h],[400,300]);
  assert.match(page.html,/<title>Lab<\/title>/);
  assert.equal(page.meta.title,'Lab');
  assert.equal(page.text,'failure modes');
  assert.equal(page.meta.rects[0][0],'body');
  await assert.rejects(capture(browser,server.origin+'/missing',p),/HTTP 404/);
});

test('replay replaces explicit ports on protocol-relative resources', () => {
  const markup = '<img src="//cdn.example.org:8443/a?q=1" srcset="//a.example.org/a 1x, //b.example.org:443/b 2x">';
  assert.equal(localize(markup, 8123),
    '<img src="http://cdn.example.org.localhost:8123/a?q=1" srcset="http://a.example.org.localhost:8123/a 1x, http://b.example.org.localhost:8123/b 2x">');
  assert.equal(localize('url(//cdn.example.org:8080)', 8123), 'url(http://cdn.example.org.localhost:8123)');
  assert.equal(localize('url(//a.example.org.localhost:8123/x)', 8123), 'url(//a.example.org.localhost:8123/x)');
});
