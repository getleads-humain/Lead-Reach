#!/usr/bin/env node
// The lab's web server: the corpus, an API for the framework apps, recorded sites, and every way a
// server can misbehave. Listens on 127.0.0.1 and ::1.
//
//   node tests/lab/server.mjs [--port 8377] [--tls-port 8378]     then open /x/ for the failure modes
//
// Recorded sites answer on their own names under .localhost: http://en.wikipedia.org.localhost:PORT/...
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import http2 from 'node:http2';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { args, at, REPO, sleep } from './util.mjs';
import { certs } from './certs.mjs';
import { replay } from './replay.mjs';

const TYPES = { html: 'text/html; charset=utf-8', htm: 'text/html', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', map: 'application/json', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', avif: 'image/avif', gif: 'image/gif', svg: 'image/svg+xml', ico: 'image/x-icon', bmp: 'image/bmp', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf', txt: 'text/plain; charset=utf-8', xml: 'text/xml', xhtml: 'application/xhtml+xml', xht: 'application/xhtml+xml', wasm: 'application/wasm', webmanifest: 'application/manifest+json', md: 'text/markdown', pdf: 'application/pdf' };
export const typeOf = (f) => TYPES[path.extname(f).slice(1).toLowerCase()] || 'application/octet-stream';

const send = (res, status, body, headers = {}) => { res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', ...headers }); res.end(body); };
const json = (res, o, status = 200, headers = {}) => send(res, status, JSON.stringify(o), { 'content-type': 'application/json', ...headers });
const readBody = (req) => new Promise((ok) => { const b = []; req.on('data', (d) => b.push(d)); req.on('end', () => ok(Buffer.concat(b))); req.on('error', () => ok(Buffer.concat(b))); });

export function file(res, f, headers = {}, head = false) {
  let st; try { st = fs.statSync(f); if (st.isDirectory()) { f = path.join(f, 'index.html'); st = fs.statSync(f); } } catch { return false; }
  res.writeHead(200, { 'content-type': typeOf(f), 'content-length': st.size, 'cache-control': 'no-cache', ...headers });
  if (head) res.end(); else fs.createReadStream(f).on('error', () => res.destroy()).pipe(res);
  return true;
}
const inside = (root, p) => { let d; try { d = decodeURIComponent(p); } catch { return null; } const f = path.normalize(path.join(root, d)); return f === root || f.startsWith(root + path.sep) ? f : null; };

// ---- data for the apps: a pure function of the index
const pick = (a, i) => a[i % a.length], ADJ = ['Quiet', 'Copper', 'Bright', 'Narrow', 'Silver', 'Gentle', 'Early', 'Steady'], NOUN = ['Lantern', 'Compass', 'Kettle', 'Notebook', 'Lamp', 'Bridge', 'Chair', 'Radio', 'Clock'], WHO = ['Ada Moreau', 'Kofi Mensah', 'Lin Zhao', 'Priya Nair', 'Ingrid Solberg', 'Yusuf Demir', 'Mei Tanaka'];
const API = {
  products: (i) => ({ id: i + 1, name: `${pick(ADJ, i * 3)} ${pick(NOUN, i * 5 + 1)}`, price: ((i * 7919) % 20000 + 499) / 100, stock: (i * 31) % 40, rating: 1 + (i * 17) % 5, category: pick(['home', 'office', 'garden', 'travel'], i), image: `/gen/_assets/photo${i % 3 + 1}.jpg` }),
  users: (i) => ({ id: i + 1, name: pick(WHO, i), email: `${pick(WHO, i).split(' ')[0].toLowerCase()}${i}@example.org`, role: pick(['admin', 'editor', 'viewer'], i * 2), active: i % 3 !== 0 }),
  posts: (i) => ({ id: i + 1, title: `${pick(ADJ, i)} ${pick(NOUN, i * 2)} and the ${pick(NOUN, i * 7 + 3)}`, author: pick(WHO, i * 5), date: `2026-${String(i % 12 + 1).padStart(2, '0')}-${String(i * 5 % 28 + 1).padStart(2, '0')}`, body: `A note about the ${pick(NOUN, i * 2).toLowerCase()} on the shelf. `.repeat(2 + i % 4), tags: [pick(['news', 'howto', 'story'], i), pick(['short', 'long'], i)] }),
  stats: (i) => ({ day: i + 1, visits: 200 + (i * 7717) % 900, sales: 10 + (i * 271) % 90 }),
};
async function api(req, res, u) {
  const [, , kind, id] = u.pathname.split('/'), q = u.searchParams;
  if (q.get('delay')) await sleep(Math.min(10000, +q.get('delay')));
  if (q.get('fail')) return json(res, { error: 'asked to fail' }, +q.get('fail'));
  if (!API[kind]) return json(res, { error: 'not found' }, 404);
  if (req.method === 'POST') { let b = {}; try { b = JSON.parse(await readBody(req)); } catch {} return json(res, { id: 1001, ...b }, 201); }
  if (id) return json(res, API[kind](+id - 1));
  const limit = Math.min(1000, +(q.get('limit') || 20)), page = +(q.get('page') || 1), total = 200;
  let all = Array.from({ length: total }, (_, i) => API[kind](i));
  if (q.get('q')) all = all.filter((x) => JSON.stringify(x).toLowerCase().includes(q.get('q').toLowerCase()));
  return json(res, { items: all.slice((page - 1) * limit, page * limit), total: all.length, page });
}

// ---- failure and protocol modes. Each says what it does; GET /x/ lists them.
const flaky = new Map();
const X = {
  'delay/:ms': ['answers after ms', async (c, ms) => { await sleep(+ms); send(c.res, 200, `waited ${ms}`); }],
  'status/:n': ['answers with that status', (c, n) => { n = +n; if (n === 204 || n === 304) { c.res.writeHead(n); c.res.end(); } else send(c.res, n, `<title>${n}</title><h1>Status ${n}</h1>`, { 'content-type': 'text/html' }); }],
  'redirect/:n': ['n relative redirects, then /x/headers; ?code=307', (c, n) => { const code = +(c.u.searchParams.get('code') || 302), next = +n > 1 ? `/x/redirect/${n - 1}?code=${code}` : '/x/headers'; send(c.res, code, '', { location: next }); }],
  'redirect-to': ['?url= and ?code=', (c) => send(c.res, +(c.u.searchParams.get('code') || 302), '', { location: c.u.searchParams.get('url') || '/' })],
  'redirect-loop': ['never ends', (c) => send(c.res, 302, '', { location: `/x/redirect-loop?${(+c.u.search.slice(1) || 0) + 1}` })],
  'redirect-bad': ['a Location that is not a URL', (c) => send(c.res, 302, '', { location: 'http://[bad' })],
  'refresh': ['meta refresh to /x/headers', (c) => send(c.res, 200, '<meta http-equiv="refresh" content="0;url=/x/headers">wait', { 'content-type': 'text/html' })],
  'hang': ['accepts and never answers', () => {}],
  'hang-body': ['headers and half a body, then silence', (c) => { c.res.writeHead(200, { 'content-type': 'text/html', 'content-length': 1000 }); c.res.write('<title>Half</title><p>first half'); }],
  'drip': ['?bytes=20&ms=50 one byte at a time', async (c) => { const n = +(c.u.searchParams.get('bytes') || 20), ms = +(c.u.searchParams.get('ms') || 50); c.res.writeHead(200, { 'content-type': 'text/plain' }); for (let i = 0; i < n && !c.res.destroyed; i++) { c.res.write(String.fromCharCode(97 + i % 26)); await sleep(ms); } c.res.end(); }],
  'slow-html': ['a page whose pieces arrive 100 ms apart', async (c) => { c.res.writeHead(200, { 'content-type': 'text/html' }); for (const s of ['<!doctype html><title>Slow</title><style>p{color:gre', 'en}</style><p>one</p><scr', 'ipt>document.write("<p>two</p>")</script><p>th', 'ree</p>']) { c.res.write(s); await sleep(100); } c.res.end(); }],
  'reset': ['drops the connection before answering', (c) => c.req.socket.resetAndDestroy?.()],
  'reset-body': ['drops it in the middle of the body', async (c) => { c.res.writeHead(200, { 'content-type': 'text/html', 'content-length': 5000 }); c.res.write('<p>partial'); await sleep(50); c.req.socket.resetAndDestroy?.(); }],
  'close-body': ['closes cleanly with less than Content-Length', async (c) => { c.res.writeHead(200, { 'content-type': 'text/plain', 'content-length': 5000 }); c.res.write('short'); await sleep(50); c.req.socket.end(); }],
  'raw/:what': ['malformed answers: garbage, empty, no-headers, http09, bad-chunk, bad-length, two-lengths, huge-header, many-headers, lf-only, folded, status-only, continue', (c, w) => { const s = c.req.socket, R = { garbage: '\x00\xff\x13not http at all\r\n\r\n', empty: '', 'no-headers': 'HTTP/1.1 200 OK\r\n\r\nno headers', http09: '<h1>HTTP/0.9</h1>', 'bad-chunk': 'HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\nContent-Type: text/plain\r\n\r\nZZ\r\nhello\r\n0\r\n\r\n', 'bad-length': 'HTTP/1.1 200 OK\r\nContent-Length: banana\r\n\r\nhello', 'two-lengths': 'HTTP/1.1 200 OK\r\nContent-Length: 5\r\nContent-Length: 6\r\n\r\nhello!', 'huge-header': `HTTP/1.1 200 OK\r\nX-Big: ${'a'.repeat(1 << 20)}\r\nContent-Length: 2\r\n\r\nok`, 'many-headers': `HTTP/1.1 200 OK\r\n${'X-H: 1\r\n'.repeat(20000)}Content-Length: 2\r\n\r\nok`, 'lf-only': 'HTTP/1.1 200 OK\nContent-Type: text/plain\nContent-Length: 2\n\nok', folded: 'HTTP/1.1 200 OK\r\nX-Long: a\r\n  b\r\nContent-Length: 2\r\n\r\nok', 'status-only': 'HTTP/1.1 200\r\nContent-Length: 2\r\n\r\nok', continue: 'HTTP/1.1 100 Continue\r\n\r\nHTTP/1.1 103 Early Hints\r\nLink: </a.css>; rel=preload\r\n\r\nHTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok' }; if (R[w] === undefined) return send(c.res, 404, 'unknown'); s.end(Buffer.from(R[w], 'latin1')); }],
  'encoded/:e': ['gzip, deflate, raw-deflate, br, zstd, gzip-gzip, identity', (c, e) => { const b = Buffer.from('<title>Encoded</title><p>' + 'compressed text '.repeat(200)), f = { gzip: zlib.gzipSync, deflate: zlib.deflateSync, 'raw-deflate': zlib.deflateRawSync, br: zlib.brotliCompressSync, zstd: zlib.zstdCompressSync, 'gzip-gzip': (x) => zlib.gzipSync(zlib.gzipSync(x)), identity: (x) => x }[e]; if (!f) return send(c.res, 404, 'unknown'); send(c.res, 200, f(b), { 'content-type': 'text/html', 'content-encoding': e === 'raw-deflate' ? 'deflate' : e === 'gzip-gzip' ? 'gzip, gzip' : e }); }],
  'encoded-bad/:how': ['truncated, corrupt, mislabelled', (c, how) => { let b = zlib.gzipSync('<p>' + crypto.randomBytes(3000).toString('hex')); if (how === 'truncated') b = b.subarray(0, b.length >> 1); if (how === 'corrupt') { b = Buffer.from(b); b.fill(0x55, 200, 260); } if (how === 'mislabelled') b = Buffer.from('<p>plain text called gzip</p>'); send(c.res, 200, b, { 'content-type': 'text/html', 'content-encoding': 'gzip' }); }],
  'bomb/:mb': ['that many MB of zeros in a tiny gzip body; ?e=br', (c, mb) => { const br = c.u.searchParams.get('e') === 'br', z = br ? zlib.createBrotliCompress({ params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }) : zlib.createGzip(); c.res.writeHead(200, { 'content-type': 'text/html', 'content-encoding': br ? 'br' : 'gzip' }); z.pipe(c.res); const b = Buffer.alloc(1 << 20, 32); let i = 0; const go = () => { while (i++ < +mb) if (!z.write(b)) return z.once('drain', go); z.end(); }; go(); }],
  'big/:mb': ['that many MB of text', (c, mb) => { c.res.writeHead(200, { 'content-type': 'text/plain', 'content-length': +mb << 20 }); const b = Buffer.alloc(1 << 20, 'lorem ipsum '); let i = 0; const go = () => { while (i++ < +mb) if (!c.res.write(b)) return c.res.once('drain', go); c.res.end(); }; go(); }],
  'endless': ['a body with no end', (c) => { c.res.writeHead(200, { 'content-type': 'text/html' }); const b = Buffer.alloc(65536, '<p>more '); const go = () => { while (!c.res.destroyed) if (!c.res.write(b)) return c.res.once('drain', go); }; go(); }],
  'headers': ['the request as JSON', (c) => json(c.res, { method: c.req.method, url: c.req.url, httpVersion: c.req.httpVersion, headers: Object.fromEntries(Object.entries(c.req.headers).filter(([k]) => k[0] !== ':')), via: c.req.socket.remoteAddress })],
  'echo': ['the request with its body', async (c) => { const b = await readBody(c.req); let body = b.toString('utf8'); try { body = JSON.parse(body); } catch {} json(c.res, { method: c.req.method, headers: c.req.headers, length: b.length, body }); }],
  'cookies/set': ['?name=value sets each', (c) => json(c.res, { set: true }, 200, { 'set-cookie': [...c.u.searchParams].map(([k, v]) => `${k}=${v}; Path=/`) })],
  'cookies/kinds': ['one cookie of each kind', (c) => json(c.res, {}, 200, { 'set-cookie': ['plain=1', 'root=1; Path=/', 'http=1; HttpOnly; Path=/', 'secure=1; Secure; Path=/', 'gone=1; Max-Age=0; Path=/', 'old=1; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/', 'long=1; Max-Age=99999; Path=/', 'strict=1; SameSite=Strict; Path=/', 'other=1; Domain=example.org; Path=/', '__Host-x=1; Path=/', 'sub=1; Path=/x/cookies'] })],
  'cookies': ['the Cookie header', (c) => json(c.res, { cookie: c.req.headers.cookie || '' })],
  'auth/basic': ['user:pass', (c) => c.req.headers.authorization === 'Basic ' + btoa('user:pass') ? send(c.res, 200, 'welcome') : send(c.res, 401, 'no', { 'www-authenticate': 'Basic realm="lab"' })],
  'cache/:kind': ['etag, modified, max-age, no-store, vary, immutable; the body counts requests', (c, k) => { const n = (flaky.get(c.req.url) || 0) + 1; flaky.set(c.req.url, n); const h = { etag: { etag: '"v1"' }, modified: { 'last-modified': 'Thu, 01 Oct 2026 00:00:00 GMT' }, 'max-age': { 'cache-control': 'max-age=600' }, 'no-store': { 'cache-control': 'no-store' }, vary: { vary: 'accept-language', 'cache-control': 'max-age=600' }, immutable: { 'cache-control': 'max-age=600, immutable' } }[k]; if (!h) return send(c.res, 404, 'unknown'); if (c.req.headers['if-none-match'] === '"v1"' || (k === 'modified' && c.req.headers['if-modified-since'])) { c.res.writeHead(304, h); return c.res.end(); } send(c.res, 200, String(n), h); }],
  'flaky/:n': ['503 for the first n requests to this URL, then 200', (c, n) => { const k = (flaky.get(c.req.url) || 0) + 1; flaky.set(c.req.url, k); k <= +n ? send(c.res, 503, 'later', { 'retry-after': '1' }) : send(c.res, 200, `ok after ${k - 1}`); }],
  'type/:t': ['?body= served as that type, with - for /', (c, t) => send(c.res, 200, c.u.searchParams.get('body') || '<p>body</p>', { 'content-type': t.replace('-', '/') })],
  'no-type': ['HTML with no Content-Type', (c) => { c.res.writeHead(200); c.res.end('<!doctype html><title>Sniffed</title><p>sniff me'); }],
  'download': ['an attachment', (c) => send(c.res, 200, 'data', { 'content-disposition': 'attachment; filename="a.txt"' })],
  'cors/:how': ['ok, credentials, none, wrong, preflight', (c, how) => { const o = c.req.headers.origin || '*', h = { ok: { 'access-control-allow-origin': '*' }, credentials: { 'access-control-allow-origin': o, 'access-control-allow-credentials': 'true' }, none: {}, wrong: { 'access-control-allow-origin': 'http://elsewhere.example' }, preflight: { 'access-control-allow-origin': o, 'access-control-allow-methods': 'PUT, DELETE', 'access-control-allow-headers': 'x-lab, content-type', 'access-control-max-age': '60' } }[how]; if (!h) return send(c.res, 404, 'unknown'); if (c.req.method === 'OPTIONS') { c.res.writeHead(204, h); return c.res.end(); } json(c.res, { cors: how, method: c.req.method }, 200, h); }],
  'sse': ['?n= server-sent events', async (c) => { c.res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }); for (let i = 0; i < +(c.u.searchParams.get('n') || 5) && !c.res.destroyed; i++) { c.res.write(`id: ${i}\ndata: ${i}\n\n`); await sleep(20); } await sleep(300); c.res.end(); }],
  'script-loop': ['a page whose script never ends', (c) => send(c.res, 200, '<title>Loop</title><p>before</p><script>for(;;);</script><p>after', { 'content-type': 'text/html' })],
  'script-memory': ['a page that allocates forever', (c) => send(c.res, 200, '<title>Memory</title><p>before</p><script>const a=[];for(;;)a.push(new Array(1e5).fill(a.length))</script>', { 'content-type': 'text/html' })],
  'script-recursion': ['deep recursion, caught', (c) => send(c.res, 200, '<title>Deep</title><p id=p></p><script>let n=0;try{(function f(){n++;f()})()}catch(e){p.textContent=e.name+" "+(n>500)}</script>', { 'content-type': 'text/html' })],
  'script-timers': ['timers that never stop', (c) => send(c.res, 200, '<title>Timers</title><p id=p>0</p><script>setInterval(()=>p.textContent=+p.textContent+1,1)</script>', { 'content-type': 'text/html' })],
  'subresources': ['a page with a 404, a hanging, a slow and a reset resource', (c) => send(c.res, 200, '<!doctype html><title>Subresources</title><link rel=stylesheet href=/x/status/404><link rel=stylesheet href="/x/delay/300"><script src=/x/reset></script><img src=/x/reset-body><img src=/x/delay/200><p>content</p><script async src=/x/hang></script>', { 'content-type': 'text/html' })],
};
const xs = Object.entries(X).map(([k, [about, f]]) => ({ k, about, f, re: new RegExp('^/x/' + k.replace(/:\w+/g, '([^/]+)') + '/?$') }));

