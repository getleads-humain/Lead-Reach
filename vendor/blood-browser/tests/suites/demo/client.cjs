const assert = require('node:assert/strict');
const path = require('node:path');
const {BINARY, DRIVER, FLOW, SITE, FILE, CLIENT} = process.env;

async function drive({fill, click, wait, text, evaluate, back, files, frame, popup}) {
  switch (FLOW) {
    case 'checkout':
      await fill('#name', 'ada'); await fill('#pin', '123'); await click('#login');
      await wait('#q'); await fill('#q', 'tea'); await click('#find');
      await wait('#add'); await click('#add'); await click('#pay');
      await wait('#paid'); assert.equal(await text('#paid'), 'Paid $4');
      break;
    case 'scroll':
      for (const id of ['#batch1', '#batch2']) {
        await evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await wait(id);
      }
      break;
    case 'history':
      await click('#next');
      assert.equal(await evaluate(() => location.pathname), '/offers');
      await back();
      assert.equal(await evaluate(() => document.title), 'Store');
      break;
    case 'files': return files();
    case 'frame': return frame();
    case 'popup': return popup();
    default: throw Error(FLOW);
  }
}

async function devtools() {
  const pw = CLIENT === 'playwright';
  const browser = pw ? await require('playwright').chromium.launch({executablePath: BINARY})
    : await require('puppeteer').default.launch({executablePath: BINARY,
      protocol: CLIENT !== 'puppeteer' ? 'webDriverBiDi' : 'cdp',
      downloadBehavior: FLOW === 'files' ? {policy: 'allow', downloadPath: path.dirname(FILE)} : undefined});
  try {
    const page = await browser.newPage();
    await page.goto(SITE);
    await drive({
      fill: (s, v) => page.locator(s).fill(v),
      click: s => page.click(s),
      wait: s => page.waitForSelector(s),
      text: s => page.$eval(s, e => e.textContent),
      evaluate: fn => page.evaluate(fn),
      back: () => page.goBack(),
      async files() {
        if (pw) {
          await page.setInputFiles('#file', FILE);
          await page.click('#send');
          const got = page.waitForEvent('download');
          await page.click('#download');
          await (await got).saveAs(path.join(path.dirname(FILE), 'receipt.txt'));
        } else {
          await (await page.$('#file')).uploadFile(FILE);
          await page.click('#send'); await page.waitForSelector('#download');
          await page.click('#download');
        }
      },
      async frame() {
        const f = (await (await page.$('#frame')).contentFrame());
        await f.click('#claim');
        assert.equal(await f.$eval('#claim', e => e.textContent), 'Claimed');
      },
      async popup() {
        const popup = pw ? page.waitForEvent('popup') : new Promise(resolve => page.once('popup', resolve));
        await page.click('#help');
        const tab = await popup;
        await tab.waitForSelector('#support'); assert.equal(await tab.title(), 'Support');
        await tab.close(); assert.equal(await page.title(), 'Store');
      }
    });
    if (FLOW === 'files') await waitForFile();
  } finally { await browser.close(); }
}

async function waitForFile() {
  for (let i=0; i<100; i++) {
    if (require('node:fs').existsSync(path.join(path.dirname(FILE), 'receipt.txt'))) return;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw Error('missing receipt');
}

async function webdriver() {
  const {Builder, By, until} = require('selenium-webdriver');
  const chrome = require('selenium-webdriver/chrome');
  const options = new chrome.Options().setChromeBinaryPath(BINARY).addArguments('--headless')
    .setUserPreferences({'download.default_directory': path.dirname(FILE)});
  const d = await new Builder().forBrowser('chrome').setChromeOptions(options)
    .setChromeService(new chrome.ServiceBuilder(DRIVER)).build();
  const el = s => d.findElement(By.css(s));
  try {
    await d.manage().setTimeouts({implicit: 4000});
    await d.get(SITE);
    await drive({
      fill: (s,v) => el(s).sendKeys(v), click: s => el(s).click(),
      text: s => el(s).getText(), wait: s => d.wait(until.elementLocated(By.css(s)), 5000),
      evaluate: fn => d.executeScript(fn), back: () => d.navigate().back(),
      async files() {
        await el('#file').sendKeys(FILE); await el('#send').click();
        await el('#download').click(); await waitForFile();
      },
      async frame() {
        await d.switchTo().frame(el('#frame'));
        await el('#claim').click(); assert.equal(await el('#claim').getText(), 'Claimed');
        await d.switchTo().defaultContent();
      },
      async popup() {
        const old = await d.getWindowHandle(); await el('#help').click();
        const tab = await d.wait(async () => (await d.getAllWindowHandles()).find(id => id !== old), 5000);
        await d.switchTo().window(tab); await d.wait(until.titleIs('Support'), 5000);
        await d.close(); await d.switchTo().window(old); assert.equal(await d.getTitle(), 'Store');
      }
    });
  } finally { await d.quit(); }
}
(CLIENT === 'selenium-js' ? webdriver() : devtools()).catch(e => { console.error(e); process.exit(1); });
