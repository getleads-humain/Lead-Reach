// Public native BiDi client, with interception enabled for both local
// responses and HTTP. Never route through the CDP mapper.
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {createInterface} from 'node:readline';
const require = createRequire(new URL('../cdp/package.json', import.meta.url));
const {default: puppeteer} = await import(require.resolve('puppeteer-core'));
const server = createServer((req,res) => {
  res.setHeader('content-type','text/html');
  res.end('<title>' + (req.url === '/modified' ? 'Modified' : 'Original') + '</title>');
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const root = 'http://127.0.0.1:' + server.address().port;
const child = spawn(process.argv[2],['serve','--webdriver','--port','0'],{stdio:['ignore','ignore','pipe']});
try {
  let port;
  for await (const line of createInterface({input:child.stderr})) {
    const match = /WebDriver listening on .*:(\d+)/.exec(line);
    if (match) { port = match[1]; break; }
  }
  assert.ok(port);
  const browser = await puppeteer.connect({protocol:'webDriverBiDi', protocolTimeout:6000,
    browserWSEndpoint:'ws://127.0.0.1:' + port + '/session'});
  try {
    const page = await browser.newPage();
    await page.setRequestInterception(true);
    const requests = [];
    page.on('request', request => {
      requests.push(request.url());
      void request.continue(request.url() === root + '/original' ? {url:root + '/modified'} : {});
    });
    const data = 'data:text/html,<title>local</title>';
    const local = await page.goto(data);
    assert.equal(local.status(),200);
    assert.ok(requests.includes(data));
    const hash = root + '/empty#section';
    const response = await page.goto(hash);
    assert.equal(response.url(),hash);
    assert.ok(requests.includes(hash));
    await page.goto(root + '/original');
    assert.equal(await page.title(),'Modified');
    assert.equal(page.url(),root + '/original');
    assert.equal(await page.evaluate(() => location.href),root + '/original');
    console.log('Native BiDi inline response, fragment and same-origin rewrite: passed');
  } finally { await browser.close(); }
} finally {
  child.kill();
  server.close();
}
