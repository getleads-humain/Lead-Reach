// A BiDi client adopts a frame which already committed through CDP.
// timeout 30 node tests/cdp/frame-adopt.mjs BIN
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { createInterface } from 'node:readline';
import { Cdp } from './cases-protocol.mjs';

const image = Promise.withResolvers();
const server = createServer((req, res) => {
  if (req.url === '/held') return image.resolve(res);
  res.setHeader('content-type', 'text/html');
  res.end(req.url === '/child' ? '<img src="/held">' : '<iframe src="/child"></iframe>');
}).listen(0, '127.0.0.1');
await once(server, 'listening');
const child = spawn(process.argv[2], ['--headless', '--remote-debugging-port=0', '--no-first-page']);
let cdp, bidi;
try {
  const lines = createInterface({ input: child.stderr });
  let ws, service;
  for await (const line of lines) {
    if (line.startsWith('DevTools listening on ')) ws = line.split(' ').at(-1);
    if (line.startsWith('WebDriver BiDi listening on ')) service = line.split(' ').at(-1);
    if (ws && service) break;
  }
  cdp = await Cdp.open(ws);
  const page = await cdp.page();
  await page.send('Page.navigate', { url: 'http://127.0.0.1:' + server.address().port + '/' });
  const held = await image.promise;
  const { frameTree } = await page.send('Page.getFrameTree');
  const frame = frameTree.childFrames[0].frame;
  assert.ok(frame.loaderId);
  bidi = await Cdp.open(service + '/session');
  await bidi.send('session.new', { capabilities: {} });
  await bidi.send('session.subscribe', { events: ['browsingContext.load'] });
  const loaded = bidi.wait('browsingContext.load');
  held.end();
  const { params } = await loaded;
  assert.equal(params.context, frame.id);
  assert.equal(params.navigation, frame.loaderId);
  console.log('Adopted frame kept its committed navigation through load');
} finally {
  cdp?.ws.terminate();
  bidi?.ws.terminate();
  child.kill();
  server.closeAllConnections();
  server.close();
}
