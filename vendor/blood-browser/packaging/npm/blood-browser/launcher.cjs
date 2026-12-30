#!/usr/bin/env node
// Starts the native Blood Browser program of this system, from the optional package npm installed for it.
// It prints nothing of its own unless it can't start the program or, on Windows, an illegal instruction stops it:
// `blood-browser mcp` speaks on stdout.
// Run from a shell with Node 22.15+ or 23.11+, it replaces itself with the program, so stdin, stdout, signals
// and the exit status are the program's own. Under npx and other package managers, and on older Node, it waits
// for the program with stdin and stdout passed straight through, forwards signals and exits the same way.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const NAME = 'blood-browser';
const SCOPE = '@context-dot-dev/blood-browser';
// The oldest glibc the Linux programs run on: packaging/glibc.
const MIN_GLIBC = '2.28';
const MIN_GLIBC_SYSTEMS = 'Ubuntu 20.04, Debian 10, RHEL 8, Amazon Linux 2023 or newer';
const DOCKER = 'docker run --rm ghcr.io/context-dot-dev/blood-browser';

function fail(message) {
  process.stderr.write(NAME + ': ' + message + '\n');
  process.exit(1);
}

// The glibc version from Node's own report (no process to start), or '' on musl and elsewhere.
let libc;
function glibc() {
  if (libc === undefined) {
    libc = '';
    try {
      process.report.excludeNetwork = true;
      libc = process.report.getReport().header.glibcVersionRuntime || '';
    } catch {}
  }
  return libc;
}

function musl() {
  if (process.platform !== 'linux' || glibc()) return false;
  try {
    return fs.readdirSync('/lib').some((name) => name.startsWith('ld-musl-'));
  } catch {
    return false;
  }
}

function older(version, than) {
  const a = version.split('.').map(Number), b = than.split('.').map(Number);
  for (let i = 0; i < b.length; i++) if ((a[i] || 0) !== b[i]) return (a[i] || 0) < b[i];
  return false;
}

// Says, in one line, why this system has no program; undefined if it should have one.
function unsupported() {
  const { platform, arch } = process;
  if (platform === 'win32') {
    if (require('./package.json').optionalDependencies[SCOPE + '-win32-x64']) {
      if (arch === 'x64') return undefined;
      return 'the Windows program requires x86-64 (AVX2). This Node is ' + arch + '.';
    }
    return 'there is no Windows program yet. Use WSL (Ubuntu 22.04 or newer) or Docker: ' + DOCKER + ' html example.com';
  }
  if (platform === 'darwin' && arch === 'x64') {
    return 'the Mac program needs Apple silicon. On an Intel Mac use Docker: ' + DOCKER +
      ' html example.com. On Apple silicon this Node is an Intel build under Rosetta: install the arm64 Node.';
  }
  if (platform === 'linux' && (arch === 'x64' || arch === 'arm64') && musl()) {
    return 'the Linux program needs glibc, and this system uses musl (Alpine?). Use a glibc distribution, or Docker: ' + DOCKER;
  }
  if (!['linux-x64', 'linux-arm64', 'darwin-arm64'].includes(platform + '-' + arch)) {
    return 'there is no program for ' + platform + ' on ' + arch + '. See the supported platforms in the package README.';
  }
  return undefined;
}

function program() {
  const reason = unsupported();
  if (reason) fail(reason);
  const pkg = SCOPE + '-' + process.platform + '-' + process.arch;
  let manifest;
  try {
    manifest = require.resolve(pkg + '/package.json');
  } catch {
    fail('the package ' + pkg + ' is missing. npm installs it with this one unless optional dependencies are off: ' +
      'reinstall without --no-optional or --omit=optional (npm install ' + SCOPE + ').');
  }
  const own = require('./package.json').version;
  const theirs = JSON.parse(fs.readFileSync(manifest, 'utf8')).version;
  if (own !== theirs) fail(pkg + ' is version ' + theirs + ', not ' + own + '. Reinstall ' + SCOPE + '.');
  return path.join(path.dirname(manifest), 'bin', process.platform === 'win32' ? NAME + '.exe' : NAME);
}

