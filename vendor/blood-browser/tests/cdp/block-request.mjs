// node tests/cdp/block-request.mjs PATH_TO_BLOOD_BROWSER
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { WebSocketServer } from 'ws';

const seen = [];
async function listen() {
  const server = createServer((req, res) => {
    seen.push(`${req.method} ${req.url}`);
    if (req.url === '/redirect') res.writeHead(303, { location: '/after' });
    else res.writeHead(200, {
      'content-type': 'text/html',
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'PUT',
    });
    res.end('<p>ok</p>');
  });
  const sockets = new WebSocketServer({ server });
  sockets.on('connection', (socket, req) => seen.push('upgrade ' + req.url));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { server, url: `http://127.0.0.1:${server.address().port}` };
}

const site = await listen();
const peer = await listen();
async function exercise(args) {
  seen.length = 0;
  const browser = await chromium.launch({ executablePath: resolve(process.argv[2]), args });
  try {
    const page = await browser.newPage();
    await page.goto(site.url + '/');
    return await page.evaluate(async other => {
      const xhr = path => new Promise(resolve => {
        const req = new XMLHttpRequest();
        req.open('POST', path);
        req.onload = () => resolve(req.status);
        req.onerror = () => resolve('blocked');
        req.send();
      });
      const request = (url, method) => fetch(url, { method }).then(r => r.status, () => 'blocked');
      const socket = () => new Promise(resolve => {
        const ws = new WebSocket('ws://' + location.host + '/socket');
        ws.onopen = () => { ws.close(); resolve('opened'); };
        ws.onerror = () => resolve('blocked');
      });
      return [
        await request('/allowed', 'GET'),
        await request('/filtered', 'POST'),
        await xhr('/allowed'),
        await xhr('/redirect'),
        await request(other + '/preflight', 'PUT'),
        await socket(),
      ];
    }, peer.url);
  } finally {
    await browser.close();
  }
}

try {
  // Every request must reach the server without a filter.
  assert.deepEqual(await exercise([]), [200, 200, 200, 200, 200, 'opened']);
  assert.deepEqual(seen, [
    'GET /', 'GET /allowed', 'POST /filtered', 'POST /allowed', 'POST /redirect',
    'GET /after', 'OPTIONS /preflight', 'PUT /preflight', 'upgrade /socket',
  ]);
  const result = await exercise([
    '--block-request=127.0.0.1,POST,fetch',
    '--block-request=*,GET,xhr',
    '--block-request=*,OPTIONS,*',
    '--block-request=*,*,websocket',
  ]);
  assert.deepEqual(result, [200, 'blocked', 200, 'blocked', 'blocked', 'blocked']);
  assert.deepEqual(seen, ['GET /', 'GET /allowed', 'POST /allowed', 'POST /redirect']);
  console.log('request rules: fetch, XHR, 303 redirect, preflight and WebSocket passed');
} finally {
  for (const { server } of [site, peer]) { server.closeAllConnections(); server.close(); }
}
