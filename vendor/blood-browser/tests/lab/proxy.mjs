#!/usr/bin/env node
// Proxies for network tests: HTTP, HTTPS (TLS to the proxy itself) and SOCKS5, each open and with a password.
//
//   node tests/lab/proxy.mjs [--port 8390]     prints the addresses as JSON and logs each connection
//
// Names under .localhost resolve here, so `socks5h` and HTTP proxies can be told from local resolution
// by asking for `only-via-proxy.lab`, which no resolver knows and every proxy here sends to 127.0.0.1.
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { certs } from './certs.mjs';
import { args } from './util.mjs';

export const USER = 'lab', PASSWORD = 'p@ss:w/rd';
const local = (h) => /(^|\.)(localhost|lab)$/.test(h) ? '127.0.0.1' : h.replace(/^\[|\]$/g, '');

function httpProxy({ auth, tls, mode, log, name }) {
  const ok = (q) => !auth || q.headers['proxy-authorization'] === 'Basic ' + Buffer.from(`${USER}:${PASSWORD}`).toString('base64');
  const refuse = { 'proxy-authenticate': 'Basic realm="lab proxy"', 'content-type': 'text/plain' };
  const s = (tls ? https : http).createServer(tls || {}, (q, r) => {
    log.push({ proxy: name, kind: 'forward', target: q.url, authorized: ok(q) });
    if (!ok(q)) { r.writeHead(407, refuse); return r.end('proxy authentication required'); }
    if (mode === '502') { r.writeHead(502); return r.end('bad gateway'); }
    let u; try { u = new URL(q.url); } catch { r.writeHead(400); return r.end('this is a proxy'); }
    const h = { ...q.headers, via: '1.1 lab' }; delete h['proxy-authorization']; delete h['proxy-connection'];
    const up = http.request({ host: local(u.hostname), port: u.port || 80, path: u.pathname + u.search, method: q.method, headers: h }, (a) => { r.writeHead(a.statusCode, { ...a.headers, via: '1.1 lab' }); a.pipe(r); });
    up.on('error', () => { if (!r.headersSent) r.writeHead(502); r.end('cannot reach'); }); q.pipe(up);
  });
  s.on('connect', (q, k, head) => {
    k.on('error', () => {}); log.push({ proxy: name, kind: 'connect', target: q.url, authorized: ok(q) });
    if (!ok(q)) return k.end('HTTP/1.1 407 Proxy Authentication Required\r\nProxy-Authenticate: Basic realm="lab proxy"\r\nContent-Length: 0\r\n\r\n');
    if (mode === '502') return k.end('HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\n\r\n');
    if (mode === 'hang') return;
    const m = /^(.*):(\d+)$/.exec(q.url); if (!m) return k.end('HTTP/1.1 400 Bad Request\r\n\r\n');
    const up = net.connect(+m[2], local(m[1]), () => { k.write('HTTP/1.1 200 Connection established\r\n\r\n'); if (head.length) up.write(head); up.pipe(k); k.pipe(up); });
    up.on('error', () => k.end('HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\n\r\n')); k.on('close', () => up.destroy()); up.on('close', () => k.destroy());
  });
  return s;
}

function socksProxy({ auth, mode, log, name }) {
  return net.createServer((k) => {
    k.on('error', () => {}); let b = Buffer.alloc(0), st = 0;
    const fail = (c) => k.end(Buffer.from([5, c, 0, 1, 0, 0, 0, 0, 0, 0]));
    const step = (d) => {
      b = Buffer.concat([b, d]);
      if (st === 0) { if (b.length < 2 || b.length < 2 + b[1]) return; const ms = b.subarray(2, 2 + b[1]), want = auth ? 2 : 0; b = b.subarray(2 + ms.length); if (!ms.includes(want)) return k.end(Buffer.from([5, 0xff])); k.write(Buffer.from([5, want])); st = auth ? 1 : 2; }
      if (st === 1) { if (b.length < 2 || b.length < 3 + b[1] || b.length < 3 + b[1] + b[2 + b[1]]) return; const u = b.toString('utf8', 2, 2 + b[1]), pl = b[2 + b[1]], p = b.toString('utf8', 3 + b[1], 3 + b[1] + pl), good = u === USER && p === PASSWORD; b = b.subarray(3 + u.length + pl); k.write(Buffer.from([1, good ? 0 : 1])); if (!good) { log.push({ proxy: name, kind: 'socks5', authorized: false }); return k.end(); } st = 2; }
      if (st === 2) {
        if (b.length < 5) return; const t = b[3], n = t === 1 ? 4 : t === 4 ? 16 : t === 3 ? b[4] + 1 : -1; if (n < 0) return fail(8); if (b.length < 6 + n) return;
        const host = t === 1 ? b.subarray(4, 8).join('.') : t === 3 ? b.toString('latin1', 5, 4 + n) : Array.from({ length: 8 }, (_, i) => b.readUInt16BE(4 + i * 2).toString(16)).join(':'), port = b.readUInt16BE(4 + n), rest = b.subarray(6 + n);
        log.push({ proxy: name, kind: 'socks5', target: `${host}:${port}`, named: t === 3, authorized: true }); st = 3; k.off('data', step);
        if (b[1] !== 1) return fail(7); if (mode === 'refuse') return fail(5); if (mode === 'hang') return;
        const up = net.connect(port, local(host), () => { k.write(Buffer.from([5, 0, 0, 1, 127, 0, 0, 1, 0, 0])); if (rest.length) up.write(rest); up.pipe(k); k.pipe(up); });
        up.on('error', () => fail(5)); k.on('close', () => up.destroy()); up.on('close', () => k.destroy());
      }
    };
    k.on('data', step);
  });
}

/** Starts one proxy of each kind. `log` collects what each was asked to do. */
export async function proxies({ port = 0, log = [] } = {}) {
  const good = certs().server.good, out = {}, servers = [], cred = `${USER}:${encodeURIComponent(PASSWORD)}@`;
  const kinds = { http: [httpProxy, 'http', {}], httpAuth: [httpProxy, 'http', { auth: true }], https: [httpProxy, 'https', { tls: good }], httpsAuth: [httpProxy, 'https', { tls: good, auth: true }], socks5: [socksProxy, 'socks5', {}], socks5Auth: [socksProxy, 'socks5', { auth: true }], http502: [httpProxy, 'http', { mode: '502' }], httpHang: [httpProxy, 'http', { mode: 'hang' }], socks5Refuse: [socksProxy, 'socks5', { mode: 'refuse' }], socks5Hang: [socksProxy, 'socks5', { mode: 'hang' }] };
  let i = 0; const socks = new Set();
  const close = () => {
    for (const k of socks) k.destroy();
    return Promise.all(servers.map(s => new Promise(resolve => s.close(resolve))));
  };
  try {
    for (const [name, [f, scheme, o]] of Object.entries(kinds)) {
      const s = f({ ...o, log, name }); s.on('connection', (k) => { socks.add(k); k.on('close', () => socks.delete(k)); }); s.on('tlsClientError', () => {});
      s.listen(port ? port + i++ : 0, '127.0.0.1');
      await once(s, 'listening');
      servers.push(s);
      out[name] = `${scheme}://${o.auth ? cred : ''}127.0.0.1:${s.address().port}`;
    }
  } catch (error) {
    await close();
    throw error;
  }
  return { urls: out, log, close };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const log = []; log.push = (x) => { console.error(JSON.stringify(x)); return 0; };
  console.log(JSON.stringify((await proxies({ port: +(args().port || 8390), log })).urls, null, 1));
}
