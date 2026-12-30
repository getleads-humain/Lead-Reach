// Runs the landing page's examples against the real browser.
//   node tests/samples.mjs --bin PATH [--python PATH]
// Playwright and Puppeteer come from `npm ci` in tests/cdp, Selenium from --python's environment
// (python3 -m venv DIR && DIR/bin/pip install selenium==4.36.0; default: python3).
// The MCP example needs the real `claude` and `codex` commands, and registers in homes of its own: no account, no
// model, and nothing in yours. A browser without the `mcp` command skips it, and the page keeps its tab hidden.
// Writes examples/passed.json: only examples that ran and gave the right answer appear on the page.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as tcp } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(here, '../examples');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const bin = path.resolve(arg('bin', process.env.BB_BIN ?? '../../out/blood-browser'));
if (!existsSync(bin)) { console.error(`No browser at ${bin}. Pass --bin PATH.`); process.exit(2); }

// Stands in for example.com, and has what that page has: a title, paragraphs and a link, but no heading. When the
// real one lost its <h1> in 2026, examples that read it still passed here and failed for everyone else.
const page = '<!doctype html><title>Example Domain</title><p>loading</p><p><a href="/more">Learn more</a></p><script>document.querySelector("p").textContent="This domain is for use in documentation examples"</script>';
const site = createServer((_, res) => res.setHeader('content-type', 'text/html').end(page));
await new Promise((ok) => site.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${site.address().port}`;
const freePort = () => new Promise((ok) => { const s = tcp().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });

function run(cmd, args, cwd, extra = {}) {
  return new Promise((ok) => {
    let out = '';
    const p = spawn(cmd, args, { cwd, env: { ...process.env, PATH: `${cwd}:${process.env.PATH}`, ...extra }, stdio: ['ignore', 'pipe', 'pipe'] });
    const timer = setTimeout(() => p.kill('SIGKILL'), 20000);
    p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => { clearTimeout(timer); ok({ code, out }); });
  });
}
async function example(id, file) {
  const code = readFileSync(path.join(dir, file), 'utf8').trim();
  const cwd = mkdtempSync(path.join(tmpdir(), 'sample-'));
  symlinkSync(bin, path.join(cwd, 'blood-browser'));
  const modules = path.join(here, '../../../tests/cdp/node_modules');
  if (existsSync(modules)) symlinkSync(modules, path.join(cwd, 'node_modules'));
  const port = await freePort();
  // The build under test stands in for the published npm package, which packaging/npm/test covers.
  const local = code.replaceAll('npx -y @context-dot-dev/blood-browser', 'blood-browser').replace(/^npm install -g .*$/m, '');
  writeFileSync(path.join(cwd, file), local.replaceAll('https://example.com', url).replaceAll('example.com', new URL(url).host).replaceAll('9222', port));
  let server;
  const start = /^(?:#|\/\/) First: blood-browser (serve .*)$/m.exec(code);
  if (start) {
    server = spawn(bin, [...start[1].split(' '), '--port', String(port)], { cwd, stdio: 'ignore' });
    for (let i = 0; i < 100; i++) { try { await fetch(`http://127.0.0.1:${port}/status`); break; } catch { await new Promise((r) => setTimeout(r, 50)); } }
  }
  const r = await run({ sh: 'bash', mjs: 'node', py: arg('python', 'python3') }[file.split('.').pop()], [file], cwd);
  server?.kill();
  const picture = path.join(cwd, 'page.png');
  const good = r.code === 0 && r.out.includes('Example Domain') && existsSync(picture) && statSync(picture).size > 100;
  console.log(`${good ? 'pass' : 'FAIL'} ${id}${good ? '' : `\n${r.out.slice(0, 1500)}`}`);
  return good ? [id, code] : null;
}
/** Calls tools over standard input and output, as an MCP client does. */
async function tools(cmd, args, cwd, calls) {
  const p = spawn(cmd, args, { cwd, stdio: ['pipe', 'pipe', 'ignore'] }), waiting = new Map();
  const timer = setTimeout(() => p.kill('SIGKILL'), 20000);
  let text = '', id = 0;
  p.stdout.on('data', (d) => {
    text += d;
    for (let i; (i = text.indexOf('\n')) >= 0; text = text.slice(i + 1)) { const m = JSON.parse(text.slice(0, i)); waiting.get(m.id)?.ok(m); waiting.delete(m.id); }
  });
  p.on('close', () => { for (const w of waiting.values()) w.no(Error('the server closed')); });
  const send = (method, params) => new Promise((ok, no) => { waiting.set(++id, { ok, no }); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
  try {
    await send('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'samples', version: '1' } });
    p.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
    const out = [];
    for (const [name, args] of calls) { const m = await send('tools/call', { name, arguments: args }); if (m.error || m.result.isError) throw Error(JSON.stringify(m).slice(0, 500)); out.push(m.result.content); }
    return out;
  } finally { clearTimeout(timer); p.stdin.end(); p.kill(); }
}
/** Registers the browser with both clients as the page says, then reads a page through the command Claude Code kept. */
async function mcp(id, file) {
  const code = readFileSync(path.join(dir, file), 'utf8').trim();
  if (!/mcp/.test(spawnSync(bin, ['help'], { encoding: 'utf8' }).stdout)) { console.log(`skip ${id}: this browser has no mcp command`); return null; }
  const cwd = mkdtempSync(path.join(tmpdir(), 'sample-')), home = path.join(cwd, 'home');
  mkdirSync(home);
  symlinkSync(bin, path.join(cwd, 'blood-browser'));
  writeFileSync(path.join(cwd, file), code);
  const env = { HOME: home, CLAUDE_CONFIG_DIR: home, CODEX_HOME: home, ANTHROPIC_API_KEY: '', CLAUDE_CODE_OAUTH_TOKEN: '', OPENAI_API_KEY: '' };
  try {
    const r = await run('bash', ['-e', file], cwd, env);
    if (r.code) throw Error(r.out);
    const [seen, kept] = await Promise.all([run('claude', ['mcp', 'get', 'blood-browser'], cwd, env), run('codex', ['mcp', 'get', 'blood-browser', '--json'], cwd, env)]);
    if (!/Connected/.test(seen.out)) throw Error('Claude Code did not connect:\n' + seen.out);
    const server = Object.values(JSON.parse(readFileSync(path.join(home, '.claude.json'), 'utf8')).projects).map((p) => p.mcpServers?.['blood-browser']).find(Boolean);
    const codex = JSON.parse(kept.out.slice(kept.out.indexOf('{'))).transport;
    if (codex.command !== server.command || codex.args.join() !== server.args.join()) throw Error('Codex kept another command: ' + kept.out);
    // The page here is on this machine, which the browser refuses unless it's told that's fine.
    const [, tree, shot] = await tools(server.command, [...server.args, '--allow-private-networks'], cwd, [['goto', { url }], ['tree', {}], ['screenshot', {}]]);
    if (!tree.some((c) => c.text?.includes('documentation examples'))) throw Error('no text: ' + JSON.stringify(tree).slice(0, 500));
    if (!shot.some((c) => c.type === 'image' && c.data.length > 100)) throw Error('no picture');
    console.log(`pass ${id}`);
    return [id, code];
  } catch (e) { console.log(`FAIL ${id}\n${e.message.slice(0, 1500)}`); return undefined; }
}
const files = { cli: 'cli.sh', playwright: 'playwright.mjs', puppeteer: 'puppeteer.mjs', selenium: 'selenium-page.py' };
// Null: skipped or failed. A skipped example hides its tab without failing the run.
let skipped = 0;
const done = (await Promise.all([...Object.entries(files).map(([id, f]) => example(id, f)), mcp('mcp', 'mcp.sh').then((r) => { if (r === null) skipped = 1; return r; })])).filter((r, i, all) => i < all.length - 1 || !skipped);
site.close();
writeFileSync(path.join(dir, 'passed.json'), JSON.stringify(Object.fromEntries(done.filter(Boolean)), null, 2) + '\n');
console.log(`${done.filter(Boolean).length}/${done.length} on ${spawnSync(bin, ['version'], { encoding: 'utf8' }).stdout.trim()}`);
process.exit(done.every(Boolean) ? 0 : 1);
