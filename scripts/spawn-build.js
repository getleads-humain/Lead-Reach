/* eslint-disable */
/**
 * Detached build launcher — mirrors .zscripts/dev.sh's spawn pattern
 * that survives the sandbox's tini process reaper.
 *
 * Runs `npm run build` (NOT bare `next build`) so the FULL canonical
 * pipeline executes: prisma generate → next build → static-asset sync
 * into .next/standalone. Bare `next build` skipped the asset sync, so
 * the standalone bundle that .zscripts/build.sh deploys was missing
 * .next/static — broken CSS/JS in that deployment path.
 */
const { spawn } = require('child_process');
const fs = require('fs');

const env = { ...process.env };
// Load .env — REQUIRED so NEXT_PUBLIC_* vars get inlined into the client
// bundle at build time (client-side Supabase auth breaks without this).
const envPath = '/home/z/my-project/.env';
if (fs.existsSync(envPath)) {
  fs.readFileSync(envPath, 'utf8').split('\n').forEach(line => {
    line = line.trim();
    if (!line || line.startsWith('#')) return;
    const idx = line.indexOf('=');
    if (idx > 0) env[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
  });
}
env.NODE_OPTIONS = '--max-old-space-size=1024';
env.DATABASE_URL = 'file:/home/z/my-project/db/custom.db';

const child = spawn(
  'npm',
  ['run', 'build'],
  {
    cwd: '/home/z/my-project',
    env,
    detached: true,
    stdio: ['ignore', fs.openSync('/tmp/build.log', 'a'), fs.openSync('/tmp/build.log', 'a')],
  }
);
child.unref();
fs.writeFileSync('/tmp/build.pid', String(child.pid));
console.log('[BUILD] started detached PID:', child.pid);
