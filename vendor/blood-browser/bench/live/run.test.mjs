import assert from 'node:assert/strict';
import {mkdtemp, writeFile, rm, readFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

const dir = await mkdtemp(path.join(os.tmpdir(), 'blood-live-test-'));
const script = path.resolve('bench/live/run.mjs');
const out = path.join(dir, 'out.jsonl');

async function fake(name, source) {
  const file = path.join(dir, name);
  await writeFile(file, `#!/bin/sh\n${source}\n`);
  spawnSync('chmod', ['+x', file]);
  return file;
}

function run(blood, chrome, extra = []) {
  return spawnSync('node', [
    script,
    `--domains=${path.join(dir, 'domains.txt')}`,
    `--out=${out}`,
    '--jobs=1',
    '--timeout=1',
    `--blood=${blood}`,
    `--chrome=${chrome}`,
    ...extra,
  ], {encoding: 'utf8'});
}

async function row() {
  return JSON.parse((await readFile(out, 'utf8')).trim());
}

await writeFile(path.join(dir, 'domains.txt'), 'example.test\n');
const chrome = await fake('chrome', `[ "$1" = --version ] && exit 0; printf '<p>café 東京 привет</p>'`);
const timeoutBlood = await fake('timeout-blood', `[ "$1" = --version ] && exit 0; printf '{"content":"<p>café 東京 привет</p>","notes":["gave up waiting for the page to load"]}'`);
let result = run(timeoutBlood, chrome);
assert.equal(result.status, 0, result.stderr);
let resultRow = await row();
assert.equal(resultRow.results.find(x => x.engine === 'blood').ok, false);
assert.equal(resultRow.strict, false);

await rm(out);
const unicodeBlood = await fake('unicode-blood', `[ "$1" = --version ] && exit 0; printf '{"content":"<p>café 東京 привет</p>","notes":[]}'`);
result = run(unicodeBlood, chrome);
assert.equal(result.status, 0, result.stderr);
resultRow = await row();
assert.ok(resultRow.results.find(x => x.engine === 'blood').tokens >= 2);

await rm(out);
const cappedPayload = JSON.stringify({content: `<p>${'word '.repeat(5000)}novel</p>`, notes: []});
const cappedBlood = await fake('capped-blood', `[ "$1" = --version ] && exit 0; printf '%s' '${cappedPayload}'`);
result = run(cappedBlood, chrome);
assert.equal(result.status, 0, result.stderr);
resultRow = await row();
const capped = resultRow.results.find(x => x.engine === 'blood');
assert.equal(capped.ok, true);
assert.equal(capped.tokens, 1);

await rm(out);
const missing = path.join(dir, 'missing');
result = run(missing, chrome);
assert.notEqual(result.status, 0);
assert.match(result.stderr, /cannot launch/);

const unzip = await fake('unzip', 'exit 1');
const curl = await fake('curl', 'exit 0');
const env = {...process.env, PATH: `${dir}:${process.env.PATH}`};
result = spawnSync('node', [script, '--limit=1', `--out=${path.join(dir, 'zip.jsonl')}`, `--blood=${unicodeBlood}`, `--chrome=${chrome}`], {encoding: 'utf8', env});
assert.notEqual(result.status, 0);
assert.match(result.stderr, /unzip:/);

await writeFile(out, `${JSON.stringify({schema: 'live-v2', domain: 'old.test'})}\n`);
result = run(unicodeBlood, chrome);
assert.notEqual(result.status, 0);
assert.match(result.stderr, /resume file uses live-v2; choose a new --out path/);

await rm(dir, {recursive: true, force: true});
console.log('live runner tests passed');
