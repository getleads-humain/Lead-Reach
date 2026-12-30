// What the accessibility tree says of some 6,000 elements, one question each, against what Chrome said.
//   node axfacts.mjs PATH [--show]      node axfacts.mjs --record DIR   (DIR has the pages of axfacts.py)
import fs from 'node:fs';
import zlib from 'node:zlib';
import { chromium } from 'playwright-core';

const FILE = new URL('./axfacts.json.gz', import.meta.url);
const at = process.argv.indexOf('--record');
const facts = {};
if (at < 0) Object.assign(facts, JSON.parse(zlib.gunzipSync(fs.readFileSync(FILE))));
else for (const f of fs.readdirSync(process.argv[at + 1]).filter(f => f.endsWith('.html')).sort()) facts[f.slice(0, -5)] = { html: fs.readFileSync(`${process.argv[at + 1]}/${f}`, 'utf8') };

const browser = await chromium.launch({ executablePath: at < 0 ? process.argv[2] : '/usr/bin/google-chrome' });
const base = 'http://facts.test/';
async function ask(html) {
  const page = await browser.newPage();
  await page.route('**/*', r => r.request().url() === base ? r.fulfill({ contentType: 'text/html', body: html }) : r.abort());
  await page.goto(base);
  const cdp = await page.context().newCDPSession(page);
  const names = await page.evaluate(() => [...document.querySelectorAll('[data-q]')].map(e => e.dataset.q || e.outerHTML.slice(0, 90)));
  const { nodes } = await cdp.send('Accessibility.getFullAXTree');
  const by = new Map(nodes.map(n => [n.backendDOMNodeId, n]));
  const ids = [];
  const go = n => {
    for (let i = 0; i < (n.attributes ?? []).length; i += 2) if (n.attributes[i] === 'data-q') ids.push(n.backendNodeId);
    for (const k of n.children ?? []) go(k);
  };
  go((await cdp.send('DOM.getDocument', { depth: -1, pierce: true })).root);
  await page.close();
  return ids.map((id, i) => {
    const x = by.get(id);
    if (!x) return `${names[i]} | absent`;
    const props = (x.properties ?? []).map(p => `${p.name}=${JSON.stringify(p.value.value ?? p.value.type)}`).join(' ');
    return [names[i], x.ignored ? 'ignored:' + (x.ignoredReasons ?? []).map(r => r.name) : `${x.role.type}:${x.role.value}`, JSON.stringify(x.name?.value), x.description ? 'about ' + JSON.stringify(x.description.value) : '', x.value ? 'value ' + JSON.stringify(x.value.value) : '', props].filter(Boolean).join(' | ');
  });
}
let good = 0, all = 0;
await Promise.all(Object.entries(facts).map(async ([name, fact]) => {
  const got = await ask(fact.html);
  if (at >= 0) { fact.chrome = got; return; }
  let right = 0;
  fact.chrome.forEach((want, i) => {
    if (want === got[i]) right++;
    else if (process.argv.includes('--show')) console.log(`Chrome: ${want}\nhere:   ${got[i]}`);
  });
  good += right; all += fact.chrome.length;
  if (right < fact.chrome.length) console.log(`${name}: ${right}/${fact.chrome.length}`);
}));
await browser.close();
if (at >= 0) fs.writeFileSync(FILE, zlib.gzipSync(JSON.stringify(facts), { level: 9 }));
else console.log(`axfacts: ${good}/${all}`);
