// One local assets page per fresh context. Keep startup and the first turn
// separate from steady state. Also check isolation under concurrent reuse of
// the same origin. node session-speed.mjs BIN [pp|pw|launch|wd|wd-launch] [runs] [jobs]
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import {chromium} from 'playwright-core';
import {serve} from './server.mjs';

const [, , bin, mode='pp', runs='100', jobs='1'] = process.argv;
const exe = path.resolve(bin);
const wd = mode === 'wd' || mode === 'wd-launch', pp = mode === 'pp';
assert(['pp', 'pw', 'launch', 'wd', 'wd-launch'].includes(mode));
assert(Number.isSafeInteger(+runs) && +runs > 0);
assert(Number.isSafeInteger(+jobs) && +jobs > 0 && (!wd || +jobs <= 16));

const site = await serve();
const now = () => performance.now();
const round = x => +x.toFixed(2);
let proc, browser, endpoint;
async function start() {
  const start = now();
  if (mode === 'launch') browser = await chromium.launch({executablePath:exe});
  else {
    const flags = mode === 'wd-launch' ? ['--port=0', '--max-sessions=' + jobs] : ['serve', '--webdriver', '--port=0'];
    proc = spawn(exe, wd ? flags : ['--remote-debugging-port=0']);
    endpoint = await new Promise((resolve, reject) => {
      let text = '';
      proc.once('error', reject);
      proc.once('exit', () => reject(Error(text)));
      proc.stderr.on('data', chunk => {
        text += chunk;
        const address = text.match(/listening on (\S+)\n/);
        if (address) resolve(address[1]);
      });
    });
    if (!wd) browser = pp ? await puppeteer.connect({browserWSEndpoint:endpoint}) : await chromium.connectOverCDP(endpoint);
  }
  return round(now() - start);
}

async function request(method, route, params) {
  const r = await fetch(endpoint + route, {
    method, headers:{'content-type':'application/json'}, body:JSON.stringify(params), signal:AbortSignal.timeout(10000),
  });
  const {value} = await r.json();
  assert(r.ok, JSON.stringify(value));
  return value;
}

async function trial(id) {
  const start = now();
  const stats = {};
  let prev = start;
  const mark = k => { const t = now(); stats[k] = t - prev; prev = t; };
  const ctx = wd ? await request('POST', '/session', {capabilities:{}}) :
    pp ? await browser.createBrowserContext() : await browser.newContext();
  mark('context');
  const route = wd ? '/session/' + ctx.sessionId : '';
  try {
    const page = wd ? null : await ctx.newPage();
    if (!wd) mark('page');
    const url = site.base + '/assets';
    if (wd) await request('POST', route + '/url', {url});
    else await page.goto(url);
    mark('navigate');
    const evaluate = expr => wd ?
      request('POST', route + '/execute/sync', {script:'return ' + expr, args:[]}) : page.evaluate(expr);
    assert.deepEqual(await evaluate(`[window.fromScript, document.querySelector('#p').textContent,
      localStorage.getItem('trial'), document.cookie, (localStorage.setItem('trial', '${id}'), document.cookie='trial=${id}')]`),
      [7, 'styled', null, '', 'trial=' + id]);
    assert.deepEqual(await evaluate("[localStorage.getItem('trial'),document.cookie]"), [String(id), 'trial=' + id]);
    mark('evaluate');
  } finally {
    if (wd) await request('DELETE', route);
    else await ctx.close();
  }
  mark('close');
  stats.total = prev - start;
  return stats;
}

try {
  const startup = await start();
  const rows = [];
  let next = 0;
  const begin = now();
  await Promise.all(Array.from({length:+jobs}, async () => {
    while (next < +runs) {
      const id = next++;
      rows[id] = await trial(id);
    }
  }));
  const elapsed = now() - begin;
  const summary = {};
  for (const key of Object.keys(rows[0])) {
    const values = rows.map(x => x[key]).sort((a,b) => a-b);
    summary[key] = {first:round(rows[0][key]), p50:round(values[Math.floor(values.length/2)]),
      p95:round(values[Math.floor(values.length*0.95)])};
  }
  console.log(JSON.stringify({mode, runs:+runs, jobs:+jobs, startup, msPerRun:round(elapsed/runs), summary}));
} finally {
  site.close();
  try { if (browser) await (pp ? browser.disconnect() : browser.close()); }
  finally { if (proc?.pid && proc.exitCode === null && !proc.signalCode) { const done = once(proc,'exit'); proc.kill(); await done; } }
}
