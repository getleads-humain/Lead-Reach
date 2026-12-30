// Device emulation overrides the display, not the size of the virtual desktop.
// Also check isolation by IDs, not the number of types Puppeteer discovers.
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {createInterface} from 'node:readline';
const require = createRequire(new URL('../cdp/package.json', import.meta.url));
const {default: api} = await import(require.resolve('puppeteer-core'));
const child = spawn(process.argv[2], ['serve', '--webdriver', '--cdp', '--port', '0'],
                    {stdio: ['ignore', 'ignore', 'pipe']});
try {
  let browserWSEndpoint;
  for await (const line of createInterface({input: child.stderr})) {
    browserWSEndpoint = line.match(/ws:\/\/\S+/)?.[0];
    if (browserWSEndpoint) break;
  }
  assert(browserWSEndpoint);
  const [a,b] = await Promise.all([0,1].map(() => api.connect({browserWSEndpoint})));
  try {
    const p = await a.newPage();
    await p.goto('data:text/html,<title>isolated</title>');
    assert.deepEqual((await b.pages()).map(p => p.url()), ['about:blank']);
    assert(!b.targets().some(t => t.url().includes('isolated')));
    const inventory = async client => {
      const session = await (await client.pages())[0].createCDPSession();
      try {
        const {targetInfos} = await session.send('Target.getTargets', {filter:[{}]});
        return targetInfos.filter(t => t.type === 'tab' || t.type === 'page').map(t => t.targetId);
      } finally { await session.detach(); }
    };
    const left = await inventory(a);
    const right = await inventory(b);
    assert(left.length >= 2 && right.length >= 2);
    assert(!left.some(id => right.includes(id)));
    const s = await p.createCDPSession();
    const screenSize = () => p.evaluate(() => [screen.width, screen.height]);
    await s.send('Emulation.clearDeviceMetricsOverride');
    const before = await screenSize();
    await s.send('Emulation.setDeviceMetricsOverride', {
      width: 601, height: 402, screenWidth: 1401, screenHeight: 902, deviceScaleFactor: 1, mobile: false,
    });
    assert.deepEqual(await screenSize(), [1401, 902]);
    assert.deepEqual(await p.evaluate(() => [innerWidth, innerHeight]), [601, 402]);
    await s.send('Emulation.clearDeviceMetricsOverride');
    assert.deepEqual(await screenSize(), before);
    console.log('Isolated tab/page IDs and independent screen emulation: passed');
  } finally { await a.disconnect(); await b.disconnect(); }
} finally { child.kill(); }
