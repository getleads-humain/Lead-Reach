// node bench/agent-threads.mjs BASE CANDIDATE [rounds]
// Collapse different subthreads from the same initial state. No account or writes.
import { chromium } from 'playwright-core';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const engines = ['base', 'blood', 'chromium'];
const browsers = [];
try {
  for (let i = 0; i < 3; i++)
    browsers.push(
      await chromium.launch({
        executablePath: i === 2 ? undefined : resolve(process.argv[i + 2]),
      }),
    );
  let url = process.argv[5];
  if (!url) {
    const seed = await browsers[2].newPage();
    await seed.goto('https://news.ycombinator.com/');
    url = await seed
      .locator('.subline a')
      .evaluateAll(
        (links) => links.find((a) => parseInt(a.innerText) > 40 && a.innerText.includes('comment'))?.href,
      );
    assert(url);
    await seed.close();
  }
  for (let round = 0; round < Number(process.argv[4] ?? 3); round++) {
    for (let i = 0; i < 3; i++) {
      const index = (i + round) % 3,
        engine = engines[index];
      const page = await browsers[index].newPage();
      page.setDefaultTimeout(10000);
      const c = await page.context().newCDPSession(page);
      const t = performance.now();
      let loaded,
        error,
        completed = 0;
      try {
        await page.goto(url);
        const links = page.locator('.comtr .togg:visible');
        await links.first().waitFor();
        const initial = await links.evaluateAll((nodes) =>
          nodes
            .filter((n) => n.textContent.includes('–') || n.textContent.includes('-'))
            .slice(0, 4)
            .map((n) => n.closest('.comtr').id),
        );
        assert.equal(initial.length, 4);
        loaded = performance.now();
        if (engine === 'blood') await c.send('Blood.checkpoint');
        for (const n of [0, 1, 2, 3]) {
          if (n > 0) {
            if (engine === 'blood') await c.send('Blood.restore');
            else await page.reload();
          }
          const target = page.locator(`.comtr[id="${initial[n]}"]`);
          const collapsed = () =>
            page.evaluate(
              (ids) => ids.map((id) => document.getElementById(id).classList.contains('coll')),
              initial,
            );
          assert.deepEqual(await collapsed(), [false, false, false, false]);
          await target.locator('.togg').click();
          assert.deepEqual(
            await collapsed(),
            initial.map((_, i) => i === n),
          );
          await page.evaluate(() => localStorage.clear());
          completed++;
        }
      } catch (e) {
        error = e.message.split('\n')[0];
      }
      const end = performance.now();
      console.log(
        JSON.stringify({
          task: 'hn-comments',
          url,
          round,
          engine,
          completed,
          ms: Math.round(end - t),
          branchMs: loaded ? Math.round(end - loaded) : undefined,
          error,
        }),
      );
      await page.close();
    }
  }
} finally {
  await Promise.all(browsers.map((b) => b.close()));
}
