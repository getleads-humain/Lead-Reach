// No page may bring the process down by recursion. Scripts that call themselves through natives use the machine's own
// stack, so the program stops them at a depth (NATIVE_DEPTH in pkg/app/render.blood) with a RangeError. Here a page
// recurses through every kind of native there is, and at the deepest point calls what needs much stack itself (layout,
// parsers, serializers). That runs in each way the program takes pages, with three quarters of the usual stack, so that
// what passes has room to spare: threads get their stack by the same limit.
// usage: node tests/smoke/depth.mjs path/to/blood-browser [stack in kB]
import fs from 'node:fs'; import os from 'node:os'; import http from 'node:http'; import net from 'node:net'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';

export const DEEP = `<!doctype html><title>deep</title><style>.a:has(.b) i{color:red}div{display:flow-root}</style><body><iframe id=fr></iframe><div id=box></div><script>
var out = [], nest = '<div class=a>'.repeat(300) + '<i class=b>x</i>', data = '[' .repeat(400) + ']'.repeat(400), sum = '(1+'.repeat(300) + '1' + ')'.repeat(300);
// What the deepest one calls. Each may run out of room in turn, which it has to say with an exception.
var heavy = [() => { box.innerHTML = nest; box.offsetHeight }, () => getComputedStyle(box.querySelector('i')).color, () => JSON.parse(data), () => JSON.stringify(JSON.parse(data)),
  () => (0, eval)(sum), () => new Function('return ' + sum)(), () => structuredClone(JSON.parse(data)), () => box.cloneNode(true).innerHTML.length, () => box.innerText,
  () => /^(?:(a|b)*?c|(?:a|b)*)$/.exec('ab'.repeat(2000)), () => 'x'.repeat(5000).replace(/(x)(x)?/g, (m) => m), () => new DOMParser().parseFromString(nest, 'text/html').body.innerHTML.length,
  () => new XMLSerializer().serializeToString(box), () => JSON.parse(data).toString(), () => JSON.parse(data).flat(Infinity), () => document.querySelectorAll('.a:has(.b) > .a i').length, () => { throw new Error('x') }];
function run(name, make) {
  var n = 0, bottom = false, f, deep = function () { n++; try { return f.apply(null, arguments) } catch (e) { if (!bottom) { bottom = true; for (var h of heavy) try { h() } catch (_) {} } throw e } };
  try { f = make(deep); var r = deep(); out.push(name + ' ended ' + n) } catch (e) { out.push(name + ' ' + (e && e.name) + (n > 5 ? '' : ' at ' + n)) }
}
run('plain', (g) => () => g() + 1);
run('forEach', (g) => () => [1].forEach(g));
run('map', (g) => () => [1].map(g));
run('reduce', (g) => () => [1, 2].reduce(g));
run('flatMap', (g) => () => [1].flatMap(g));
run('from', (g) => () => Array.from([1], g));
run('sort', (g) => () => [2, 1].sort(g));
run('toSorted', (g) => () => [3, 2, 1].toSorted(g));
run('typed sort', (g) => () => new Float64Array([2, 1]).sort(g));
run('call', (g) => () => g.call(1));
run('apply', (g) => () => g.apply(1, [1, 2, 3]));
run('bind', (g) => () => g.bind(1, 2)());
run('Reflect.apply', (g) => () => Reflect.apply(g, 1, [2]));
run('Reflect.construct', (g) => () => Reflect.construct(function () { g() }, []));
run('constructor', (g) => { class A { constructor() { g() } } class B extends A { constructor() { super(...[1, 2]) } } return () => new B });
run('field', (g) => () => new (class { x = g() }));
run('getter', (g) => () => ({ get a() { return g() } }).a);
run('setter', (g) => () => { ({ set a(v) { g() } }).a = 1 });
run('Reflect.get', (g) => () => Reflect.get({ get a() { return g() } }, 'a'));
run('proxy get', (g) => () => new Proxy({}, { get: g }).x);
run('proxy apply', (g) => () => new Proxy(function () {}, { apply: g })());
run('proxy chain', (g) => () => { var p = {}; for (var i = 0; i < 20; i++) p = new Proxy(p, {}); return Object.keys(new Proxy(p, { ownKeys: () => { g(); return [] } })) });
run('toString', (g) => () => '' + { toString: () => g() });
run('valueOf', (g) => () => 1 * { valueOf: () => g() });
run('toPrimitive', (g) => () => \`\${{ [Symbol.toPrimitive]: () => g() }}\`);
run('join', (g) => () => [{ toString: () => g() }].join());
run('array to text', (g) => () => { var a = []; a[0] = { toString: () => String(a) + g() }; return String(a) });
run('toJSON', (g) => () => JSON.stringify({ toJSON: () => g() }));
run('replacer', (g) => () => JSON.stringify({ a: 1 }, () => g()));
run('reviver', (g) => () => JSON.parse('[1]', () => g()));
run('replace', (g) => () => 'ab'.replace(/a/, () => g()));
run('replaceAll', (g) => () => 'ab'.replaceAll('a', () => g()));
run('regexp exec', (g) => () => { var r = /a/; r.exec = () => { g(); return null }; return 'a'.replace(r, 'b') });
run('split', (g) => () => 'a'.split({ [Symbol.split]: () => g() }));
run('iterator', (g) => () => [...{ [Symbol.iterator]: () => g() }]);
run('generator', (g) => () => { function* a() { yield* b() } function* b() { yield g() } return [...a()] });
run('destructuring', (g) => () => { var { a = g() } = {}; var [b = 1] = [a]; return b });
run('async', (g) => () => { (async () => { g() })() });
run('promise', (g) => () => new Promise(() => g()));
run('async generator', (g) => () => { (async function* () { yield g() })().next() });
run('eval', (g) => { window.G = g; return () => eval('G()') });
run('Function', (g) => { window.G = g; return () => new Function('return G()')() });
run('tagged', (g) => () => g\`x\${1}\`);
run('groupBy', (g) => () => Object.groupBy([1], g));
run('Map', (g) => () => new Map([[1, 2]]).forEach(g));
run('defineProperty', (g) => () => Object.defineProperty({}, { toString: () => g() }, {}));
run('instanceof', (g) => () => 1 instanceof { [Symbol.hasInstance]: () => g() });
run('event', (g) => () => { var t = new EventTarget; t.addEventListener('x', () => g()); t.dispatchEvent(new Event('x')) });
run('click', (g) => () => { var b = document.createElement('button'); b.onclick = () => g(); b.click() });
run('attribute', (g) => { customElements.define('x-attr', class extends HTMLElement { static observedAttributes = ['a']; attributeChangedCallback() { window.N && N() } }); return () => { window.N = g; document.createElement('x-attr').setAttribute('a', 1) } });
run('connected', (g) => { customElements.define('x-in', class extends HTMLElement { connectedCallback() { window.C && C() } }); return () => { window.C = g; box.append(document.createElement('x-in')) } });
run('upgrade', (g) => () => { var n = 'x-u' + (window.U = (window.U || 0) + 1); customElements.define(n, class extends HTMLElement { constructor() { super(); g() } }); document.createElement(n) });
run('walker', (g) => () => document.createTreeWalker(document.body, 1, () => g()).nextNode());
run('frame', (g) => { fr.contentWindow.back = g; fr.contentWindow.eval('function go(){return [1].map(function(){return back()})}'); return () => fr.contentWindow.go() });
run('frame getter', (g) => { fr.contentWindow.back = g; fr.contentWindow.eval('var o={get a(){return JSON.stringify({toJSON:function(){return back()}})}}'); return () => fr.contentWindow.o.a });
run('frame plain', (g) => { fr.contentWindow.back = g; fr.contentWindow.eval('function go2(){return back()}'); return () => fr.contentWindow.go2() });
run('frame call', (g) => { fr.contentWindow.back = g; return () => fr.contentWindow.Function.prototype.call.call(g, 1) });
run('frame event', (g) => () => { var t = new fr.contentWindow.EventTarget; t.addEventListener('x', function () { g() }); t.dispatchEvent(new fr.contentWindow.Event('x')) });
run('frame constructor', (g) => { fr.contentWindow.back = g; fr.contentWindow.eval('class K{constructor(){back()}};window.K=K'); return () => new fr.contentWindow.K });
run('frame proxy', (g) => { fr.contentWindow.back = g; fr.contentWindow.eval('var px=new Proxy({},{get:function(){return back()}})'); return () => fr.contentWindow.px.x });
run('mixed', (g) => { var i = 0, w = [() => [2, 1].sort(g), () => '' + { toString: () => g() }, () => JSON.parse('[1]', () => g()), () => 'a'.replace(/a/, () => g()), () => ({ get a() { return g() } }).a, () => g.apply(1, [1])]; return () => w[i++ % w.length]() });
// Data as deep as a page likes, without a script in between.
run('deep data', () => () => { var a = [], o = {}; for (var i = 0; i < 1e5; i++) { a = [a]; o = { o } } for (var h of [() => JSON.stringify(a), () => JSON.stringify(o), () => String(a), () => a.flat(Infinity), () => structuredClone(o), () => JSON.parse('['.repeat(1e5)), () => (0, eval)('('.repeat(1e5)), () => new RegExp('('.repeat(1e5)), () => new RegExp('('.repeat(5e4) + ')'.repeat(5e4)).test('a')]) try { h() } catch (e) {} });
run('deep page', () => () => { var d = document.createElement('div'), t = d; for (var i = 0; i < 2e4; i++) { var c = document.createElement(i % 2 ? 'span' : 'div'); t.append(c); t = c } box.replaceChildren(d); box.offsetHeight; box.innerHTML.length; box.innerText; d.cloneNode(true); box.replaceChildren() });
document.title = 'deep done';
</script>`;
const EXPRESSION = `document.title + '|' + out.filter(function (l) { return !/ (RangeError|ended \\d+)$/.test(l) }).join(',') + '|' + out.length`;
// A recursion that a client's own script starts, not the page's.
const OWN = `(function(){var n=0;function f(){n++;return JSON.parse('[1]',f)}try{f()}catch(e){return e.name+(n>200)}})()`;