function wsAccept(req, socket) {
  const key = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${key}\r\n${req.headers['sec-websocket-protocol'] ? `Sec-WebSocket-Protocol: ${req.headers['sec-websocket-protocol'].split(',')[0].trim()}\r\n` : ''}\r\n`);
  let buf = Buffer.alloc(0); socket.on('error', () => {});
  const frame = (op, d) => { const h = d.length < 126 ? Buffer.from([0x80 | op, d.length]) : d.length < 65536 ? Buffer.from([0x80 | op, 126, d.length >> 8, d.length & 255]) : (() => { const b = Buffer.alloc(10); b[0] = 0x80 | op; b[1] = 127; b.writeBigUInt64BE(BigInt(d.length), 2); return b; })(); socket.write(Buffer.concat([h, d])); };
  if (req.url.startsWith('/ws/close')) { frame(8, Buffer.from([0x0f, 0xa1, ...Buffer.from('bye')])); return socket.end(); }
  if (req.url.startsWith('/ws/ping')) frame(9, Buffer.from('p'));
  const parts = [];
  socket.on('data', (d) => {
    buf = Buffer.concat([buf, d]);
    for (;;) {
      if (buf.length < 2) return; let len = buf[1] & 127, p = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); p = 4; } else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); p = 10; }
      const masked = buf[1] & 128; if (!masked) return socket.destroy(); // clients must mask
      if (buf.length < p + 4 + len) return;
      const m = buf.subarray(p, p + 4), body = Buffer.from(buf.subarray(p + 4, p + 4 + len)); for (let i = 0; i < len; i++) body[i] ^= m[i & 3];
      const fin = buf[0] & 128, op = buf[0] & 15; buf = buf.subarray(p + 4 + len);
      if (op === 8) { frame(8, body.subarray(0, 2)); return socket.end(); }
      if (op === 9) { frame(10, body); continue; } if (op === 10) { frame(1, Buffer.from('pong')); continue; }
      if (op) parts.length = 0; parts.push(body); if (op) parts.op = op; if (fin) frame(parts.op, Buffer.concat(parts));
    }
  });
}

/** Hosts under .localhost that get their own handler: recorded sites, and whatever a runner mounts. */
async function handle(req, res, o) {
  res.on('error', () => {}); req.on('error', () => {});
  const host = req.headers[':authority'] || req.headers.host || 'localhost', name = host.replace(/:\d+$/, '');
  let u; try { u = new URL(req.url, `http://${host}`); } catch { return send(res, 400, 'bad URL'); }
  if (o.onRequest) o.onRequest(req, u);
  for (const m of o.mounts || []) if (await m(req, res, u, name)) return;
  if (name.endsWith('.localhost') && name.includes('.', name.indexOf('.')) && await replay(req, res, u, name)) return;
  const p = u.pathname;
  if (p.startsWith('/api/')) return api(req, res, u);
  if (p === '/x/' || p === '/x') return send(res, 200, `<title>Failure modes</title><ul>${xs.map((x) => `<li><code>/x/${x.k}</code> ${x.about}`).join('')}<li><code>/ws/echo</code>, <code>/ws/close</code>, <code>/ws/ping</code> WebSockets</ul>`, { 'content-type': 'text/html' });
  if (p.startsWith('/x/')) { for (const x of xs) { const m = x.re.exec(p); if (m) return x.f({ req, res, u }, ...m.slice(1)); } return send(res, 404, 'unknown mode'); }
  const get = (root, sub) => { const f = inside(root, sub); return f && file(res, f, p.startsWith('/gen/encoding/') ? { 'content-type': 'text/html' } : {}, req.method === 'HEAD'); };
  if (p.startsWith('/gen/_assets/')) { if (get(path.join(REPO, 'tests/corpus/assets'), p.slice(13))) return; }
  else if (p.startsWith('/gen/')) { if (get(at('corpus/gen'), p.slice(5))) return; }
  else if (p.startsWith('/apps/')) {
    if (get(at('corpus/apps'), p.slice(6))) return;
    // Client-side routes: the app's own index answers.
    const m = /^\/apps\/([^/]+)\//.exec(p); if (m && !path.extname(p) && get(at('corpus/apps', m[1]), 'index.html')) return;
  } else if (p.startsWith('/tmp/') && o.tmp) { if (get(o.tmp, p.slice(5))) return; }
  if (p === '/favicon.ico') { res.writeHead(204); return res.end(); }
  if (p === '/') return send(res, 200, '<title>Lab</title><a href="/x/">failure modes</a>', { 'content-type': 'text/html' });
  send(res, 404, '<!doctype html><title>Not found</title><h1>404</h1>', { 'content-type': 'text/html' });
}

