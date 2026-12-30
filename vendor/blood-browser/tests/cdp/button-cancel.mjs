// Blood's recovery for malformed releases and overlapping input sources.
// node tests/cdp/button-cancel.mjs BIN
import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({ executablePath: path.resolve(process.argv[2]) });
try {
  const page = await browser.newPage();
  const client = await page.createCDPSession();
  const send = (method, params) => client.send(method, params);
  const mouse = params => send('Input.dispatchMouseEvent', { x: 25, y: 25, ...params });
  const press = () => mouse({ type: 'mousePressed', button: 'left', buttons: 1, clickCount: 1 });
  const release = () => mouse({ type: 'mouseReleased', buttons: 0 });
  await page.setContent('<button style="width:100px;height:60px">Go</button>');
  await page.evaluate(() => {
    window.log = [];
    for (const name of ['pointerdown', 'pointercancel', 'pointerup', 'mouseup', 'click'])
      document.addEventListener(name, e => log.push([name, e.pointerId, e.buttons]));
  });
  await press();
  await release();
  assert.deepEqual(await page.evaluate(() => log), [['pointerdown', 1, 1], ['pointercancel', 1, 0]]);

  await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await send('Emulation.setEmitTouchEventsForMouse', { enabled: true });
  await page.evaluate(() => {
    window.samples = [];
    for (const name of ['touchstart', 'touchend', 'touchcancel'])
      document.addEventListener(name, e => samples.push([name, ...Array.from(e.touches, t => t.identifier)]));
  });
  await press();
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 40, y: 25, id: 2 }] });
  await release();
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const samples = await page.evaluate(() => window.samples);
  const emulated = samples[0][1];
  assert.notEqual(emulated, 2);
  assert.deepEqual(samples, [
    ['touchstart', emulated], ['touchstart', emulated, 2], ['touchcancel', 2], ['touchend'],
  ]);
} finally {
  await browser.close();
}
