import test from 'node:test';
import assert from 'node:assert/strict';
import { Browser } from './cdp.mjs';
import { capture, fullCrop } from './chrome.mjs';
import { decode } from './png.mjs';

test('full capture preserves RTL layout at the origin and reaches below the viewport', { timeout: 30000 }, async t => {
  const b = await Browser.launch();
  t.after(() => b.close());
  const p = { width: 800, height: 600, shot: 'full', quiet: 0 };
  const doc = '<!doctype html><html dir=rtl><body style="margin:16px"><div style="width:420px;height:100px;background:red"></div>';
  for (const extra of [0, 800]) {
    const url = 'data:text/html,' + encodeURIComponent(doc + (extra ? '<div style="height:800px;background:blue"></div>' : ''));
    const { png, meta } = await capture(b, url, p);
    const { w, h, data } = decode(png);
    assert.deepEqual([w, h], [800, Math.max(600, 132 + extra)]);
    assert.deepEqual(meta.rects[1].slice(1), [364, 16, 420, 100]);
    const rgb = (x, y) => data.subarray((y*w + x)*4, (y*w + x)*4 + 3).toString('hex');
    assert.equal(rgb(363, 20), 'ffffff');
    assert.equal(rgb(364, 20), 'ff0000');
    assert.equal(rgb(783, 20), 'ff0000');
    assert.equal(rgb(784, 20), 'ffffff');
    if (extra) assert.equal(rgb(400, 900), '0000ff');
  }
});

test('full capture includes horizontal overflow without triggering a wider media query', { timeout: 30000 }, async t => {
  const b = await Browser.launch();
  t.after(() => b.close());
  const html = '<!doctype html><style>body{margin:0}div{width:480px;height:40px;background:blue}@media(min-width:450px){div{background:red}}</style><div></div>';
  for (const shot of ['full', 'viewport']) {
    const { png } = await capture(b, 'data:text/html,' + encodeURIComponent(html), {width:400,height:300,shot,quiet:0});
    const {w,h,data} = decode(png);
    assert.deepEqual([w,h], [shot === 'full' ? 480 : 400, 300]);
    assert.deepEqual([...data.subarray((w-1)*4,w*4)], [0,0,255,255]);
  }
});

test('full comparisons never trim sideways overflow just because it exceeds the viewport', () => {
  const full = {width:400,height:300,shot:'full'};
  assert.equal(fullCrop(full,[480,300]),null);
  assert.deepEqual(fullCrop(full,[480,5100]),[Infinity,5000]);
  assert.deepEqual(fullCrop(full,[5500,700]),[5000,Infinity]);
  assert.equal(fullCrop({...full,shot:'viewport'},[5500,5100]),null);
});
