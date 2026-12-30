#!/usr/bin/env node
// Packs the npm packages of Blood Browser from built programs. Publishes nothing: npm pack and a dry run only.
//
//   node packaging/npm/pack.mjs --out DIR [--version X.Y.Z] [--sums SHA256SUMS]
//        [--linux-x64 PROGRAM] [--linux-arm64 PROGRAM] [--darwin-arm64 PROGRAM]
//        [--win32-x64 PROGRAM.exe] [--allow-missing] [--no-dry-run]
//
// A program may also be a .gz file. --version defaults to the version the programs report; every package gets
// the same one. With --sums, each program's SHA-256 must be listed there, under blood-browser-<system> (or the
// file's own name). Windows is optional. Other programs are required unless --allow-missing (for local tests): then the launcher
// lists only the packages that exist, and the result must not be published.
//
// Writes DIR/<package>/ (the staged files), DIR/*.tgz, and DIR/SHA256SUMS for the programs and the tarballs.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const SCOPE = '@context-dot-dev';
const MAIN = SCOPE + '/blood-browser';
const SYSTEMS = {
  'linux-x64': { os: 'linux', cpu: 'x64', libc: 'glibc', magic: 'elf', machine: 62, label: 'Linux on x86-64 (AVX2), glibc 2.28 or later' },
  'linux-arm64': { os: 'linux', cpu: 'arm64', libc: 'glibc', magic: 'elf', machine: 183, label: 'Linux on Arm64 (Armv8.2 with dot product), glibc 2.28 or later' },
  'darwin-arm64': { os: 'darwin', cpu: 'arm64', magic: 'macho', machine: 0x0100000c, label: 'macOS 15 or later on Apple silicon' },
  'win32-x64': { os: 'win32', cpu: 'x64', magic: 'pe', machine: 0x8664, label: 'Windows on x86-64 (AVX2)', optional: true },
};

function usage(message) {
  if (message) console.error('pack.mjs: ' + message);
  console.error(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 12).join('\n').replace(/^\/\/ ?/gm, ''));
  process.exit(2);
}

const opts = { programs: {} };
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const arg = argv[i];
  const value = () => (i + 1 < argv.length ? argv[++i] : usage(arg + ' needs a value'));
  if (arg === '--out') opts.out = path.resolve(value());
  else if (arg === '--version') opts.version = value();
  else if (arg === '--sums') opts.sums = path.resolve(value());
  else if (arg === '--allow-missing') opts.allowMissing = true;
  else if (arg === '--no-dry-run') opts.noDryRun = true;
  else if (arg.startsWith('--') && SYSTEMS[arg.slice(2)]) opts.programs[arg.slice(2)] = path.resolve(value());
  else usage('unknown argument ' + arg);
}
if (!opts.out) usage('--out is required');
const missing = Object.keys(SYSTEMS).filter((s) => !SYSTEMS[s].optional && !opts.programs[s]);
if (!Object.keys(opts.programs).length) usage('no programs given');
if (missing.length && !opts.allowMissing) usage('missing ' + missing.map((s) => '--' + s).join(', ') + ' (or --allow-missing for a local test)');

const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const die = (message) => {
  console.error('pack.mjs: ' + message);
  process.exit(1);
};

// The expected SHA-256s, keyed by file name.
const expected = new Map();
if (opts.sums) {
  for (const line of fs.readFileSync(opts.sums, 'utf8').split('\n')) {
    const m = /^([0-9a-f]{64})\s+\*?(.+)$/.exec(line.trim());
    if (m) expected.set(path.basename(m[2]), m[1]);
  }
}

function load(system, file) {
  const raw = fs.readFileSync(file);
  const want = expected.get(path.basename(file)) ?? expected.get('blood-browser-' + system) ?? expected.get('blood-browser-' + system + '.gz');
  if (opts.sums) {
    if (!want) die(path.basename(file) + ' (' + system + ') is not in ' + opts.sums);
    if (want !== sha256(raw)) die(file + " doesn't match its SHA-256 in " + opts.sums);
  }
  let data;
  try {
    data = raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw) : raw;
  } catch {
    die(file + ' is not a readable gzip file');
  }
  const spec = SYSTEMS[system];
  if (spec.magic === 'elf') {
    if (data.length < 20 || data.readUInt32BE(0) !== 0x7f454c46 || data[4] !== 2 || data.readUInt16LE(18) !== spec.machine) die(file + ' is not a 64-bit ELF program for ' + system);
  } else if (spec.magic === 'pe') {
    // The DOS header points to the PE signature, COFF header and PE32+ optional header.
    const pe = data.length >= 64 ? data.readUInt32LE(0x3c) : 0;
    if (pe < 64 || pe + 26 > data.length || data.readUInt16LE(0) !== 0x5a4d ||
        data.readUInt32LE(pe) !== 0x4550 || data.readUInt16LE(pe + 4) !== spec.machine ||
        (data.readUInt16LE(pe + 22) & 0x2002) !== 2 || data.readUInt16LE(pe + 24) !== 0x20b) {
      die(file + ' is not a 64-bit PE executable for ' + system);
    }
  } else if (data.length < 8 || data.readUInt32LE(0) !== 0xfeedfacf || data.readUInt32LE(4) !== spec.machine) {
    die(file + ' is not an arm64 Mach-O program');
  }
  const m = /"name":"blood-browser","version":"([^"]+)"/.exec(data.toString('latin1'));
  if (!m) die(file + " doesn't say which version of Blood Browser it is");
  return { data, version: m[1], sha256: sha256(data) };
}

