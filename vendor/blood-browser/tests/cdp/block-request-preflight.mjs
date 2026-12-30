// timeout 60 node tests/cdp/block-request-preflight.mjs PATH_TO_BLOOD_BROWSER
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { isDeepStrictEqual } from 'node:util';
import { Cdp } from './cases-protocol.mjs';

const seen = [];
const site = createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end('<p>ready</p>');
});
const peer = createServer((req, res) => {
  seen.push(req.method);
  res.writeHead(200, {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'PUT',
    'access-control-max-age': '0',
  });
  res.end();
});

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return 'http://127.0.0.1:' + server.address().port;
}

function put(api, url) {
  if (api === 'fetch') return fetch(url, { method: 'PUT' }).then(r => r.status, () => 'blocked');
  return new Promise(resolve => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.onload = () => resolve(xhr.status);
    xhr.onerror = () => resolve('blocked');
    xhr.send();
  });
}

const failures = [];
async function exercise(rule, origin, remote) {
  // Use raw CDP so no client library enables Network implicitly.
  const args = ['--remote-debugging-port=0'];
  if (rule !== 'none') args.push('--block-request=*,OPTIONS,' + rule);
  const browser = spawn(resolve(process.argv[2]), args);
  let cdp;
  try {
    for await (const line of createInterface({ input: browser.stderr })) {
      const match = /DevTools listening on (ws:\S+)/.exec(line);
      if (match) { cdp = await Cdp.open(match[1]); break; }
    }
    assert.ok(cdp, 'browser exited before CDP was ready');
    for (const observe of [false, true]) {
      const page = await cdp.page();
      await page.send('Page.enable');
      if (observe) await page.send('Network.enable');
      await page.send('Page.navigate', { url: origin + '/' });
      await page.wait('Page.loadEventFired');
      for (const api of ['fetch', 'xhr']) {
        const url = remote + '/' + api + '/' + observe;
        seen.length = 0;
        const { result, exceptionDetails } = await page.send('Runtime.evaluate', {
          expression: '(' + put + ')("' + api + '", "' + url + '")',
          awaitPromise: true, returnByValue: true,
        });
        assert.equal(exceptionDetails, undefined, JSON.stringify(exceptionDetails));
        const blocked = rule === '*' || rule === api;
        const label = `rule=${rule} Network=${observe ? 'on' : 'off'} api=${api}`;
        console.log(label, result.value, seen);
        if (result.value !== (blocked ? 'blocked' : 200) ||
            !isDeepStrictEqual(seen, blocked ? [] : ['OPTIONS', 'PUT'])) failures.push(label);
      }
    }
  } finally {
    cdp?.ws.terminate();
    if (browser.exitCode === null && !browser.signalCode) {
      const done = once(browser, 'exit');
      browser.kill();
      await done;
    }
  }
}

try {
  const origin = await listen(site);
  const remote = await listen(peer);
  for (const rule of ['none', 'other', 'fetch', 'xhr', '*']) await exercise(rule, origin, remote);
  assert.deepEqual(failures, []);
} finally {
  for (const server of [site, peer]) { server.closeAllConnections(); server.close(); }
}
