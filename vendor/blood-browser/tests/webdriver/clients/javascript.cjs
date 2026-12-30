const assert = require('node:assert/strict');
const path = require('node:path');
const {Builder, By, until} = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');
const browsingContext = require('selenium-webdriver/bidi/browsingContext');

async function main() {
  const options = new chrome.Options().addArguments('--headless', '--no-sandbox').enableBidi();
  const driver = await new Builder().forBrowser('chrome')
    .setChromeOptions(options)
    .setChromeService(new chrome.ServiceBuilder(path.resolve(process.argv[2]))).build();
  try {
    const html = '<title>Search</title><input id="q">' +
      '<button onclick="setTimeout(() => document.querySelector(\'p\').textContent = document.querySelector(\'input\').value, 50)">Go</button><p></p>';
    await driver.get('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    assert.equal(await driver.getTitle(), 'Search');
    await driver.findElement(By.id('q')).sendKeys('café');
    await driver.findElement(By.css('button')).click();
    const result = await driver.findElement(By.tagName('p'));
    await driver.wait(until.elementTextIs(result, 'café'), 4000);
    assert.equal(await driver.executeScript('return arguments[0].textContent', result), 'café');
    assert.match(await driver.takeScreenshot(), /^iVBORw0KGgo/);
    const context = await browsingContext(driver, {browsingContextId: await driver.getWindowHandle()});
    await context.navigate('data:text/html,<title>BiDi</title>', 'complete');
    assert.equal(await driver.getTitle(), 'BiDi');
    assert.match(await context.captureScreenshot(), /^iVBORw0KGgo/);
    console.log('Selenium JavaScript classic + BiDi: passed');
  } finally { await driver.quit(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
