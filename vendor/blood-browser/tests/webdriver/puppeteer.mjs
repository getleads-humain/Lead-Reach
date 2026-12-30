// npm ci in tests/cdp first. Connect directly to BiDi; do not use the CDP mapper.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const require = createRequire(new URL('../cdp/package.json', import.meta.url));
const {default: puppeteer} = await import(require.resolve('puppeteer-core'));
const child = spawn(process.argv[2], ['serve', '--webdriver', '--port', '0'], {stdio:['ignore','ignore','pipe']});
try {
  const port = await new Promise((resolve, reject) => {
    child.once('exit', code => reject(new Error('browser exited ' + code)));
    child.stderr.on('data', data => {
      process.stderr.write(data);
      const m = /WebDriver listening on .*:(\d+)/.exec(data);
      if (m) resolve(m[1]);
    });
  });
  const b = await puppeteer.connect({browserWSEndpoint: 'ws://127.0.0.1:' + port + '/session',
    logger: process.env.TRACE ? tag => (...args) => console.error(tag, String(args).slice(0, 320)) : undefined,
    protocol: 'webDriverBiDi', protocolTimeout: 5000});
  try {
    const page = await b.newPage();
    page.setDefaultTimeout(5000);
    const html = `<!doctype html><title>Hello</title><input id="query"><button onclick="setTimeout(() => {
        document.querySelector('p').textContent = document.querySelector('input').value
    }, 75)">Search</button><p></p>`;
    await page.goto('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    assert.equal(await page.title(), 'Hello');
    await page.type('#query', 'hello');
    await page.click('button');
    await page.waitForFunction(() => document.querySelector('p').textContent !== '');
    assert.equal(await page.$eval('p', e => e.textContent), 'hello');
    assert.equal(Buffer.from(await page.screenshot()).toString('hex', 0, 4), '89504e47');
    const [chooser] = await Promise.all([
      page.waitForFileChooser(),
      page.evaluate(() => {
        const input = document.createElement('input');
        input.type = 'file';
        document.body.append(input);
        input.click();
      }),
    ]);
    assert.equal(chooser.isMultiple(), false);
    await chooser.accept([fileURLToPath(import.meta.url)]);
    assert.equal(await page.$eval('input[type=file]', input => input.files[0].name), 'puppeteer.mjs');
    await page.setViewport({width:540,height:830,deviceScaleFactor:1});
    assert.equal(await page.evaluate(() => screen.orientation.type), 'portrait-primary');
    const logged = new Promise(resolve => page.once('console', resolve));
    await page.evaluate(() => console.warn('argument', null, {n: 42}));
    const msg = await logged;
    assert.equal(msg.type(), 'warn');
    assert.equal(msg.args()[1].toString(), 'JSHandle:null');
    assert.equal(await msg.args()[2].evaluate(v => v.n), 42);
    await msg.args()[2].dispose();
    await page.evaluate(() => {
      window.seen = [];
      window.addEventListener('keydown', e => window.seen.push([e.code, e.repeat]));
    });
    await page.keyboard.down('!');
    await page.keyboard.down('!');
    await page.keyboard.up('!');
    assert.deepEqual(await page.evaluate(() => window.seen), [['Digit1', false], ['Digit1', true]]);
    console.log('Puppeteer BiDi: passed');
  } finally { await b.close(); }
} finally { child.kill(); }
