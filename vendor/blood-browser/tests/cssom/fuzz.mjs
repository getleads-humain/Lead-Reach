#!/usr/bin/env node
// Runs fuzz.html with many seeds and reports crashes and hangs.
//   node tests/cssom/fuzz.mjs --bin /tmp/blood-browser [--seeds 200] [--from 1] [--jobs 8]
import { spawn } from 'node:child_process';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const bin = arg('bin', 'blood-browser'), from = +arg('from', 1), n = +arg('seeds', 200), page = new URL('fuzz.html', import.meta.url);
const bad = new Map(); let at = from, ok = 0, calls = 0;
const one = (seed) => new Promise((done) => {
  const c = spawn(bin, ['eval', '--timeout', '12000', '--settle-ms', '12000', '--wait-function', 'window.done', '--script', 'window.done', page.href + '#' + seed]);
  let out = '', err = ''; c.stdout.on('data', (x) => out += x); c.stderr.on('data', (x) => err += x);
  const kill = setTimeout(() => c.kill('SIGKILL'), 20000);
  c.on('close', (code, sig) => { clearTimeout(kill); if (code === 0) { ok++; calls += +out; } else { const why = (sig || code) + ' ' + ((/blood trap:.*/.exec(err) || [err])[0]).replace(/index \d+|length \d+|for \d+/g, '').slice(0, 170); if (!bad.has(why)) bad.set(why, []); bad.get(why).push(seed); } done(); });
});
await Promise.all(Array.from({ length: +arg('jobs', 8) }, async () => { while (at < from + n) await one(at++); }));
for (const [why, seeds] of [...bad].sort((a, b) => b[1].length - a[1].length)) console.log(seeds.length, why, ' seeds', seeds.slice(0, 5).join());
console.log(`${ok} of ${n} seeds survived, ${calls} calls`); process.exit(bad.size ? 1 : 0);