// When the program can't start at all, the system tells us why with a code, not a message of its own.
function explain(error, bin) {
  if (error.code === 'ENOENT' && !fs.existsSync(bin)) fail(bin + ' is missing. Reinstall ' + SCOPE + '.');
  if (process.platform === 'linux' && error.code === 'ENOENT') {
    // The program exists but its loader doesn't: an unusual libc.
    fail('this system has no glibc loader for the program. It needs glibc ' + MIN_GLIBC + ' or later (' + MIN_GLIBC_SYSTEMS + ').');
  }
  if (error.code === 'EACCES') fail(bin + ' is not executable. Reinstall ' + SCOPE + ' (was it unpacked with --ignore-scripts on a noexec file system?).');
  fail('could not start ' + bin + ': ' + error.message);
}

function preflight() {
  // The Linux program uses AVX2 on x86-64 and the dot-product instructions on Arm, and stops with SIGILL without them.
  if (process.platform !== 'linux') return;
  let info;
  try {
    info = fs.readFileSync('/proc/cpuinfo', 'latin1');
  } catch {
    return;
  }
  if (process.arch === 'x64' && /^flags\s*:/m.test(info) && !/^flags\s*:.*\bavx2\b/m.test(info)) {
    fail('this processor has no AVX2. The program needs x86-64-v3 (Intel Haswell, AMD Excavator or newer).');
  }
  if (process.arch === 'arm64' && /^Features\s*:/m.test(info) && !/^Features\s*:.*\basimddp\b/m.test(info)) {
    fail('this processor has no dot-product instructions. The program needs Armv8.2 with dotprod (Graviton 2, Ampere Altra, Cortex-A76 or newer).');
  }
  const version = glibc();
  if (version && older(version, MIN_GLIBC)) fail('the program needs glibc ' + MIN_GLIBC + ' or later (' + MIN_GLIBC_SYSTEMS + '), this system has ' + version + '.');
}

const bin = program();
preflight();
const args = process.argv.slice(2);

// A package manager (npx, pnpm dlx, bunx, npm run) starts this through a shell of its own and, on SIGTERM, signals
// only that shell, which dies without passing it on. So under a package manager stay in between: forward signals,
// and stop the program when the shell or package manager above has gone. Started from a shell or a supervisor
// directly (a global install), become the program, so that nothing stays in between.
const managed = Boolean(process.env.npm_config_user_agent || process.env.npm_lifecycle_event || process.env.npm_execpath);
if (process.platform !== 'win32' && typeof process.execve === 'function' && !managed) {
  // Become the program: no Node process stays in between.
  try {
    // Node can abort on execve failure before the catch runs. Diagnose missing files and lost execute bits first.
    fs.accessSync(bin, fs.constants.X_OK);
    process.execve(bin, [bin, ...args], process.env);
  } catch (error) {
    explain(error, bin);
  }
}

const { spawn } = require('node:child_process');
const os = require('node:os');
const child = spawn(bin, args, { stdio: 'inherit' });
// The program stops cleanly on a second SIGINT too, so forwarding what the terminal also sent it does no harm.
const forwarded = ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGQUIT', 'SIGUSR2'];
const relay = (signal) => {
  try {
    child.kill(signal);
  } catch {}
};
for (const signal of forwarded) process.on(signal, relay);
// Orphaned: whoever started this has gone without a word (a killed npx). Stop the program as it would have been.
const parent = process.ppid;
function parentGone() {
  if (process.platform !== 'win32') return process.ppid !== parent;
  // Windows keeps the original parent ID even after exit. Signal 0 only probes liveness.
  if (parent <= 0) return false;
  try {
    process.kill(parent, 0);
    return false;
  } catch (error) {
    return error.code === 'ESRCH';
  }
}
const watch = setInterval(() => {
  if (parentGone()) {
    clearInterval(watch);
    relay('SIGTERM');
  }
}, 250);
watch.unref();
child.on('error', (error) => explain(error, bin));
child.on('exit', (code, signal) => {
  clearInterval(watch);
  for (const s of forwarded) process.removeListener(s, relay);
  if (signal) {
    // End the same way, so that a shell or supervisor sees the signal.
    process.kill(process.pid, signal);
    process.exit(128 + (os.constants.signals[signal] || 0));
  }
  // STATUS_ILLEGAL_INSTRUCTION. Node can't ask Windows about AVX2, so preflight() doesn't. A crash can end this way too.
  if (process.platform === 'win32' && code === 0xC000001D) {
    process.stderr.write(NAME + ': the program stopped on an illegal instruction. Either this processor has no AVX2 ' +
      '(the program needs x86-64-v3: Intel Haswell, AMD Excavator or newer), or the program crashed.\n');
  }
  process.exit(code ?? 1);
});
