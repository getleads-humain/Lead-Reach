#!/usr/bin/env node
// End-to-end check of the built program: a page over HTTP (through a redirect, with a stylesheet and
// an image) and the same page from disk, as Markdown, HTML and a screenshot. With --js, also a page
// whose content exists only after its script has run.
// usage: node tests/smoke/smoke.mjs path/to/blood-browser [--js]
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { decode } from '../lab/png.mjs';
import { depth } from './depth.mjs';

const bin = path.resolve(process.argv[2] ?? 'out/blood-browser');
const PAGE = `<!doctype html><html><head><meta charset=utf-8><title>Smoke</title><link rel=stylesheet href="s/style.css"></head>
<body><h1>Hello, smoke</h1><p>One <b>bold</b> word and <a href="next?a=1">a link</a>.</p>
<p class="gone">You should not see this</p><div id="box"></div><ul><li>first</li><li>second</li></ul></body></html>`;
const CSS = `body{margin:0;font:16px Arial;background:#fff}h1{margin:10px;font-size:32px;color:#000}
.gone{display:none}#box{position:absolute;left:300px;top:200px;width:100px;height:50px;background:rgb(12,120,240)}`;
const JS = `<!doctype html><title>Before</title><div id=app>loading</div><script>
const items = [3, 1, 2].sort().map(n => \`<li>item \${n * 2}</li>\`);
document.title = 'After';
Promise.resolve().then(() => { document.getElementById('app').innerHTML = '<h2>Scripted</h2><ul>' + items.join('') + '</ul>'; });
setTimeout(() => { document.body.appendChild(document.createElement('p')).textContent = 'from a timer'; }, 20);
</script>`;

// Styles that a preload's load event applies: they don't delay load, but a picture without them is wrong.
const HANDLER = `onload="this.onload=null;this.rel='stylesheet'"`, LATE = [
  `<!doctype html><link rel=preload as=style href=/slow.css ${HANDLER}><p>x`,
  `<!doctype html><link rel=preload as=style href=/slow.css><link rel=preload as=style href=/slow.css ${HANDLER}><p>x`,
  `<!doctype html><script>onload=()=>{const l=document.createElement('link');l.rel='preload';l.as='style';l.href='/slow.css';l.onload=()=>{l.rel='stylesheet'};document.head.append(l)}</script><p>x`];
// Scripts in UTF-8 on a page that isn't, and a script that an observer switches off before it runs.
const KINDS = Buffer.from(`<!doctype html><meta charset=windows-1250><script src=/u.js?1 charset=utf-8></script><script src=/u.js?2></script><script src=/u.js?3 charset=nonsense></script>
<script>new MutationObserver((l) => l.forEach((m) => m.addedNodes.forEach((n) => { if (n.id === 'off') n.type = 'text/later'; }))).observe(document, { childList: true, subtree: true })</script>
<script id=off>r.push('ran')</script><script>r.push('end')</script>`, 'latin1');
const server = http.createServer((req, res) => {
  const send = (code, type, body, more = {}) => { res.writeHead(code, { 'content-type': type, ...more }); res.end(body); };
  if (req.url === '/start') send(302, 'text/plain', '', { location: '/dir/page.html' });
  else if (req.url === '/dir/page.html') send(200, 'text/html; charset=utf-8', PAGE);
  else if (req.url === '/dir/s/style.css') send(200, 'text/css', CSS);
  else if (req.url === '/js') send(200, 'text/html', JS);
  else if (req.url === '/text') send(200, 'text/markdown', 'word '.repeat(600), { 'content-security-policy': "default-src 'none'" });
  else if (req.url === '/kinds') send(200, 'text/html', KINDS);
  else if (req.url.startsWith('/u.js')) send(200, 'text/javascript', 'window.r=(window.r||[]).concat("\u0161".length)');
  else if (req.url.startsWith('/late')) send(200, 'text/html', LATE[req.url.slice(5)]);
  else if (req.url === '/hung') send(200, 'text/html', `<!doctype html><script src=/never.js></script><h1>Content</h1><script>document.body.append('ran')</script><p>end</p>`);
  else if (req.url === '/never.js') setTimeout(() => send(200, 'text/javascript', ''), 15000).unref();
  else if (req.url === '/slow.css') setTimeout(() => send(200, 'text/css', 'body{background:rgb(1,2,3)}'), 400);
  else send(404, 'text/plain', 'no');
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'smoke-'));
fs.mkdirSync(path.join(dir, 's'));
fs.writeFileSync(path.join(dir, 'page.html'), PAGE);
fs.writeFileSync(path.join(dir, 's/style.css'), CSS);

