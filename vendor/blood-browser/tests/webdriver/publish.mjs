// The cookie jar is in the front. WebDriver and CDP must not race the page
// flush after an evaluation. Exercise the exact client command ordering.
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
const require = createRequire(new URL('../cdp/package.json', import.meta.url));
const {default: puppeteer} = await import(require.resolve('puppeteer-core'));
const server = createServer((_, res) => res.end('<title>Shared state</title>'));
server.listen(0, '127.0.0.1');
await once(server, 'listening');
try {
  const browser = await puppeteer.launch({
    executablePath: resolve(process.argv[2]),
    args: ['--no-sandbox'], protocolTimeout: 5000,
  });
  try {
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.goto('http://127.0.0.1:' + server.address().port + '/');
    for (let i = 0; i < 100; ++i) {
      await page.evaluate(value => {
        document.cookie = 'revision=' + value;
        localStorage.setItem('revision', value);
      }, String(i));
      const cookies = await context.cookies();
      assert.equal(cookies.find(c => c.name === 'revision')?.value, String(i));
    }
    const reader = await context.newPage();
    await reader.goto(page.url());
    assert.equal(await reader.evaluate(() => localStorage.getItem('revision')), '99');
    await context.close();
    console.log('100 immediate cookie reads and cross-tab localStorage: passed');
  } finally { await browser.close(); }
} finally { server.close(); }
