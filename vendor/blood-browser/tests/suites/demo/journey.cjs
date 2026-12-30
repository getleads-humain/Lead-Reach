const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {BINARY, CLIENT, STEPS, SITE, FILE} = process.env;
const pw = CLIENT === 'playwright';
const receipt = path.join(path.dirname(FILE), 'receipt.txt');
const pause = () => new Promise(resolve => setTimeout(resolve, 40));

async function until(get, expected) {
  let actual;
  for (let i = 0; i < 80; ++i) {
    actual = await get();
    if (actual === expected) return;
    await pause();
  }
  assert.equal(actual, expected);
}

async function main() {
  const browser = pw ? await require('playwright').chromium.launch({executablePath: BINARY})
    : await require('puppeteer').default.launch({executablePath: BINARY,
      protocol: CLIENT === 'puppeteer' ? 'cdp' : 'webDriverBiDi',
      downloadBehavior: STEPS.includes('download download') ?
        {policy: 'allow', downloadPath: path.dirname(FILE)} : undefined});
  try {
    const home = await browser.newPage();
    await home.goto(SITE + 'market');
    let page = home;
    for (const step of JSON.parse(STEPS)) {
      console.log(step);
      const [op, id, ...words] = step.split(' ');
      const s = '#' + id, value = words.join(' ');
      switch (op) {
        case 'fill': await page.locator(s).fill(value); break;
        case 'text':
          await page.waitForSelector(s);
          await until(() => page.$eval(s, e => e.textContent), value);
          break;
        case 'path': await until(() => page.evaluate(() => location.pathname), id); break;
        case 'back': await page.goBack(); break;
        case 'forward': await page.goForward(); break;
        case 'reload': await page.reload(); break;
        case 'visit': await page.goto(SITE + id); break;
        case 'bottom': await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); break;
        case 'top': await page.evaluate(() => window.scrollTo(0, 0)); break;
        case 'upload':
          if (pw) await page.setInputFiles(s, FILE);
          else await (await page.$(s)).uploadFile(FILE);
          break;
        case 'download': {
          const got = pw && page.waitForEvent('download');
          await page.click(s);
          if (got) await (await got).saveAs(receipt);
          await until(() => fs.existsSync(receipt), true);
          break;
        }
        case 'open': {
          const got = pw ? page.waitForEvent('popup') : new Promise(resolve => page.once('popup', resolve));
          await page.click(s);
          page = await got;
          break;
        }
        case 'close': await page.close(); page = home; break;
        case 'frame': page = await (await home.$('#frame')).contentFrame(); break;
        case 'parent': page = home; break;
        default: await page.waitForSelector('#' + op); await page.click('#' + op);
      }
    }
  } finally { await browser.close(); }
}

main().catch(e => { console.error(e); process.exit(1); });
