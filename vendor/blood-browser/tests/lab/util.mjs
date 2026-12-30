// Small things every lab script needs: arguments, shards, a work pool, hashes and places on disk.
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const LAB = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(LAB, '../..');
/** Everything big or third-party lives here, outside the repository. */
export const HOME = process.env.BB_LAB || path.join(os.homedir(), '.cache/bb-lab');
export const at = (...p) => path.join(HOME, ...p);

/** `--name value`, `--name=value`, `--flag`, and the rest in `_`. `flags` never take a value. */
export function args(argv = process.argv.slice(2), flags = []) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { o._.push(a); continue; }
    const eq = a.indexOf('=');
    if (eq > 0) o[a.slice(2, eq)] = a.slice(eq + 1);
    else if (flags.includes(a.slice(2)) || i + 1 >= argv.length || argv[i + 1].startsWith('--')) o[a.slice(2)] = true;
    else o[a.slice(2)] = argv[++i];
  }
  return o;
}

export const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

/** `--shard i/n` with i from 1. An item's shard depends on its id alone, so adding pages moves nothing. */
export function shard(items, spec, id = (x) => x.id) {
  if (!spec) return items;
  const m = /^(\d+)\/(\d+)$/.exec(spec);
  if (!m || +m[1] < 1 || +m[1] > +m[2]) throw new Error(`bad --shard ${spec}: want i/n with 1 <= i <= n`);
  return items.filter((x) => parseInt(sha(id(x)).slice(0, 8), 16) % +m[2] === +m[1] - 1);
}

