// Add a worker fixture in the cached checkout. Explicit launch tests still
// launch the supplied executable (they assert launch semantics).
const {spawn} = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const readline = require('node:readline');

module.exports = [async ({playwright}, use) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cdp-'));
  const child = spawn(process.env.CRPATH, ['--headless', '--no-first-run',
    '--disable-background-networking', '--remote-debugging-port=0',
    '--user-data-dir=' + dir, 'about:blank'], {stdio: ['ignore', 'ignore', 'pipe']});
  try {
    const endpoint = await new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('exit', code => reject(new Error('browser exited: ' + code)));
      readline.createInterface({input: child.stderr}).on('line', line => {
        const match = /DevTools listening on (ws:\/\/\S+)/.exec(line);
        if (match) resolve(match[1]);
      });
    });
    const browser = await playwright.chromium.connectOverCDP(endpoint, {timeout: 15000});
    await use(browser);
    await browser.close();
  } finally {
    child.kill('SIGKILL');
    fs.rmSync(dir, {recursive: true, force: true, maxRetries: 3});
  }
}, {scope: 'worker', timeout: 30000}];