export async function depth(bin, check, { stack = 6144 } = {}) {
  const kinds = (DEEP.match(/^run\('/gm) || []).length, want = `deep done||${kinds}`;
  const server = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url === '/deep' ? DEEP : '<!doctype html><title>next</title>next page'); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`;
  if (!Number.isSafeInteger(stack) || stack < 1024 || stack > 1048576) throw Error('invalid stack size');
  const limitStack = fileURLToPath(new URL('./limit-stack.sh', import.meta.url));
  const start = (...args) => {
    const options = { stdio: ['ignore', 'pipe', 'pipe'] };
    if (process.platform === 'win32') return spawn(bin, args, options);
    return spawn(limitStack, [String(stack), bin, ...args], options);
  };
  const once = (...args) => new Promise((done) => { const p = start(...args); let out = '', err = ''; p.stdout.on('data', (d) => out += d); p.stderr.on('data', (d) => err += d); p.on('close', (code, sig) => done({ code, sig, out, err })); setTimeout(() => p.kill('SIGKILL'), 60000).unref(); });
  const free = () => new Promise((ok) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
  const json = async (url, body, method) => { const r = await fetch(url, { method: method || (body ? 'POST' : 'GET'), headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(60000) }); return r.json().catch(() => ({})); };
  const mode = async (name, args, work) => {
    if (process.platform === 'win32') return; // Windows preview has no process pool.
    const port = await free(), p = start(...args, '--port', String(port)); let end = null, log = ''; p.stderr.on('data', (d) => log += d); p.stdout.on('data', () => {}); p.on('exit', (c, s) => end = { c, s });
    let got; try { for (let i = 0; i < 100 && !end; i++) { try { await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(500) }); break; } catch { await new Promise((r) => setTimeout(r, 50)); } } got = await work(`http://127.0.0.1:${port}`); } catch (e) { got = [String(e)]; }
    const alive = !end; p.kill('SIGKILL');
    const bad = got.filter(([, have, need]) => have !== need).map(([what, have]) => `${what}: ${String(have).slice(0, 300)}`);
    check(`depth: ${name}`, alive && got.length > 0 && !bad.length, bad.join('; ') + (alive ? '' : ` the process ended ${JSON.stringify(end)}`) + (bad.length || !alive ? ' ' + log.slice(-300) : ''));
  };
  await Promise.all([
    (async () => { const r = await once('eval', `${base}/deep`, '--script', EXPRESSION); let got = r.out.trim(); try { got = JSON.parse(got); } catch {} check('depth: command line', got === want, `${got.slice(0, 400)} exit ${r.code} ${r.sig ?? ''} ${r.err.slice(-300)}`); })(),
    (async () => { const file = path.join(os.tmpdir(), `depth-${process.pid}.png`), r = await once('screenshot', `${base}/deep`, '-o', file); const size = fs.existsSync(file) ? fs.statSync(file).size : 0; fs.rmSync(file, { force: true }); check('depth: a picture', r.code === 0 && size > 0, `exit ${r.code} ${r.sig ?? ''} ${r.err.slice(-300)}`); })(),
    mode('serve', ['serve', '--host', '127.0.0.1', '--allow-private-networks'], async (at) => {
      const ask = async (url, script) => { const r = await json(`${at}/v1/evaluate`, { url, script, json: true }); return r.data ?? JSON.stringify(r); };
      return [['deep page', await ask(`${base}/deep`, EXPRESSION), want], ["a caller's script", await ask(`${base}/next`, OWN), 'RangeErrortrue'], ['the next page', await ask(`${base}/next`, 'document.title'), 'next']];
    }),
    mode('serve --cdp', ['serve', '--cdp', '--host', '127.0.0.1'], async (at) => {
      const { webSocketDebuggerUrl } = await json(`${at}/json/version`), ws = new WebSocket(webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(Error('no connection')); });
      let id = 0; const wait = new Map(); ws.onmessage = (m) => {
        let d; try { d = JSON.parse(m.data); } catch { return; }
        if (!Number.isSafeInteger(d?.id)) return;
        const pending = wait.get(d.id);
        if (typeof pending !== 'function') return;
        wait.delete(d.id);
        pending(d);
      }; ws.onclose = () => { for (const f of wait.values()) if (typeof f === 'function') f({ error: 'closed' }); wait.clear(); };
      const send = (method, params = {}, sessionId) => new Promise((ok) => { const n = ++id; wait.set(n, ok); setTimeout(() => ok({ error: `no answer to ${method}` }), 60000).unref(); ws.send(JSON.stringify({ id: n, method, params, sessionId })); });
      const open = async (url) => { const { result } = await send('Target.createTarget', { url }); return (await send('Target.attachToTarget', { targetId: result.targetId, flatten: true })).result.sessionId; };
      const ask = async (s, expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true }, s); return r.result?.result?.value ?? JSON.stringify(r); };
      const ready = async (s, title) => { let t; for (let i = 0; i < 300; i++) { t = await ask(s, 'document.title'); if (t === title || /closed|no answer/.test(t)) break; await new Promise((r) => setTimeout(r, 100)); } return t; };
      const blank = await ask(await open('about:blank'), OWN), a = await open(`${base}/deep`); await ready(a, 'deep done'); const first = await ask(a, EXPRESSION), own = await ask(a, OWN), b = await open(`${base}/next`), next = await ready(b, 'next'); ws.close();
      return [['an empty page', blank, 'RangeErrortrue'], ['deep page', first, want], ["a client's script", own, 'RangeErrortrue'], ['the next page', next, 'next']];
    }),
    mode('serve --webdriver', ['serve', '--webdriver', '--host', '127.0.0.1'], async (at) => {
      const s = `${at}/session/${(await json(`${at}/session`, { capabilities: {} })).value.sessionId}`, ask = async (script) => { const r = await json(`${s}/execute/sync`, { script: `return ${script}`, args: [] }); return typeof r.value === 'string' ? r.value : JSON.stringify(r); };
      await json(`${s}/url`, { url: `${base}/deep` }); const first = await ask(EXPRESSION), own = await ask(OWN); await json(`${s}/url`, { url: `${base}/next` });
      return [['deep page', first, want], ["a client's script", own, 'RangeErrortrue'], ['the next page', await ask('document.title'), 'next']];
    }),
  ]);
  server.close(); server.closeAllConnections?.();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let bad = 0; await depth(path.resolve(process.argv[2]), (name, ok, why) => { console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : why); if (!ok) bad++; }, { stack: +(process.argv[3] || 6144) }); process.exit(bad ? 1 : 0);
}
