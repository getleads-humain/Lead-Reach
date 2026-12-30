#!/usr/bin/env node
/** Resumable, concurrent matched load-event public-site comparison. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

const exec = promisify(execFile);
const args = Object.fromEntries(process.argv.slice(2).map(s => {
  const [k, v = 'true'] = s.split('=');
  return [k.slice(2).replaceAll('-', '_'), v];
}));
const schema = 'live-v3';
const out = args.out || 'out/live-v3.jsonl';
const limit = +(args.limit || 1200);
const jobs = +(args.jobs || 8);
const timeout = +(args.timeout || 12);
const blood = args.blood || `${process.env.HOME}/.local/bin/blood-browser`;
const chrome = args.chrome || 'google-chrome';
const segmenter = new Intl.Segmenter(undefined, {granularity: 'word'});

fs.mkdirSync(path.dirname(out), {recursive: true});
const seen = new Set(fs.existsSync(out)
  ? fs.readFileSync(out, 'utf8').trim().split('\n').filter(Boolean).map(x => { const row = JSON.parse(x); if (row.schema !== schema) throw Error(`resume file uses ${row.schema || 'an older schema'}; choose a new --out path`); return row.domain; })
  : []);

async function cmd(file, argv, ms, home) {
  const start = Date.now();
  try {
    const {stdout, stderr} = await exec(file, argv, {timeout: ms, maxBuffer: 64 << 20, env: {...process.env, HOME: home}});
    return {ms: Date.now() - start, code: 0, out: stdout, err: stderr.slice(0, 240), spawned: true};
  } catch (e) {
    return {ms: Date.now() - start, code: e.code ?? null, out: e.stdout || '', err: (e.message || e.stderr || '').slice(0, 240), spawned: e.code !== 'ENOENT' && e.code !== 'EACCES'};
  }
}
function body(html) {
  return html.replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/&\w+;/g, ' ').toLowerCase();
}
function words(s) {
  const result = new Set();
  let count = 0;
  for (const part of segmenter.segment(s)) {
    if (!part.isWordLike) continue;
    result.add(part.segment);
    if (++count === 5000) break;
  }
  return result;
}
function overlap(A, B) {
  let n = 0;
  for (const x of A) if (B.has(x)) n++;
  return A.size && B.size ? n / Math.min(A.size, B.size) : 0;
}
function bloodOutput(result) {
  if (result.code !== 0) return null;
  try {
    const payload = JSON.parse(result.out);
    if (typeof payload?.content !== 'string' || !Array.isArray(payload.notes)) return null;
    return payload;
  } catch { return null; }
}
function ready(result, payload) {
  return result.code === 0 && result.spawned && payload !== null
    && !payload.notes.some(note => /^(?:gave up waiting for the page to load|gave up waiting for images and fonts|page did not settle|no time left(?: for actions)?)$/i.test(note));
}
async function executable(file) {
  const r = await cmd(file, ['--version'], 10_000, process.env.HOME);
  if (r.code !== 0 || !r.spawned) throw Error(`cannot launch ${file}: ${r.err}`);
}
async function one(engine, url) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'blood-live-'));
  try {
    const r = engine === 'blood'
      ? await cmd(blood, ['html', '--json', '--wait-until', 'load', '--timeout', String(timeout * 1000), url], timeout * 1000 + 7000, home)
      : await cmd(chrome, ['--headless=new', '--no-first-run', '--disable-background-networking', '--disable-default-apps', '--dump-dom', url], timeout * 1000 + 7000, home);
    if (!r.spawned) throw Error(`cannot launch ${engine}: ${r.err}`);
    const payload = engine === 'blood' ? bloodOutput(r) : null;
    const html = engine === 'blood' ? payload?.content || '' : r.out;
    const text = body(html), lower = html.toLowerCase(), tokens = words(text);
    return {engine, ms: r.ms, ok: engine === 'blood' ? ready(r, payload) : r.code === 0, tokens, bytes: Buffer.byteLength(html), scripts: (html.match(/<script\b/gi) || []).length, react: /__next|_next\/static|react(?:\.production|min\.js)|data-reactroot/i.test(lower), next: /__next|_next\/static/i.test(lower), challenge: /captcha|just a moment|access denied|verify you are human|unusual traffic/i.test(text), text};
  } finally { fs.rmSync(home, {recursive: true, force: true, maxRetries: 5}); }
}
let domains = [];
if (args.domains) domains = fs.readFileSync(args.domains, 'utf8').split(/\s+/).map(x => x.trim()).filter(x => /^[a-z0-9.-]+$/i.test(x));
else {
  const dir = fs.mkdtempSync('/tmp/tranco-live-'), zip = path.join(dir, 'top.zip');
  try {
    const r = await cmd('curl', ['-LfsS', '--max-time', '90', '-o', zip, 'https://tranco-list.eu/top-1m.csv.zip'], 100000, dir);
    if (r.code !== 0) throw Error('Tranco: ' + r.err);
    const u = await cmd('unzip', ['-p', zip], 60000, dir);
    if (u.code !== 0) throw Error('unzip: ' + u.err);
    domains = u.out.split('\n').map(x => (x.split(',')[1] || '').trim()).filter(Boolean);
  } finally { fs.rmSync(dir, {recursive: true, force: true, maxRetries: 5}); }
}
await executable(blood);
await executable(chrome);
const queue = [...new Set(domains.slice(0, limit))].filter(x => !seen.has(x));
async function worker() {
  while (queue.length) {
    const domain = queue.shift(), url = `https://${domain}/`;
    const order = domain.charCodeAt(0) & 1 ? ['blood', 'chrome'] : ['chrome', 'blood'];
    const [a, b] = await Promise.all(order.map(x => one(x, url)));
    const r = Object.fromEntries([[a.engine, a], [b.engine, b]]);
    const ov = overlap(a.tokens, b.tokens), ratio = Math.min(a.tokens.size, b.tokens.size) / Math.max(1, a.tokens.size, b.tokens.size);
    const valid = r.blood.ok && r.chrome.ok && !a.challenge && !b.challenge && a.tokens.size >= 8 && b.tokens.size >= 8 && ov >= .35;
    const strict = valid && ov >= .7 && ratio >= .7;
    for (const x of [a, b]) { x.tokens = x.tokens.size; delete x.text; }
    fs.appendFileSync(out, JSON.stringify({schema, time: new Date().toISOString(), domain, valid, strict, overlap: +ov.toFixed(3), token_ratio: +ratio.toFixed(3), react: a.react || b.react, next: a.next || b.next, results: order.map(x => r[x])}) + '\n');
    console.log(domain, strict ? 'strict' : valid ? 'valid' : 'invalid', `${r.blood.ms}/${r.chrome.ms}`);
  }
}
await Promise.all(Array.from({length: jobs}, worker));
