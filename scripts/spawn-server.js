/**
 * Start production server — mirrors .zscripts/dev.sh detached spawn pattern
 * (survives tini reaper; the platform monitor loop restarts via /tmp/next-server.pid).
 *
 * Industry-grade lifecycle:
 *   1. Kill any stale server recorded in /tmp/next-server.pid (TERM, then
 *      KILL) — previously a restart left an orphaned next-server holding
 *      ~330MB RAM and the old build in memory.
 *   2. Prefer the STANDALONE production server (node .next/standalone/server.js)
 *      — the canonical Next.js production mode for `output: standalone` and
 *      the same artifact .zscripts/build.sh deploys. `next start` on a
 *      standalone build logs a warning on every boot.
 *   3. Fall back to `next start` when the standalone bundle is missing.
 *
 * DATABASE_URL is normalized to an ABSOLUTE path: the standalone server
 * resolves relative sqlite paths against its own directory, which would
 * silently create a fresh empty DB inside .next/standalone/.
 */
const { spawn } = require('child_process');
const fs = require('fs');

const PID_FILE = '/tmp/next-server.pid';

const env = { ...process.env };
// Load .env
const envPath = '/home/z/my-project/.env';
if (fs.existsSync(envPath)) {
  fs.readFileSync(envPath, 'utf-8').split('\n').forEach(line => {
    line = line.trim();
    if (!line || line.startsWith('#')) return;
    const idx = line.indexOf('=');
    if (idx > 0) env[line.slice(0, idx).trim()] = line.slice(idx + 1].trim();
  });
}
env.NODE_ENV = 'production';
env.HOSTNAME = '0.0.0.0';
env.PORT = '3000';
env.NODE_OPTIONS = '--max-old-space-size=1024';

// Absolute DATABASE_URL (standalone server resolves ./ relative to its own dir)
const dbPath = '/home/z/my-project/db/custom.db';
env.DATABASE_URL = `file:${dbPath}`;

// ── 1. Kill stale server from a previous run ─────────────────────
try {
  const stale = parseInt(fs.readFileSync(PID_FILE, 'utf-8').trim(), 10);
  if (Number.isFinite(stale) && stale !== process.pid) {
    try { process.kill(stale, 'SIGTERM'); } catch { /* already dead */ }
    // Give it a moment to release the port, then force-kill if needed.
    const deadline = Date.now() + 3000;
    while (Date.now() < deadline) {
      try { process.kill(stale, 0); require('child_process').execSync(`sleep 0.2`); }
      catch { break; } // exited
    }
    try { process.kill(stale, 'SIGKILL'); console.log('[PROD] Force-killed stale server PID', stale); }
    catch { /* exited cleanly */ }
  }
} catch { /* no pid file yet */ }

// ── 2. Launch: prefer standalone server, fall back to next start ─
const standaloneServer = '/home/z/my-project/.next/standalone/server.js';
const useStandalone = fs.existsSync(standaloneServer);
const logFd = fs.openSync('/tmp/leadreach-server.log', 'a');

let child;
if (useStandalone) {
  console.log('[PROD] Starting standalone production server (node .next/standalone/server.js)');
  child = spawn(process.execPath, [standaloneServer], {
    cwd: '/home/z/my-project',
    env,
    detached: true,
    stdio: ['ignore', logFd, logFd],
  });
} else {
  console.log('[PROD] Standalone bundle missing — falling back to `next start`');
  child = spawn('/home/z/my-project/node_modules/.bin/next', ['start', '-p', '3000', '-H', '0.0.0.0'], {
    cwd: '/home/z/my-project',
    env,
    detached: true,
    stdio: ['ignore', logFd, logFd],
  });
}

child.unref();
fs.writeFileSync(PID_FILE, String(child.pid));
console.log('[PROD] Server started with detached PID:', child.pid, useStandalone ? '(standalone)' : '(next start)');
