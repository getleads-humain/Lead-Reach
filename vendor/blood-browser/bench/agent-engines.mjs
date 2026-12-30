// node bench/agent-engines.mjs BASE CANDIDATE [rounds] > runs.jsonl
// One persistent browser per engine. Rotate order; new context per task.
// Only read public pages or change local page state. No form submissions.
import { chromium } from 'playwright-core';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
const tasks = [
  ['hn', 'https://news.ycombinator.com/', '.titleline > a', 15],
  ['books', 'https://books.toscrape.com/', 'article.product_pod h3 a', 20],
  ['quotes', 'https://quotes.toscrape.com/js/', '.quote .text', 10],
  ['python', 'https://docs.python.org/3/library/', '.toctree-wrapper a', 30],
  ['mdn', 'https://developer.mozilla.org/en-US/docs/Web/JavaScript', 'main a', 10],
  ['wiki', 'https://en.wikipedia.org/wiki/Web_browser', '#mw-content-text p', 5],
  ['rust', 'https://doc.rust-lang.org/book/', 'main p', 2],
  ['github', 'https://github.com/microsoft/playwright', 'article a', 4],
  ['checkbox', 'https://the-internet.herokuapp.com/checkboxes', '#checkboxes input', 2, 'toggle'],
  ['select', 'https://the-internet.herokuapp.com/dropdown', '#dropdown', 1, 'select'],
  ['add', 'https://the-internet.herokuapp.com/add_remove_elements/', 'button', 1, 'add'],
  ['todo', 'https://demo.playwright.dev/todomvc/', '.new-todo', 1, 'todo'],
];
const configs = [resolve(process.argv[2]), resolve(process.argv[3]), undefined];
const rounds = Number(process.argv[4] ?? 3);
const browsers = [],
  servers = [];
async function launch(index) {
  const server = await chromium.launchServer({ executablePath: configs[index] });
  servers[index] = server;
  return chromium.connect(server.wsEndpoint());
}
async function stop(index) {
  const server = servers[index];
  await bounded(server.close(), 1500).catch(() => server.kill());
}
async function bounded(promise, ms) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error('deadline')), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
try {
  for (const executablePath of configs) {
    const start = performance.now();
    const b = await launch(browsers.length);
    browsers.push(b);
    console.log(JSON.stringify({ executablePath, version: b.version(), startup: performance.now() - start }));
  }
  for (let r = 0; r < rounds; r++)
    for (const [i, [task, url, css, min, action]] of tasks.entries()) {
      for (let k = 0; k < 3; k++) {
        const index = (i + r + k) % 3,
          engine = ['base', 'blood', 'chromium'][index];
        let page, error, count;
        const start = performance.now();
        try {
          await bounded(
            (async () => {
              page = await browsers[index].newPage();
              page.setDefaultTimeout(4000);
              const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 12000 });
              if (!response?.ok()) throw Error('HTTP ' + response?.status());
              const node = page.locator(css).first();
              await node.waitFor({ state: 'attached' });
              if (action === 'toggle') {
                const before = await node.isChecked();
                await node.click();
                if (before === (await node.isChecked())) throw Error('checkbox unchanged');
              } else if (action === 'select') {
                await node.selectOption('2');
                if ((await node.inputValue()) !== '2') throw Error('option unchanged');
              } else if (action === 'add') {
                await node.click();
                await page.locator('#elements button').waitFor();
              } else if (action === 'todo') {
                await node.fill('read documentation');
                await node.press('Enter');
                await page.getByText('read documentation', { exact: true }).waitFor();
              }
              count = action
                ? await page.locator(css).count()
                : (await page.locator(css).allTextContents()).filter((t) => t.trim()).length;
              if (count < min) throw Error('insufficient rows');
            })(),
            18000,
          );
        } catch (e) {
          error = e.message.split('\n')[0];
        }
        const ms = Math.round(performance.now() - start);
        console.log(JSON.stringify({ r, task, engine, ms, count, error }));
        try {
          if (!page) throw Error('no context');
          await bounded(page.close(), 2500);
        } catch {
          console.log(JSON.stringify({ r, task, engine, restart: true }));
          await stop(index);
          browsers[index] = await launch(index);
        }
      }
    }
} finally {
  await Promise.all(servers.map((_, i) => stop(i)));
}
