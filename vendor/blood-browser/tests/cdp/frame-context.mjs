import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';

const browser = await chromium.launch({executablePath: process.argv[2]});
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(4500);
  await page.setContent('<iframe id=f srcdoc="<iframe></iframe>"></iframe>');
  const child = page.frames()[1], nested = page.frames()[2];
  const session = await page.context().newCDPSession(page);
  await session.send('Page.enable');
  await session.send('Runtime.enable');
  const current = async () => (await session.send('Page.getFrameTree')).frameTree.childFrames[0].frame;
  const before = await current();
  const world = () => session.send('Page.createIsolatedWorld', {frameId: before.id, worldName: 'probe'});
  const first = await world();
  await page.evaluate(() => document.getElementById('f').srcdoc = '<p>new document</p>');
  await page.waitForFunction(() => frames[0].document.body?.textContent === 'new document');
  const after = await current();
  assert.equal(after.id, before.id);
  assert.notEqual(after.loaderId, before.loaderId);
  assert.notEqual((await world()).executionContextId, first.executionContextId);
  assert.equal(child.isDetached(), false);
  assert.equal(nested.isDetached(), true);
  assert.equal(page.frames().length, 2);
  assert.equal(await child.evaluate(() => document.body.textContent), 'new document');
  console.log('srcdoc navigation preserved frame identity and replaced the loader, contexts and subtree');
} finally { await browser.close(); }
