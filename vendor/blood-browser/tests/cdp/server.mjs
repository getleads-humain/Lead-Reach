// The site the DevTools scripts run against. Everything is local; nothing here depends on a browser.
import http from 'node:http';
import zlib from 'node:zlib';
import { WebSocketServer } from 'ws';

const page = (title, body, head = '') =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>${head}</head><body>${body}</body></html>`;

// A 2x2 PNG: red, green, blue, white.
export function png(w, h, rgba) {
  const crcTable = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = b => { let c = ~0; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]); const o = Buffer.alloc(8 + b.length); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc(b), 4 + b.length); return o; };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(rgba.slice(y * w * 4, (y + 1) * w * 4)).copy(raw, y * (w * 4 + 1) + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const IMAGE = png(2, 2, [255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255]);

const FORM = page('Form', `
<form id="form" action="/submit" method="get">
  <label for="name">Name</label> <input id="name" name="name">
  <label>Email <input id="email" name="email" type="email" placeholder="you@example.com"></label>
  <input id="agree" name="agree" type="checkbox"><label for="agree">I agree</label>
  <input type="radio" name="color" value="red" id="red"><label for="red">Red</label>
  <input type="radio" name="color" value="blue" id="blue"><label for="blue">Blue</label>
  <select id="size" name="size"><option value="s">Small</option><option value="m">Medium</option><option value="l">Large</option></select>
  <select id="many" name="many" multiple><option>one</option><option>two</option><option>three</option></select>
  <textarea id="notes" name="notes"></textarea>
  <input id="file" name="file" type="file">
  <button id="go" type="submit">Send</button>