export async function pool(items, n, work) {
  if (!Number.isInteger(n) || n < 1) throw Error('jobs must be a positive integer');
  let next = 0, failure;
  // Stop scheduling on the first error, but drain active slots before callers clean up.
  await Promise.all(Array.from({ length: Math.max(1, Math.min(n, items.length)) }, async (_, slot) => {
    while (!failure && next < items.length) {
      const i = next++;
      try { await work(items[i], i, slot); }
      catch (error) { failure ??= { error }; }
    }
  }));
  if (failure) throw failure.error;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** A JavaScript expression literal with no raw data embedded in source text. */
export const jsLiteral = (value) => `JSON.parse(decodeURIComponent(${JSON.stringify(encodeURIComponent(JSON.stringify(value)))}))`;
/** Match documented test filters without evaluating user-provided regular expressions.
 * Supports the default `.*`, literal text, `^`/`$` anchors, and literal `|`
 * alternatives. Regex metacharacters are treated literally. */
export const filterRegex = (source, name = 'filter') => {
  if (typeof source !== 'string' || source.length > 256) throw Error(`${name} must be a filter of at most 256 characters`);
  if (source === '.*') return { test: () => true };
  const choices = source.split('|').map(part => {
    const start = part.startsWith('^'), end = part.endsWith('$');
    const text = part.slice(start ? 1 : 0, end ? -1 : undefined);
    if (!text) throw Error(`invalid ${name} filter`);
    return { text, start, end };
  });
  return { test: value => choices.some(({text,start,end}) =>
    start && end ? value === text : start ? value.startsWith(text) : end ? value.endsWith(text) : value.includes(text)) };
};
/** The trusted, static selector from the paired-trials documentation. */
const PAIRED = /^(gen\/site-[^/]+\/0-|gen\/(text\/font-liberation-sans-13|cascade\/rules-0|grid\/columns-1fr-1fr-1fr-n5|image\/format-photo1-jpg|flex\/justify-flex-start-row|color\/rebeccapurple|svg\/shapes|table\/collapse-auto-auto|form\/input-text|i18n\/en-article|huge\/(paragraphs-20000|inline-elements|table-10000|log-page))$)/;
/** `@paired` selects the documented trusted regex; ordinary filters use the restricted literal grammar. */
export const pairedSelection = (source, name = 'filter') =>
  source === '@paired' ? PAIRED : filterRegex(source, name);
export const mkdir = (d) => { fs.mkdirSync(d, { recursive: true }); return d; };
export const readJson = (f, dflt) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { if (dflt !== undefined) return dflt; throw e; } };
export function writeFile(f, d) { mkdir(path.dirname(f)); const t = `${f}.${process.pid}.tmp`; fs.writeFileSync(t, d); fs.renameSync(t, f); }
export const writeJson = (f, o) => writeFile(f, JSON.stringify(o, null, 1) + '\n');
export const commit = () => { try { return execFileSync('git', ['-C', REPO, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { return 'unknown'; } };
export const cores = os.availableParallelism();
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const quantile = (xs, q) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

/** Collect a detached child with a hard process-group timeout. */
export function collect(child, { timeout = 30000, cap = 32 << 20, input, children } = {}) {
  return new Promise(resolve => {
    if (children instanceof Set && child.pid) children.add(child);
    const out = [], err = []; let no = 0, ne = 0, timedOut = false, done = false;
    const kill = () => { try { if (child.pid) process.kill(-child.pid, 'SIGKILL'); } catch {} };
    const timer = setTimeout(() => { timedOut = true; kill(); }, timeout);
    child.stdout.on('data', d => { if (no < cap) out.push(d.subarray(0, cap - no)); no += d.length; });
    child.stderr.on('data', d => { if (ne < cap) err.push(d.subarray(0, cap - ne)); ne += d.length; });
    if (input !== undefined) { child.stdin.on('error', () => {}); child.stdin.end(input); }
    const end = (code, signal, error) => {
      if (done) return; done = true; clearTimeout(timer); children?.delete(child);
      resolve({code, signal, error, timedOut, stdout:Buffer.concat(out), stderr:Buffer.concat(err).toString('utf8')});
    };
    child.on('error', error => end(null, null, String(error)));
    child.on('close', (code, signal) => end(code, signal));
  });
}
/** Runs a shell-free program with a hard time limit. */
export function run(cmd, argv, options = {}) {
  if (typeof cmd !== 'string' || !cmd || !Array.isArray(argv)) throw Error('invalid command');
  const t0 = performance.now();
  const child = spawn(cmd, argv, {detached:true, env:options.env ? {...process.env,...options.env} : process.env,
    cwd:options.cwd, shell:false, stdio:[options.input === undefined ? 'ignore' : 'pipe','pipe','pipe']});
  return collect(child, options).then(result => ({...result, ms:performance.now()-t0}));
}

/** A hash of the installed fonts: the same page looks different when they change. */
export function fontHash() {
  try { return sha(execFileSync('fc-list', ['--format', '%{file}|%{fullname}\n'], { encoding: 'utf8' }).split('\n').sort().join('\n')).slice(0, 12); } catch { return 'nofonts'; }
}

/**
 * A port nobody listens on, for programs that can't pick one themselves. Below the range the
 * system hands to outgoing connections, which could otherwise take it before the program does.
 */
export async function freePort() {
  for (let i = 0; i < 200; i++) {
    const port = 10000 + crypto.randomInt(22000);
    if (await new Promise((ok) => { const s = net.createServer(); s.once('error', () => ok(false)); s.listen(port, () => s.close(() => ok(true))); })) return port;
  }
  throw Error('no free port');
}

/** Runs `work` while no other process holds the lock `name`: shards on one machine share its caches. */
export async function exclusive(name, work) {
  const f = path.join(mkdir(at('locks')), name);
  for (;;) {
    try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); break; } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      let owner = 0; try { owner = +fs.readFileSync(f, 'utf8'); } catch {}
      // Left behind by a process that was killed.
      if (owner) try { process.kill(owner, 0); } catch { fs.rmSync(f, { force: true }); continue; }
      await sleep(200);
    }
  }
  try { return await work(); } finally { fs.rmSync(f, { force: true }); }
}
