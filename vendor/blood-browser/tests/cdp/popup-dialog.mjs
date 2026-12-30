// The opener is still on the JS stack when the new target first talks to us.
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';

const browser = await chromium.launch({executablePath: process.argv[2]});
try {
  const page = await browser.newPage({locale: 'en-US', userAgent: 'popup-probe'});
  page.context().setDefaultTimeout(5000);
  const popup = page.waitForEvent('popup');
  const dialog = page.context().waitForEvent('dialog');
  const reply = page.evaluate(() => open('').prompt('New window', 'default'));
  const [child, question] = await Promise.all([popup, dialog]);
  assert.equal(question.page(), child);
  assert.equal(question.defaultValue(), 'default');
  assert.equal(question.message(), 'New window');
  await question.accept('answer');
  assert.equal(await reply, 'answer');
  assert.equal(await child.evaluate(() => opener !== null), true);
  assert.equal(await child.evaluate(() => navigator.userAgent), 'popup-probe');
  console.log('early popup prompt: owner, synchronous return value and subsequent evaluation passed');
} finally {
  await browser.close();
}
