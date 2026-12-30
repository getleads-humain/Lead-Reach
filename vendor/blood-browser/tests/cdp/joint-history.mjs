// A joint cursor over a top-level document and a child, through CDP and JS.
import assert from 'node:assert/strict';
import http from 'node:http';
import {chromium} from 'playwright-core';

const server = http.createServer((req, res) => {
  res.writeHead(200, {'content-type': 'text/html', 'cache-control': 'no-store'});
  res.end(req.url === '/child' ? '<!doctype html><p>child' : '<!doctype html><iframe src="/child"></iframe>');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const url = 'http://127.0.0.1:' + server.address().port + '/';
const browser = await chromium.launch({executablePath: process.argv[2]});
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(4000);
  const cdp = await page.context().newCDPSession(page);
  await page.goto(url);
  await cdp.send('Page.resetNavigationHistory');
  const get = () => cdp.send('Page.getNavigationHistory');
  await page.evaluate(() => {
    history.pushState({where: 'parent'}, '', '#parent');
    frames[0].history.pushState({where: 'child'}, '', '#child');
  });
  const result = await get();
  assert.equal(result.currentIndex, 2);
  assert.deepEqual(result.entries.map(e => e.url), [url, url + '#parent', url + '#parent']);
  await cdp.send('Page.navigateToHistoryEntry', {entryId: result.entries[1].id});
  await page.waitForFunction(() => !frames[0].location.hash);
  assert.deepEqual(await page.evaluate(() => [history.state.where, frames[0].history.state, history.length]),
    ['parent', null, 3]);
  await page.evaluate(() => frames[0].history.forward());
  await page.waitForFunction(() => frames[0].history.state?.where === 'child');
  assert.equal((await get()).currentIndex, 2);
  await page.evaluate(() => history.replaceState({answer: 42}, '', '/'));
  await page.reload();
  assert.equal(await page.evaluate(() => history.state.answer), 42);
  console.log('joint history: parent and child steps, traversal from either side, state on reload passed');
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