const programs = {};
for (const [system, file] of Object.entries(opts.programs)) programs[system] = load(system, file);
const versions = [...new Set(Object.values(programs).map((p) => p.version))];
if (versions.length > 1) die('the programs are of different versions: ' + versions.join(', '));
const version = opts.version ?? versions[0];
if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) die('not a version: ' + version);
if (version !== versions[0] && !version.startsWith(versions[0] + '-')) die('--version ' + version + ' but the programs are ' + versions[0]);

const notices = () => {
  let text = fs.readFileSync(path.join(root, 'LICENSE'), 'utf8') + '\n\n' + fs.readFileSync(path.join(root, 'THIRD-PARTY.md'), 'utf8');
  for (const file of ['UNICODE-LICENSE.txt', 'pkg/fonts/OFL.txt', 'pkg/avif/NOTICE', 'pkg/webcrypto/LICENSE', 'packaging/blood-notices.md']) {
    text += '\n\n======== ' + file + ' ========\n\n' + fs.readFileSync(path.join(root, file), 'utf8');
  }
  return text;
};

const repository = { type: 'git', url: 'git+https://github.com/context-dot-dev/blood-browser.git' };
fs.mkdirSync(opts.out, { recursive: true });
const sums = [];
const tarballs = [];

function npm(args, cwd, stdio = ['ignore', 'pipe', 'inherit']) {
  // Node can't spawn npm.cmd directly. Run the bundled CLI without passing paths through cmd.exe.
  const cli = path.join(path.dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js');
  if (process.platform === 'win32' && fs.existsSync(cli)) {
    return execFileSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8', stdio });
  }
  return execFileSync('npm', args, { cwd, encoding: 'utf8', stdio });
}

function pack(dir) {
  // npm 12 keys the results by package name. Earlier versions return an array.
  const [info] = Object.values(JSON.parse(npm(['pack', '--json', '--pack-destination', opts.out], dir)));
  const tarball = path.join(opts.out, info.filename);
  tarballs.push(tarball);
  sums.push(sha256(fs.readFileSync(tarball)) + '  ' + info.filename);
  console.log(info.name + '@' + info.version + ': ' + info.filename + ', ' + (info.size / 1048576).toFixed(1) + ' MB packed, ' +
    (info.unpackedSize / 1048576).toFixed(1) + ' MB unpacked, ' + info.entryCount + ' files');
  return info;
}

for (const [system, program] of Object.entries(programs)) {
  const spec = SYSTEMS[system];
  const name = MAIN + '-' + system;
  const dir = path.join(opts.out, 'blood-browser-' + system);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(path.join(dir, 'bin'), { recursive: true });
  const bin = spec.os === 'win32' ? 'bin/blood-browser.exe' : 'bin/blood-browser';
  fs.writeFileSync(path.join(dir, bin), program.data, { mode: 0o755 });
  fs.chmodSync(path.join(dir, bin), 0o755);
  fs.copyFileSync(path.join(root, 'LICENSE'), path.join(dir, 'LICENSE'));
  fs.writeFileSync(path.join(dir, 'NOTICES.txt'), notices());
  fs.writeFileSync(path.join(dir, 'README.md'),
    '# ' + name + '\n\nThe Blood Browser program for ' + spec.label + '.\n\n' +
    'Install [' + MAIN + '](https://www.npmjs.com/package/' + MAIN + ') instead: it picks this package on this system.\n\n' +
    'SHA-256 of `' + bin + '`: `' + program.sha256 + '`\n');
  const manifest = {
    name,
    version,
    description: 'The Blood Browser program for ' + spec.label + '. Install ' + MAIN + '.',
    license: 'MIT',
    homepage: 'https://bloodbrowser.context.dev',
    repository,
    publishConfig: { access: 'public' },
    os: [spec.os],
    cpu: [spec.cpu],
    ...(spec.libc ? { libc: [spec.libc] } : {}),
    files: [bin, 'NOTICES.txt'],
    preferUnplugged: true,
  };
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify(manifest, null, 2) + '\n');
  sums.push(program.sha256 + '  blood-browser-' + system + '/' + bin);
  pack(dir);
}

// The launcher, which depends on exactly this version of each program.
const launcher = path.join(opts.out, 'blood-browser');
fs.rmSync(launcher, { recursive: true, force: true });
fs.mkdirSync(launcher);
const template = JSON.parse(fs.readFileSync(path.join(here, 'blood-browser/package.json'), 'utf8'));
template.version = version;
template.optionalDependencies = Object.fromEntries(Object.keys(programs).sort().map((s) => [MAIN + '-' + s, version]));
delete template.repository.directory;
template.files = ['launcher.cjs'];
fs.writeFileSync(path.join(launcher, 'package.json'), JSON.stringify(template, null, 2) + '\n');
fs.copyFileSync(path.join(here, 'blood-browser/launcher.cjs'), path.join(launcher, 'launcher.cjs'));
fs.chmodSync(path.join(launcher, 'launcher.cjs'), 0o755);
fs.copyFileSync(path.join(here, 'blood-browser/README.md'), path.join(launcher, 'README.md'));
fs.copyFileSync(path.join(root, 'LICENSE'), path.join(launcher, 'LICENSE'));
pack(launcher);

fs.writeFileSync(path.join(opts.out, 'SHA256SUMS'), sums.join('\n') + '\n');
if (!opts.noDryRun) {
  for (const tarball of tarballs) {
    // A dry run checks the manifest and the files; it uploads nothing and needs no login.
    npm(['publish', '--dry-run', '--access', 'public', '--tag', 'latest', tarball], undefined, ['ignore', 'ignore', 'pipe']);
  }
  console.log('npm publish --dry-run: ' + tarballs.length + ' packages pass');
}
if (missing.length) console.log('INCOMPLETE, do not publish: no program for ' + missing.join(', '));
console.log('Version ' + version + ' in ' + opts.out);
