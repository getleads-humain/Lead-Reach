// node bench/agent-branches.mjs BASE CANDIDATE [rounds]
// Explore independent branches from a fresh page. Only in-page controls.
// The restore baseline reloads the document in the same warm context.
import { chromium } from 'playwright-core';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const variants = ['base', 'blood', 'chromium'];
const browsers = [];
const cases = [
  [
    'add_remove_elements/',
    'button',
    [1, 3, 2, 4],
    async (page, n) => {
      assert.equal(await page.locator('#elements button').count(), 0);
      for (let i = 0; i < n; i++) await page.locator('button').first().click();
      assert.equal(await page.locator('#elements button').count(), n);
    },
  ],
  [
    'checkboxes',
    '#checkboxes input',
    [0, 1, 0, 1],
    async (page, n) => {
      const inputs = page.locator('#checkboxes input');
      assert.equal(await inputs.nth(0).isChecked(), false);
      assert.equal(await inputs.nth(1).isChecked(), true);
      await inputs.nth(n).click();
      assert.equal(await inputs.nth(n).isChecked(), n === 0);
    },
  ],
  [
    'dropdown',
    '#dropdown',
    ['1', '2', '2', '1'],
    async (page, n) => {
      const select = page.locator('#dropdown');
      assert.equal(await select.inputValue(), '');
      await select.selectOption(n);
      assert.equal(await select.inputValue(), n);
    },
  ],
];
try {
  for (const [i, engine] of variants.entries()) {
    browsers.push(
      await chromium.launch({ executablePath: i === 2 ? undefined : resolve(process.argv[i + 2]) }),
    );
  }
  for (let round = 0; round < Number(process.argv[4] ?? 3); round++)
    for (const [task, selector, choices, run] of cases) {
      for (let k = 0; k < 3; k++) {
        const index = (k + round) % 3,
          engine = variants[index];
        const page = await browsers[index].newPage();
        page.setDefaultTimeout(8000);
        let error,
          completed = 0,
          loaded = 0;
        const t = performance.now();
        try {
          await page.goto('https://the-internet.herokuapp.com/' + task);
          await page.locator(selector).first().waitFor();
          const c = await page.context().newCDPSession(page);
          loaded = performance.now() - t;
          if (engine === 'blood') {
            // A load event can precede the last asynchronous resource.
            const deadline = performance.now() + 2000;
            for (;;) {
              try {
                await c.send('Blood.checkpoint');
                break;
              } catch (e) {
                if (!e.message.includes('idle document') || performance.now() >= deadline) throw e;
                await page.waitForTimeout(50);
              }
            }
          }
          for (const choice of choices) {
            if (completed > 0) {
              if (engine === 'blood') await c.send('Blood.restore');
              else await page.reload();
            }
            await run(page, choice);
            completed++;
          }
        } catch (e) {
          error = e.message.split('\n')[0];
        }
        const ms = Math.round(performance.now() - t);
        console.log(
          JSON.stringify({ round, task, engine, ms, branchMs: ms - Math.round(loaded), completed, error }),
        );
        await page.close();
      }
    }
} finally {
  await Promise.all(browsers.map((b) => b.close()));
}
