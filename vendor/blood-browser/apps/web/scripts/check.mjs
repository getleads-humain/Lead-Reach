// Everything a change to the site must pass: types, lint, a build, and its links. `npm run check`.
import { spawn } from 'node:child_process';

const run = (name, args) => new Promise((ok) => {
  let out = '';
  const from = Date.now();
  const p = spawn('npm', ['run', '--silent', ...args], { env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' } });
  p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d));
  p.on('close', (code) => { console.log(`${code ? 'FAIL' : 'ok  '} ${name} ${((Date.now() - from) / 1000).toFixed(1)} s`); if (code) console.log(out); ok(!code); });
});
// The build writes the route types that tsc reads, so only lint can run beside it.
const [built, linted] = await Promise.all([run('build', ['build']), run('lint', ['lint'])]);
const rest = built ? await Promise.all([run('types', ['types']), run('links', ['links']), run('rivals', ['rivals'])]) : [false];
process.exit(built && linted && rest.every(Boolean) ? 0 : 1);