</form>
<script>window.log=[];for(const t of ['input','change','keydown','keyup','click','focus','blur','submit'])document.addEventListener(t,e=>log.push(t+':'+(e.target.id||e.target.tagName||'doc')),true);</script>`);

const ROUTES = {
  '/': page('Home', '<h1 id="title">Hello</h1><p class="lead">First paragraph</p><p>Second paragraph</p><a id="next" href="/second">Second page</a><ul><li>a</li><li>b</li><li>c</li></ul>'),
  '/second': page('Second', '<h1>Second page</h1><a id="back" href="/">Home</a>'),
  '/form': FORM,
  '/button': page('Button', '<button id="b" onclick="window.clicks=(window.clicks||0)+1;this.textContent=\'clicked \'+clicks">Click me</button>'),
  '/frames': page('Frames', '<p>outer</p><iframe id="one" name="one" src="/frame-a"></iframe><iframe id="two" name="two" src="/frame-b"></iframe>'),
  '/frame-a': page('A', '<p id="p">inside a</p><button onclick="document.body.dataset.hit=1">hit</button><input id="i">'),
  '/frame-b': page('B', '<p id="p">inside b</p><iframe name="deep" src="/second"></iframe>'),
  '/late': page('Late', '<div id="out"></div><script>setTimeout(()=>{out.innerHTML="<b id=late>here</b>"},150)</script>'),
  '/fetcher': page('Fetcher', '<div id="out"></div><script>fetch("/api/data").then(r=>r.json()).then(d=>{out.textContent=d.items.join(",")},e=>{out.textContent="failed"})</script>'),
  '/assets': page('Assets', '<p id="p">styled</p><img id="img" src="/image.png" width="20" height="20"><script src="/script.js"></script>', '<link rel="stylesheet" href="/style.css">'),
  '/console': page('Console', '<script>console.log("hello",42,{a:1});console.warn("careful");console.error("bad")</script>'),
  '/throws': page('Throws', '<script>function boom(){throw new Error("page broke")}boom()</script>'),
  '/tall': page('Tall', '<div style="height:3000px;background:linear-gradient(red,blue)"></div><button id="low" onclick="this.dataset.hit=1">low</button>', '<style>body{margin:0}</style>'),
  '/boxes': page('Boxes', '<div id="box" style="position:absolute;left:30px;top:40px;width:100px;height:50px;background:rgb(0,128,0)"></div><div id="hidden" style="display:none">no</div>', '<style>body{margin:0;background:#fff}</style>'),
  '/popup': page('Popup', '<a id="blank" target="_blank" href="/second">open</a><button id="open" onclick="window.open(\'/second\')">window.open</button>'),
  '/roles': page('Roles', '<nav aria-label="Main"><a href="/">Home</a></nav><h1>Heading one</h1><h2>Heading two</h2><button>Save</button><button aria-label="Close dialog">x</button><button disabled>Off</button><input type="checkbox" id="c" checked><label for="c">Accept</label><input placeholder="Search here" title="find it"><img alt="A cat" src="/image.png"><ul><li>uno</li><li>dos</li></ul><p data-testid="note">Noted</p>'),
  '/history': page('History', '<button id="push" onclick="history.pushState({n:1},\'\',\'/pushed\')">push</button><a id="hash" href="#part">hash</a><p id="part">part</p>'),
  '/dialogs': page('Dialogs', '<button id="a" onclick="window.r=alert(\'hi\');window.done=1">a</button><button id="c" onclick="window.r=confirm(\'sure?\')">c</button><button id="p" onclick="window.r=prompt(\'name?\',\'anon\')">p</button>'),
  '/shadow': page('Shadow', '<div id="host"></div><script>host.attachShadow({mode:"open"}).innerHTML="<button id=in>inside</button><span>shadow text</span>"</script>'),
  '/mouse': page('Mouse', '<div id="pad" style="position:absolute;left:0;top:0;width:300px;height:200px;background:#eee"></div><script>window.log=[];for(const t of ["mousedown","mouseup","click","dblclick","contextmenu","mouseover","wheel"])pad.addEventListener(t,e=>log.push(`${t}@${e.clientX},${e.clientY}/${e.button??0}`))</script>', '<style>body{margin:0}</style>'),
  '/cover': page('Cover', '<div class="on">x</div>', '<style>.on{color:red}\n.off{color:blue}\n@media print{.on{color:black}}</style><script src="/cover.js"></script>'),
  '/post': page('Post', '<form method="post" action="/api/echo"><input id="f" name="field" value="a b&c"><textarea name="t">x</textarea><button id="go">go</button></form>'),
  '/edit': page('Edit', '<div id="e" contenteditable="true" style="width:300px;min-height:40px"></div><script>window.log=[];e.addEventListener("input",()=>log.push(e.textContent))</script>'),
  '/drag': page('Drag', '<div id="src" draggable="true" style="width:60px;height:60px;background:#acf">src</div><div id="dst" style="width:120px;height:120px;background:#eee">dst</div><script>src.addEventListener("dragstart",e=>e.dataTransfer.setData("text/plain","cargo"));dst.addEventListener("dragover",e=>e.preventDefault());dst.addEventListener("drop",e=>{e.preventDefault();dst.textContent=e.dataTransfer.getData("text/plain")})</script>'),
  '/downloads': page('Downloads', '<a id="att" href="/file.bin">attachment</a> <a id="attr" download="named.txt" href="/plain.txt">download attribute</a> <a id="blob">blob</a><script>blob.href=URL.createObjectURL(new Blob(["made here"]));blob.download="made.txt"</script>'),
  '/socket': page('Socket', '<div id="out"></div><script>const w=new WebSocket(location.origin.replace("http","ws")+"/ws");w.onopen=()=>w.send("ping");w.onmessage=e=>{out.textContent=e.data}</script>'),
  '/worker': page('Worker', '<div id="out"></div><script>const w=new Worker("/worker.js");w.onmessage=e=>{out.textContent=e.data};w.postMessage(20)</script>'),
  '/module': page('Module', '<div id="out"></div><script type="module">import {twice} from "/mod.js";document.getElementById("out").textContent=twice(21)</script>'),
  '/spa': page('Spa', '<nav><a href="/spa/a">A</a><a href="/spa/b">B</a></nav><main id="view">start</main><script>document.addEventListener("click",e=>{const a=e.target.closest("a");if(!a)return;e.preventDefault();history.pushState({},"",a.href);render()});addEventListener("popstate",render);function render(){view.textContent="at "+location.pathname}</script>'),
  '/table': page('Table', '<table><thead><tr><th>Name</th><th>Age</th></tr></thead><tbody>' + Array.from({ length: 50 }, (_, i) => `<tr><td>n${i}</td><td>${i}</td></tr>`).join('') + '</tbody></table>'),
  '/lazy': page('Lazy', '<div id="list"></div><script>let n=0;function more(){for(let i=0;i<20;i++){const d=document.createElement("p");d.style.height="50px";d.textContent="row "+n++;list.append(d)}}more();addEventListener("scroll",()=>{if(innerHeight+scrollY>=document.documentElement.scrollHeight-100&&n<100)more()})</script>'),
  '/keys': page('Keys', '<input id="k" autofocus><script>window.log=[];for(const t of ["keydown","keypress","keyup"])k.addEventListener(t,e=>log.push(`${t}:${e.key}:${e.code}:${e.shiftKey?"S":""}${e.ctrlKey?"C":""}${e.altKey?"A":""}`))</script>'),
};

const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', txt: 'text/plain' };

export async function serve() {
  const seen = [];
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks).toString();
    seen.push({ method: req.method, path: u.pathname, query: u.search, headers: req.headers, body });
    const send = (status, type, data, headers = {}) => { res.writeHead(status, { 'content-type': TYPES[type] ?? type, ...headers }); res.end(data); };
    if (ROUTES[u.pathname]) return send(200, 'html', ROUTES[u.pathname]);
    switch (u.pathname) {
      case '/style.css': return send(200, 'css', '#p{color:rgb(10,20,30);font-size:20px}');
      case '/prefetched.js': {
        const source = 'window.fromScript = 7;';
        return send(200, 'js', source, {'content-length':Buffer.byteLength(source)});
      }
      case '/csp': return send(200, 'html', page('Policy', '<script>window.a=1</script><script nonce=abc>window.b=1;try{eval("1")}catch(e){window.e=e.name}fetch("/api/data").then(()=>{window.f=1},()=>{window.f=0});try{new WebSocket(location.origin.replace("http","ws")+"/ws").onerror=()=>{window.w=1}}catch{}</script><p style="color:red">x</p>'), { 'content-security-policy': "script-src 'nonce-abc'; style-src 'none'; connect-src 'none'" });
      case '/sw-app/': return send(200, 'html', page('App', '<p>app</p>'));
      case '/sw-app/sw.js': return send(200, 'js', `self.oninstall=()=>self.skipWaiting();self.onactivate=e=>e.waitUntil(self.clients.claim());self.onfetch=e=>{const u=new URL(e.request.url);if(u.pathname.includes('/snap/')||u.hostname==='elsewhere.test')e.respondWith((async()=>{const c=e.clientId?await self.clients.get(e.clientId):null;return new Response(u.pathname.endsWith('.css')?'p{color:rgb(1,2,3)}':JSON.stringify({mode:e.request.mode,client:!!e.clientId,resulting:!!e.resultingClientId,found:c?new URL(c.url).pathname:null}),{headers:{'content-type':u.pathname.endsWith('.css')?'text/css':'text/html'}})})())}`);
      case '/worker-import.js': return send(200, 'js', 'self.fromImport = 7;');
      case '/script.js': return send(200, 'js', 'window.fromScript = 7;');
      case '/image.png': return send(200, 'png', IMAGE);
      case '/api/data': return send(200, 'json', JSON.stringify({ items: ['x', 'y', 'z'] }));
      case '/api/echo': return send(200, 'json', JSON.stringify({ method: req.method, headers: req.headers, body, query: u.search }), { 'x-custom': 'yes' });
      case '/headers': return send(200, 'html', page('Headers', `<pre id="h">${JSON.stringify(req.headers).replace(/</g, '&lt;')}</pre>`));
      case '/redirect': return send(302, 'txt', '', { location: '/second' });
      case '/redirect2': return send(301, 'txt', '', { location: '/redirect' });
      case '/set-cookie-redirect': return send(302, 'txt', '', { location: '/second', 'set-cookie': 'moved=1; Path=/' });
      case '/set-cookie': return send(200, 'html', page('Cookies', 'set'), { 'set-cookie': ['a=1; Path=/', 'secret=s; Path=/; HttpOnly'] });
      case '/missing': return send(404, 'html', page('Missing', '<h1>Not found</h1>'));
      case '/error': return send(500, 'html', page('Error', 'broken'));
      case '/validator': return req.headers['if-none-match'] === '"v1"' ? send(304,'html','') : send(200,'html',page('Validated','ok'), {etag:'"v1"','cache-control':'max-age=3600'});
      case '/cors-probe': return send(200, 'txt', 'cross', {
        'access-control-allow-origin':'*', 'access-control-allow-methods':'DELETE',
        'access-control-allow-headers':'x-probe', 'access-control-max-age':'0',
      });
      case '/cached': return send(200, 'txt', 'cached', { 'cache-control': 'max-age=3600' });
      case '/chunks': res.writeHead(200, { 'content-type': 'text/plain' }); res.write('abc'); setTimeout(() => res.end('def'), 180); return;
      case '/slow': await new Promise(r => setTimeout(r, Number(u.searchParams.get('ms') ?? 400))); return send(200, 'html', page('Slow', 'slow'));
      case '/timing-frame': return send(200, 'html', page('Timing frame', 'frame'));
      case '/timing-parent': return send(200, 'html', page('Timing parent', '<iframe id=child src="/timing-frame"></iframe>'));
      case '/download-name': return send(200, 'txt', 'name', { 'content-disposition': "attachment; filename=default.txt; filename*=UTF-8''h%C3%A9llo.txt" });
      case '/download-slow': res.writeHead(200, { 'content-disposition':'attachment; filename=big.txt', 'content-type':'text/plain', 'content-length':'6' }); res.write('abc'); setTimeout(() => res.end('def'), 1800); return;
      case '/file.bin': return send(200, 'application/octet-stream', Buffer.from([0, 1, 2, 250, 251]), { 'content-disposition': 'attachment; filename="data.bin"' });
      case '/plain.txt': return send(200, 'txt', 'plain body');
      case '/cover.js': return send(200, 'js', '/* é */ function ran(){return 1}\nfunction idle(){return 2}\nran();');
      case '/worker.js': return send(200, 'js', 'onmessage=e=>postMessage("worker says "+e.data*2)');
      case '/mod.js': return send(200, 'js', 'export const twice=x=>x*2');
      case '/cross': return send(200, 'html', page('Cross', `<p>outer</p><iframe id="far" src="http://localhost:${req.socket.localPort}/frame-a"></iframe>`));
      case '/hang': return;
      case '/drop': return void req.socket.destroy();
      case '/submit': return send(200, 'html', page('Submitted', `<pre id="q">${u.search.replace(/&/g, '&amp;')}</pre>`));
      case '/auth':
        if (req.headers.authorization !== 'Basic ' + Buffer.from('user:pass').toString('base64')) return send(401, 'html', page('Denied', 'denied'), { 'www-authenticate': 'Basic realm="lab"' });
        return send(200, 'html', page('Allowed', '<p id="ok">allowed</p>'));
    }
    send(404, 'txt', 'no such page');
  });
  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', w => w.on('message', m => w.send('echo ' + m)));
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  return { base: `http://127.0.0.1:${port}`, other: `http://localhost:${port}`, seen, close: () => { server.closeAllConnections(); server.close(); } };
}
