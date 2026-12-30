import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { serve } from './server.mjs';

const server = await serve();
const browser = await chromium.launch({ executablePath: process.argv[2], args: ['--site-per-process'] });
try {
  const page = await browser.newPage();
  await page.goto(server.base + '/cross');
  const child = page.frames()[1];
  const session = await page.context().newCDPSession(child);
  await session.send('Debugger.enable');
  const scripts = [];
  session.on('Debugger.scriptParsed', event => scripts.push(event));
  await page.evaluate('//# sourceURL=parent-eval.js');
  const source = '//# sourceURL=child-eval.js';
  await child.evaluate(source);
  await session.send('Runtime.evaluate', { expression: '0' });
  assert.deepEqual(scripts.filter(e => e.url.endsWith('-eval.js')).map(e => e.url), ['child-eval.js']);
  const scriptId = scripts.find(e => e.url === 'child-eval.js').scriptId;
  assert.equal((await session.send('Debugger.getScriptSource', { scriptId })).scriptSource, source);
  const parent = await page.context().newCDPSession(page);
  const replay = [];
  parent.on('Debugger.scriptParsed', event => replay.push(event.url));
  await parent.send('Debugger.enable');
  assert.ok(!replay.includes('child-eval.js'));
  // Chrome can reuse a numeric script ID in a different renderer.
  const other = await parent.send('Debugger.getScriptSource', { scriptId }).catch(() => null);
  assert.notEqual(other?.scriptSource, source);
  await parent.send('Profiler.enable');
  await parent.send('Profiler.startPreciseCoverage', { detailed: true });
  await child.evaluate('1 + 1;\n//# sourceURL=child-work.js');
  await page.evaluate('2 + 2;\n//# sourceURL=parent-work.js');
  const { result } = await parent.send('Profiler.takePreciseCoverage');
  assert.ok(result.some(s => s.url === 'parent-work.js'));
  assert.ok(!result.some(s => s.url === 'child-work.js'));
  await parent.send('Profiler.stopPreciseCoverage');
  await parent.send('Page.enable');
  await parent.send('Page.addScriptToEvaluateOnNewDocument', {
    source: "eval('//# sourceURL=preload-eval.js')",
  });
  await page.goto(server.base + '/second');
  assert.ok(replay.includes('preload-eval.js'));
  console.log('Isolated frame debugger received its own named empty eval');
} finally {
  await browser.close();
  server.close();
}
