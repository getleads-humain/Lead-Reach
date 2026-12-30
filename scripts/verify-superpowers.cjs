#!/usr/bin/env node
/**
 * verify-superpowers.cjs — end-to-end verification of the vendored
 * Blood Browser + Agent Deck integrations.
 *
 * Checks:
 *   1. Wrapper scripts resolve and run (version).
 *   2. Blood Browser: html / markdown / links / extract / screenshot.
 *   3. Blood SSRF guard refuses a private-range URL (via tsx + src/lib).
 *   4. bloodRead() adapter works end-to-end (via tsx + src/lib).
 *   5. Agent Deck: launch a shell session → session send → session output
 *      round-trip → cleanup.
 *   6. browser-service POST /blood (only if the service is running on :5330).
 *
 * Usage: node scripts/verify-superpowers.cjs
 * Exit 0 = all pass.
 */
/* eslint-disable */

const { execFileSync, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');

const ROOT = path.resolve(__dirname, '..');
const BLOOD = path.join(ROOT, 'scripts', 'blood');
const DECK = path.join(ROOT, 'scripts', 'agent-deck');

let passed = 0;
let failed = 0;
const results = [];

function check(name, ok, detail = '') {
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  ok ? passed++ : failed++;
}

function run(cmd, args, opts = {}) {
  return execFileSync(cmd, args, {
    cwd: ROOT,
    timeout: opts.timeout ?? 90_000,
    encoding: 'utf8',
    ...opts,
  });
}

async function main() {
  // ── 1. Wrappers ──
  try {
    const v = run(BLOOD, ['version']).trim();
    check('blood wrapper version', /blood-browser \d/.test(v), v);
  } catch (e) {
    check('blood wrapper version', false, String(e.message).slice(0, 120));
  }
  try {
    const v = run(DECK, ['version']).trim().split('\n')[0];
    check('agent-deck wrapper version', /Agent Deck v\d/.test(v), v);
  } catch (e) {
    check('agent-deck wrapper version', false, String(e.message).slice(0, 120));
  }

  // ── 2. Blood CLI commands ──
  try {
    const html = run(BLOOD, ['html', 'https://example.com']);
    check('blood html', html.includes('<title>') || html.includes('Example Domain'), `${html.length} chars`);
  } catch (e) {
    check('blood html', false, String(e.message).slice(0, 120));
  }
  try {
    const md = run(BLOOD, ['markdown', 'https://example.com']);
    check('blood markdown', md.trim().length > 10, `${md.length} chars`);
  } catch (e) {
    check('blood markdown', false, String(e.message).slice(0, 120));
  }
  try {
    const links = run(BLOOD, ['links', 'https://example.com']);
    check('blood links', /https?:\/\//.test(links), links.split('\n').filter(Boolean).length + ' links');
  } catch (e) {
    check('blood links', false, String(e.message).slice(0, 120));
  }
  try {
    const ext = run(BLOOD, ['extract', 'https://example.com', '--spec', JSON.stringify({ heading: 'h1', paragraph: 'p' })]);
    const parsed = JSON.parse(ext);
    check('blood extract', parsed && (parsed.heading || parsed.paragraph || Object.keys(parsed).length > 0), ext.trim().slice(0, 80));
  } catch (e) {
    check('blood extract', false, String(e.message).slice(0, 120));
  }
  const shotPath = '/tmp/blood-verify-shot.png';
  try {
    run(BLOOD, ['screenshot', 'https://example.com', '-o', shotPath, '--full-page']);
    const size = fs.existsSync(shotPath) ? fs.statSync(shotPath).size : 0;
    check('blood screenshot', size > 1000, `${size} bytes`);
    try { fs.unlinkSync(shotPath); } catch {}
  } catch (e) {
    check('blood screenshot', false, String(e.message).slice(0, 120));
  }

  // ── 3+4. Platform adapter (tsx + src/lib/blood-browser.ts) ──
  const adapterScript = `
    const { bloodRead, resolveBloodBin } = require('${ROOT.replace(/'/g, "\\'")}/src/lib/blood-browser.ts');
    (async () => {
      const bin = await resolveBloodBin();
      console.log(JSON.stringify({ bin: bin ? 'ok' : 'missing' }));
      const r = await bloodRead('https://example.com', 'markdown');
      console.log(JSON.stringify({ success: r.success, engine: r.engine, words: r.data?.wordCount ?? 0 }));
      // SSRF guard: private URL must be refused BEFORE spawning the engine
      const blocked = await bloodRead('http://127.0.0.1:5330/health', 'markdown');
      console.log(JSON.stringify({ blockedOk: !blocked.success, blockedReason: (blocked.error || '').slice(0, 60) }));
    })().catch(e => { console.log(JSON.stringify({ error: String(e).slice(0, 200) })); process.exit(1); });
  `;
  const tmpScript = '/tmp/verify-blood-adapter.ts';
  fs.writeFileSync(tmpScript, adapterScript);
  try {
    const out = run('node_modules/.bin/tsx', [tmpScript], { cwd: ROOT });
    const lines = out.trim().split('\n').filter(l => l.startsWith('{')).map(l => JSON.parse(l));
    const resolve = lines[0] || {};
    const read = lines[1] || {};
    const guard = lines[2] || {};
    check('adapter resolves vendored binary', resolve.bin === 'ok', resolve.bin);
    check('adapter bloodRead works', read.success === true && (read.words ?? 0) > 0, `engine=${read.engine} words=${read.words}`);
    check('adapter SSRF guard blocks private URL', guard.blockedOk === true, guard.blockedReason);
  } catch (e) {
    check('adapter (resolve/read/ssrf)', false, String(e.message).slice(0, 200));
  } finally {
    try { fs.unlinkSync(tmpScript); } catch {}
  }

  // ── 5. Agent Deck round-trip ──
  let deckSessionId = null;
  try {
    const launch = run(DECK, ['launch', ROOT, '-c', 'shell'], { timeout: 60_000 });
    check('agent-deck launch', /Launched session/.test(launch), launch.trim().split('\n')[0]);
    const lsJson = run(DECK, ['ls', '--json'], { timeout: 30_000 });
    const parsed = JSON.parse(lsJson);
    const sessions = Array.isArray(parsed) ? parsed : (parsed.sessions || []);
    deckSessionId = (sessions.find(s => s.status === 'idle' || s.status === 'running') || sessions[0])?.id ?? null;
    check('agent-deck session id lookup', Boolean(deckSessionId), deckSessionId ?? 'none');
  } catch (e) {
    check('agent-deck launch', false, String(e.message).slice(0, 120));
  }
  if (deckSessionId) {
    try {
      const marker = `DECK_SMOKE_${Date.now()}`;
      const send = run(DECK, ['session', 'send', deckSessionId, `echo ${marker}`], { timeout: 30_000 });
      check('agent-deck session send', /Sent message/.test(send), marker);
      // give the shell a moment to execute
      let output = '';
      for (let i = 0; i < 5; i++) {
        await new Promise(r => setTimeout(r, 1500));
        output = run(DECK, ['session', 'output', deckSessionId], { timeout: 30_000 });
        if (output.includes(marker)) break;
      }
      check('agent-deck session output', output.includes(marker), 'marker found in pane');
    } catch (e) {
      check('agent-deck send/output', false, String(e.message).slice(0, 120));
    } finally {
      try {
        run(DECK, ['rm', deckSessionId, '--force'], { timeout: 30_000 });
        check('agent-deck cleanup', true, 'session removed');
      } catch (e) {
        check('agent-deck cleanup', false, String(e.message).slice(0, 120));
      }
    }
  }

  // ── 6. browser-service /blood (optional — only if service is up) ──
  const serviceUp = await new Promise(resolve => {
    const req = http.get('http://127.0.0.1:5330/health', { timeout: 1500 }, res => { res.resume(); resolve(res.statusCode === 200); });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
  if (serviceUp) {
    const body = JSON.stringify({ url: 'https://example.com', mode: 'markdown' });
    const resp = await new Promise((resolve, reject) => {
      const req = http.request('http://127.0.0.1:5330/blood', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) }, timeout: 45_000 }, res => {
        let data = '';
        res.on('data', c => (data += c));
        res.on('end', () => resolve({ status: res.statusCode, body: data }));
      });
      req.on('error', reject);
      req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
      req.write(body);
      req.end();
    });
    check('browser-service POST /blood', resp.status === 200 && /Example Domain|documentation examples/.test(resp.body), `status=${resp.status}`);
  } else {
    check('browser-service POST /blood (service not running — skipped)', true, 'skipped');
  }

  console.log(results.join('\n'));
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch(e => {
  console.error('verify-superpowers crashed:', e);
  process.exit(1);
});
