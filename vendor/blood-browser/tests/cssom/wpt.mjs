// Local, static testharness pages only. Use with WPT 38815ba2:
// node tests/cssom/wpt.mjs --bin /path/to/blood-browser [--typed] [--only substring] [--out results.json]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { serve, file } from '../lab/server.mjs';

function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  return i < 0 ? fallback : process.argv[i + 1];
}
const root = fs.realpathSync(arg('root', path.join(os.homedir(), '.cache/bb-lab/wpt')));
const typed = process.argv.includes('--typed');
const dirs = typed ? ['css/css-typed-om'] : [
  'css/cssom', 'css/cssom-view', 'css/css-transitions', 'css/css-animations',
  'css/geometry', 'resize-observer', 'intersection-observer', 'web-animations',
];
const only = arg('only', ''), limit = Number(arg('limit', 5000)), jobs = Number(arg('jobs', 8));
const bin = arg('bin', 'blood-browser');
function* walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isFile()) yield f;
    else if (e.isDirectory() && !/^(support|resources|crashtests|reference|tools)$/.test(e.name)) yield* walk(f);
  }
}
let skipped = 0;
const tests = [];
for (const dir of dirs) for (const f of [...walk(path.join(root, dir))].sort()) {
  const id = path.relative(root, f);
  if (!id.includes(only)) continue;
  if (typed && /\.any\.js$/.test(id)) {
    tests.push({id: id.replace(/\.js$/, '.html'), dir});
    continue;
  }
  if (!id.endsWith('.html') || /(-manual|-print|-crash|-ref\d*|\.https|\.sub)\b/.test(id)) continue;
  const s = fs.readFileSync(f, 'utf8');
  if (!s.includes('/resources/testharness.js')) continue;
  if (/testdriver|\.sub\.|\.py\b|\{\{hosts/.test(s)) { skipped++; continue; }
  tests.push({id, dir});
}
if (!tests.length) throw Error('No matching tests');

const report = `
;add_completion_callback(function(t,s) {
  window.__r = JSON.stringify({s:s.status,m:s.message,k:s.stack,
    t:t.map(function(x){return [x.name,x.status,x.message,x.stack]})});
});`;
function mount(req, res, url) {
  const f = path.join(root, decodeURIComponent(url.pathname));
  if (!f.startsWith(root + path.sep)) return false;
  const js = f.replace(/\.any\.html$/, '.any.js');
  if (typed && js !== f && !fs.existsSync(f) && fs.existsSync(js)) {
    const deps = [...fs.readFileSync(js, 'utf8').matchAll(/^\/\/ META: script=(.*)$/mg)]
      .map(m => '<script src="' + m[1] + '"></script>').join('');
    res.setHeader('content-type', 'text/html');
    res.end('<!doctype html><meta charset=utf-8><script src=/resources/testharness.js></script>' +
      '<script src=/resources/testharnessreport.js></script>' + deps +
      '<div id=log></div><script src="' + path.basename(js) + '"></script>');
  } else if (url.pathname === '/resources/testharness.js' || url.pathname === '/resources/testharnessreport.js') {
    res.setHeader('content-type', 'text/javascript');
    res.end(f.endsWith('testharness.js') ? fs.readFileSync(f, 'utf8') + report : '');
  } else if (!file(res, f)) {
    res.writeHead(404);
    res.end();
  }
  return true;
}

const srv = await serve({mounts: [mount]});
function run(t) {
  return new Promise((ok, reject) => {
    const child = spawn(bin, ['eval', '--timeout', String(limit), '--settle-ms', String(limit),
      '--width', '800', '--height', '600', '--wait-function', 'window.__r', '--script', 'window.__r', srv.origin + '/' + t.id]);
    let out = '', err = '';
    child.stdout.on('data', x => out += x);
    child.stderr.on('data', x => err += x);
    const timer = setTimeout(() => child.kill('SIGKILL'), limit + 2000);
    child.on('error', reject);
    child.on('close', (code, sig) => {
      clearTimeout(timer);
      try {
        const r = JSON.parse(out);
        t.r = typeof r === 'string' ? JSON.parse(r) : r;
      } catch {
        t.err = (sig || code) + ' ' + err.trim().slice(0, 400);
      }
      ok();
    });
  });
}
const start = Date.now();
let at = 0;
try {
  await Promise.all(Array.from({length: jobs}, async () => {
    while (at < tests.length) await run(tests[at++]);
  }));
} finally {
  await srv.close();
}
const sum = {};
for (const t of tests) {
  const s = sum[t.dir] ??= {files:0, ok:0, sub:0, pass:0, noresult:0};
  s.files++;
  if (!Array.isArray(t.r?.t)) { s.noresult++; continue; }
  const p = t.r.t.filter(x => x[1] === 0).length;
  s.sub += t.r.t.length;
  s.pass += p;
  if (t.r.s === 0 && p === t.r.t.length && p) s.ok++;
}
console.table(sum);
console.log(tests.length, 'files,', skipped, 'need testdriver or wptserve,', (Date.now() - start) / 1000, 's');
if (arg('out')) fs.writeFileSync(arg('out'), JSON.stringify(tests));