const run = (...args) => new Promise((resolve) => {
  const p = spawn(bin, args, { timeout: 20000 }), out = [], err = [];
  p.stdout.on('data', (d) => out.push(d)); p.stderr.on('data', (d) => err.push(d));
  p.on('close', (code, signal) => resolve({ code, signal, out: Buffer.concat(out), err: Buffer.concat(err).toString() }));
});
let pass = 0, fail = 0;
const check = (name, ok, detail = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `  ${String(detail).slice(0, 600)}`}`); };

async function page(kind, url, linkBase) {
  const md = await run('markdown', url), t = md.out.toString();
  check(`${kind}: markdown exits 0`, md.code === 0, md.err || md.signal);
  check(`${kind}: heading`, /^# Hello, smoke$/m.test(t), t);
  check(`${kind}: emphasis and absolute link`, t.includes(`One **bold** word and [a link](${linkBase}next?a=1).`), t);
  check(`${kind}: hidden text left out`, md.code === 0 && !t.includes('should not see'), t);
  check(`${kind}: list`, /^[-*] first\n[-*] second/m.test(t), t);
  const html = await run('html', url);
  check(`${kind}: html`, html.code === 0 && html.out.toString().includes('<div id="box"></div>'), html.err);
  const shot = await run('screenshot', url, '--viewport', '640x480');
  check(`${kind}: screenshot exits 0`, shot.code === 0, shot.err || shot.signal);
  try {
    const img = decode(shot.out), at = (x, y) => [...img.data.subarray((y * img.w + x) * 4, (y * img.w + x) * 4 + 4)].join();
    check(`${kind}: size`, img.w === 640 && img.h === 480, `${img.w}x${img.h}`);
    check(`${kind}: box inside`, at(300, 200) === '12,120,240,255' && at(399, 249) === '12,120,240,255', `${at(300, 200)} ${at(399, 249)}`);
    check(`${kind}: box edges`, at(299, 225) === '255,255,255,255' && at(400, 225) === '255,255,255,255' && at(350, 250) === '255,255,255,255');
    let dark = 0;
    for (let y = 10; y < 47; y++) for (let x = 10; x < 250; x++) if (img.data[(y * img.w + x) * 4] < 64) dark++;
    check(`${kind}: heading has ink`, dark > 400 && dark < 4000, dark);
  } catch (e) { check(`${kind}: PNG decodes`, false, e); }
}
const file = pathToFileURL(path.join(dir, 'page.html'));
await Promise.all([page('http', `${base}/start`, `${base}/dir/`), page('file', file.href, new URL('.', file).href)]);
const fixture = `<!doctype html><title>A &amp; B</title><meta name=description content=Example>
  <nav><a href="/other">skip</a></nav><main><h1>Story</h1>
  <p>This is a complete sentence in the first paragraph of the article. It has a <a href="/go">destination</a>.</p>
  <p>More details belong here. Here is another sentence, followed by some tabular data.</p>
  <table><tr><th>Item<th>Cost<tr><td>Book<td>12</table></main>`;
for (const [command, options, ok] of [
  ['text', [], s => s.includes('destination.') && !s.includes('<a')],
  ['links', ['--selector','main'], s => JSON.parse(s).length === 1 && JSON.parse(s)[0].url === base+'/go'],
  ['metadata', [], s => JSON.parse(s).title === 'A & B' && JSON.parse(s).description === 'Example'],
  ['extract', ['--selector','main','--spec','{"label":"a","cost":{"selector":"td:last-child","type":"number"}}'],
    s => JSON.parse(s).label === 'destination' && JSON.parse(s).cost === 12],
  ['tables', [], s => JSON.stringify(JSON.parse(s)) === '[[["Item","Cost"],["Book","12"]]]'],
  ['tables', ['--format','csv'], s => s.trim() === 'Item,Cost\r\nBook,12'],
  ['markdown', ['--main-only'], s => s.includes('# Story') && !s.includes('skip')],
  ['text', ['--selector','h1'], s => s.trim() === 'Story'],
  ['markdown', ['--selector','h1'], s => s.trim() === '# Story'],
]) {
  const r = await run(command, base, '--html', fixture, ...options);
  let good = false;
  try { good = r.code === 0 && ok(r.out.toString()); } catch {}
  check([command,...options].join(' '), good, r.err || r.out);
}
const pdf = path.join(dir, 'chrome.pdf'), agents = [];
server.on('request', (req) => agents.push(req.headers['user-agent']));
const chrome = ['--headless', '--user-agent=Smoke/1', '--proxy-server=http://127.0.0.1:1', `--print-to-pdf=${pdf}`, `${base}/dir/page.html`];
const proxied = await run('--proxy-bypass-list=<-loopback>', ...chrome), leaked = agents.length || fs.existsSync(pdf);
const direct = await run(...chrome);
check("Chrome's PDF command line keeps its network flags", proxied.code === 4 && !leaked && direct.code === 0 && fs.existsSync(pdf) && agents[0] === 'Smoke/1', `${proxied.code} ${direct.code} ${agents} ${proxied.err} ${direct.err}`);
const missing = await run('markdown', `${base}/nowhere`), refused = await run('markdown', 'http://127.0.0.1:1/');
check('a 404 page still renders', missing.code === 0 && /^no$/m.test(missing.out.toString()), missing.out + missing.err);
check('a refused connection is an error', refused.code > 0 && refused.err.length > 0, refused.code);
if (process.argv.includes('--js')) {
  const t = (await run('markdown', `${base}/js`)).out.toString();
  check('js: innerHTML from a promise', /^## Scripted$/m.test(t) && t.includes('item 2') && !t.includes('loading'), t);
  check('js: timer before networkidle', (await run('markdown', `${base}/js`, '--wait-until', 'networkidle')).out.toString().includes('from a timer'));
  const v = await run('eval', `${base}/js`, '--script', 'document.title + document.querySelectorAll("li").length');
  check('js: eval', v.out.toString().trim() === '"After3"', v.out + v.err);
  const leaf = await run('eval', `${base}/js`, '--script', `let add=(a,b)=>a+b, sub=(a,b)=>a-b; [add(2,3),sub(2,3),add(2147483647,1),sub(-2147483648,1),add(1.5,2),add('x',2),[1,2147483647,1.5,'x'].map(x=>x+1).join(','),[-2147483648,1].map(x=>x-1).join(',')].join('|')`);
  check('js: numeric leaf add/sub, overflow, doubles and fallback', leaf.out.toString().trim() === '"5|-1|2147483648|-2147483649|3.5|x2|2,2147483648,2.5,x1|-2147483649,0"', leaf.out + leaf.err);
  const long = '<p id=p></p><script>for(let i=0;i<200;i++)alert("x");p.innerHTML="<span>1</span> ".repeat(100000);p.offsetHeight</script>';
  const note = 'blood-browser: page 1: the page is too large to lay out: the end of it was left out';
  const cut = await run('eval', '--html', long, '--script', 'p.children.length'), read = await run('text', '--html', long);
  check('js: eval warns once on stderr about a cut page even after 200 alerts', cut.code === 0 && cut.out.toString().trim() === '100000' && cut.err.split(note).length === 2, cut.out + cut.err);
  check('js: text has all of that page and no warning', read.code === 0 && read.out.toString().trim().split(/\s+/).length === 100000 && !read.err.includes('too large'), read.err);
  const h = (await run('text', `${base}/hung`, '--timeout-ms', '1500')).out.toString();
check('js: a text page wraps its lines whatever policy came with it', (await run('eval', `${base}/text`, '--script', 'getComputedStyle(document.querySelector("pre")).whiteSpace+(document.documentElement.scrollWidth<=innerWidth)')).out.toString().trim() === '"pre-wraptrue"');
  check('js: the character set of a script, and one that an observer switches off', (await run('eval', `${base}/kinds`, '--script', 'r.join()')).out.toString().trim() === '"1,2,2,end"');
    check('js: when time is up the rest of the document is still read, without its scripts', h.includes('Content') && h.includes('end') && !h.includes('ran'), h);
  for (let i = 0; i < LATE.length; i++) {
    const r = await run('eval', `${base}/late${i}`, '--script', 'getComputedStyle(document.body).backgroundColor');
    check(`js: a style applied by its preload's load event, ${i + 1}`, r.out.toString().trim() === '"rgb(1, 2, 3)"', r.out + r.err);
  }
}
// The agent and saved scripts have a loop of their own around the page.
if (process.platform === 'win32') {
  for (const command of ['agent', 'run', 'serve', 'mcp']) {
    const r = await run(command);
    check(`Windows: ${command} reports the Windows limitation`, r.code === 2 && r.err.includes('not available'), r.err);
  }
} else {
  const agent = await run('agent', '--no-llm', '--allow-private-networks', '--url', `${base}/start`, '--task', '/extract {"first":"li"}');
  check('agent: a command without a model', agent.code === 0 && agent.out.toString().trim() === '{"first":"first"}', agent.out + agent.err);
  fs.writeFileSync(`${dir}/saved.js`, `await page.goto(${JSON.stringify(`${base}/start`)}); return page.extract({ first: 'li' });`);
  const saved = await run('run', `${dir}/saved.js`, '--allow-private-networks');
  check('run: a saved script', saved.code === 0 && saved.out.toString().trim() === '{"first":"first"}', saved.out + saved.err);
}
await depth(bin, check);
server.close(); fs.rmSync(dir, { recursive: true });
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
