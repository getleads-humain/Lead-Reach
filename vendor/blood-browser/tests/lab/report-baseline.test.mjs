import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

test('compare with the previous baseline before replacing it', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'report-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const before = path.join(dir, 'baseline.json'), after = path.join(dir, 'results.json');
  for (const [file, pass] of [[before, true], [after, false]]) {
    fs.writeFileSync(file, JSON.stringify({suite:'demo', commit:'abc', results:[{id:'a', category:'demo', pass}]}));
  }
  const script = fileURLToPath(new URL('./report.mjs', import.meta.url));
  const r = spawnSync(process.execPath, [script, after, '--baseline', before, '--save', before], {encoding:'utf8'});
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /1 no longer do/);
  assert.equal(JSON.parse(fs.readFileSync(before, 'utf8')).passed, 0);
});