const listen = (s, port, host) => new Promise((ok, no) => { s.once('error', no); s.listen(port, host, () => ok(s.address().port)); });

/**
 * Starts the server on a free port, or on `port`. `mounts` are handlers tried first and `tmp` is a
 * directory served at /tmp/. With `tls`, HTTPS servers for good and bad certificates start too.
 */
export async function serve(o = {}) {
  const socks = new Set(), run = (req, res) => handle(req, res, o).catch((e) => { console.error('lab request failed:', e); try { send(res, 500, 'internal server error'); } catch { res.destroy(); } });
  const make = () => { const s = http.createServer({ keepAliveTimeout: 20000, requestTimeout: 0 }, run); s.on('upgrade', (q, k) => q.url.startsWith('/ws/') ? wsAccept(q, k) : k.destroy()); s.on('connection', (k) => { socks.add(k); k.on('close', () => socks.delete(k)); }); return s; };
  const a = make(), b = make(); let port;
  for (let i = 0; ; i++) { port = await listen(a, o.port || 0, '127.0.0.1'); try { await listen(b, port, '::1'); break; } catch (e) { if (e.code !== 'EADDRINUSE' || o.port || i > 20) break; await new Promise((r) => a.close(r)); } }
  const servers = [a, b], tls = {};
  if (o.tls) {
    const cs = certs(); let k = 0;
    for (const [name, c] of Object.entries(cs.server)) {
      const s = http2.createSecureServer({ allowHTTP1: name !== 'h2only', ...c }, run); s.on('sessionError', () => {}); s.on('tlsClientError', () => {});
      s.on('connection', (q) => { socks.add(q); q.on('close', () => socks.delete(q)); });
      tls[name] = await listen(s, o.tlsPort ? o.tlsPort + k++ : 0, '127.0.0.1'); servers.push(s);
    }
    tls.ca = cs.caFile;
  }
  return { port, tls, origin: `http://127.0.0.1:${port}`, url: (p) => p.host ? `http://${p.host}.localhost:${port}${p.path}` : `http://127.0.0.1:${port}${p.path}`,
    close: () => { for (const k of socks) k.destroy(); return Promise.all(servers.map((s) => new Promise((r) => s.listening ? s.close(r) : r()))); } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const a = args(); const s = await serve({ port: +(a.port || 8377), tls: !!a['tls-port'], tlsPort: +(a['tls-port'] || 0) });
  console.log(JSON.stringify({ origin: s.origin, tls: s.tls }));
}
