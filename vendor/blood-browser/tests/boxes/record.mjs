// node tests/boxes/record.mjs [case...]: asks Chrome for the answers. PLAYWRIGHT points at a playwright-core, CHROME at the browser.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const here = path.dirname(new URL(import.meta.url).pathname), only = process.argv.slice(2);
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright-core');
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' }), p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const probe = fs.readFileSync(`${here}/probe.js`, 'utf8').trim();
for (const f of fs.readdirSync(`${here}/cases`).filter((f) => f.endsWith('.html')).sort()) {
  const name = f.slice(0, -5); if (only.length && !only.includes(name)) continue;
  await p.goto(`file://${here}/cases/${f}`); fs.writeFileSync(`${here}/cases/${name}.txt`, (await p.evaluate(probe)) + '\n');
}
console.log(`recorded with Chrome ${b.version()}`); await b.close();
