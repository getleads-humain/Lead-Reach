import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

test('lab commands run from a checkout path with spaces', t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'blood browser lab '));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const file of ['report.mjs', 'chrome.mjs', 'cdp.mjs', 'util.mjs']) {
    copyFileSync(new URL(file, import.meta.url), path.join(dir, file));
  }
  const run = (...args) => spawnSync(process.execPath, args, {
    cwd: dir, encoding: 'utf8', timeout: 5000,
    env: { ...process.env, BB_LAB: dir, CHROME: path.join(dir, 'missing-chrome') },
  });

  writeFileSync(path.join(dir, 'results.json'), JSON.stringify({
    suite: 'fixture', commit: 'abc', results: [{ id: 'one', category: 'gen', pass: true }],
  }));
  const report = run('report.mjs', 'results.json', '--save', 'combined.json');
  assert.equal(report.status, 0, report.stderr);
  assert.match(report.stdout, /fixture at `abc`/);
  assert.equal(JSON.parse(readFileSync(path.join(dir, 'combined.json'), 'utf8')).passed, 1);

  const chrome = run('chrome.mjs', '--url', 'about:blank');
  assert.equal(chrome.status, 1, chrome.stderr);
  assert.match(chrome.stderr, /spawn .*missing-chrome ENOENT/);

  const imported = run('--input-type=module', '-e', "import './report.mjs'; import './chrome.mjs';");
  assert.equal(imported.status, 0, imported.stderr);
  assert.equal(imported.stdout, '');
});
