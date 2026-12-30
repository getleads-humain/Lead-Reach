// A browser started with Chrome's flags and its BiDi clients: who shares what, and what stays when one leaves.
//   node tests/webdriver/shared.mjs out/browser
import assert from 'node:assert/strict'; import {spawn} from 'node:child_process'; import {createServer} from 'node:http'; import {resolve} from 'node:path';
const pages = {
  '/outer': `<body><div style="height:3000px">top</div><iframe id=f src="FAR/inner" width=300 height=150></iframe><script>console.log('early')</script>`,
  '/inner': `<button style="position:fixed">b</button><iframe src="/leaf"></iframe>`, '/leaf': '<p>leaf</p>',
  '/drag': `<body style="margin:0"><div id=a draggable=true style="width:90px;height:40px">a</div><div id=b style="height:90px"></div>
    <script>log='';for(const t of ['dragstart','dragenter','dragover','drop'])document.addEventListener(t,e=>{if(t=='dragstart'?1:e.target.id=='b'){log+=t.slice(4)+' ';if(t!='dragstart')e.preventDefault()}});a.addEventListener('dragstart',e=>e.dataTransfer.setData('x','y'))</script>`,
};
let far;
const server = createServer((q, r) => { if (q.url === '/never') return; r.setHeader('content-type', 'text/html'); r.end((pages[q.url] ?? '').replace('FAR', far)); }).listen(0, '127.0.0.1');
await new Promise((ok) => server.once('listening', ok));
const port = server.address().port, near = `http://localhost:${port}`; far = `http://127.0.0.1:${port}`;
const child = spawn(resolve(process.argv[2]), ['--headless', '--site-per-process', '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const guard = setTimeout(() => { console.error('timed out'); child.kill('SIGKILL'); process.exit(1); }, 40000);
try {
  let text = ''; const lines = await new Promise((ok) => child.stderr.on('data', (d) => { text += d; const m = /DevTools listening on (\S+)[^]*WebDriver BiDi listening on (\S+)\n/.exec(text); if (m) ok(m); }));
  const open = async (url) => {
    const ws = new WebSocket(url), wait = new Map(), events = []; let n = 0;
    await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
    ws.onmessage = ({ data }) => {
      let v; try { v = JSON.parse(data); } catch { return; }
      if (!Number.isSafeInteger(v?.id)) { events.push(v); return; }
      const pending = wait.get(v.id);
      if (typeof pending !== 'function') return;
      wait.delete(v.id);
      pending(v);
    };
    const closed = new Promise((ok) => { ws.onclose = ok; });
    const send = (method, params = {}) => new Promise((ok, no) => {
      wait.set(++n, (v) => (v.error ? no(Error(`${method}: ${JSON.stringify(v)}`)) : ok(v.result)));
      ws.send(JSON.stringify({ id: n, method, params }));
    });
    const call = async (context, functionDeclaration) => { const r = await send('script.callFunction', { functionDeclaration, awaitPromise: true, target: { context } }); return r.result?.value ?? r; };
    return { events, send, call, closed, ws };
  };
  const join = async () => { const c = await open(lines[2] + '/session'); const s = await c.send('session.new', { capabilities: {} }); return { ...c, id: s.sessionId }; };
  const created = (c) => c.events.filter((e) => e.method === 'browsingContext.contextCreated').map((e) => e.params);
  const count = (tree) => tree.reduce((n, c) => n + 1 + count(c.children ?? []), 0);

  const one = await join();
  const [{ context }] = (await one.send('browsingContext.getTree')).contexts;
  await one.send('browsingContext.navigate', { context, url: `${near}/outer`, wait: 'complete' });
  // Frames of another site are targets for DevTools, and frames of the page here.
  assert.equal(count((await one.send('browsingContext.getTree')).contexts), 3);
  const inner = (await one.send('browsingContext.getTree')).contexts[0].children[0].context;
  // The implicit root of an observer is the page's viewport, not the frame's.
  const ratio = `async()=>{const b=document.querySelector('button');return new Promise(r=>new IntersectionObserver((e,o)=>{o.disconnect();r(e[0].intersectionRatio)}).observe(b))}`;
  assert.equal(await one.call(inner, ratio), 0);
  await one.call(inner, `()=>document.querySelector('button').scrollIntoView({block:'center'})`);
  assert.equal(await one.call(inner, ratio), 1);

  // A second client finds the tab, its frames in order, and what was logged before it came.
  const two = await join();
  assert.notEqual(one.id, two.id);
  await one.send('session.subscribe', { events: ['log'] });
  await two.send('session.subscribe', { events: ['browsingContext', 'log'] });
  assert.deepEqual(created(two).map((c) => c.parent === null), [true, false, false]);
  assert.equal(created(two)[2].parent, created(two)[1].context);
  for (const c of [one, two]) assert.deepEqual(c.events.filter((e) => e.method === 'log.entryAdded').map((e) => e.params.text), ['early']);

  // Over DevTools it's the same browser as well.
  const cdp = await open(lines[1]); const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  assert.ok((await two.send('browsingContext.getTree')).contexts.some((c) => c.context === targetId));

  // An intercept goes with the client that wanted it.
  await one.send('network.addIntercept', { phases: ['beforeRequestSent'] });
  await one.send('session.end'); await one.closed;
  await two.send('browsingContext.navigate', { context, url: `${near}/drag`, wait: 'complete' });
  const move = (actions) => two.send('input.performActions', { context, actions: [{ type: 'pointer', id: 'm', actions }] });
  await move([{ type: 'pointerMove', x: 20, y: 20 }, { type: 'pointerDown', button: 0 }, { type: 'pointerMove', x: 30, y: 80 }]);
  assert.equal(await two.call(context, '()=>log'), 'start enter over ');
  await move([{ type: 'pointerUp', button: 0 }]);
  assert.equal(await two.call(context, '()=>log'), 'start enter over  ');

  // Action sequences sent together happen one after the other.
  await two.call(context, `()=>{seen=[];for(const t of ['mousedown','mouseup','mousemove'])addEventListener(t,e=>seen.push(t[5]+e.clientX))}`);
  await Promise.all([move([{ type: 'pointerMove', x: 300, y: 200 }, { type: 'pointerDown', button: 0 }, { type: 'pause', duration: 60 }, { type: 'pointerUp', button: 0 }]), move([{ type: 'pointerMove', x: 310, y: 200 }])]);
  assert.equal(await two.call(context, '()=>seen.join()'), 'm300,d300,u300,m310');

  // Roles are found in shadow trees; a script's name may have brackets.
  await two.call(context, `()=>{const d=document.createElement('div');d.attachShadow({mode:'open'}).innerHTML='<h1>x</h1>';document.documentElement.append(d)}`);
  assert.equal((await two.send('browsingContext.locateNodes', { context, locator: { type: 'accessibility', value: { role: 'heading' } } })).nodes.length, 1);
  const { exceptionDetails } = await two.call(context, '()=>{function a(){throw Error("x")}\na()}\n//# sourceURL=x:y;F (z:1:2)');
  assert.deepEqual(exceptionDetails.stackTrace.callFrames.slice(0, 2).map((f) => [f.functionName, f.url]), [['a', 'x:y;F (z:1:2)'], ['', 'x:y;F (z:1:2)']]);

  // A page asks for a Bluetooth device; the client that simulates them chooses one, or none.
  await two.send('session.subscribe', { events: ['bluetooth'] });
  await two.send('bluetooth.simulateAdapter', { context, state: 'powered-on' });
  await two.send('bluetooth.simulatePreconnectedPeripheral', { context, address: '01:02:03:04:05:06', name: 'Lamp', manufacturerData: [], knownServiceUuids: ['0000180f-0000-1000-8000-00805f9b34fb'] });
  const ask = (options) => two.send('script.callFunction', { functionDeclaration: `()=>navigator.bluetooth.requestDevice(${options}).then(d=>d.id+' '+d.name,e=>e.name)`, awaitPromise: true, userActivation: true, target: { context } });
  const prompt = async (n) => { for (;;) { const all = two.events.filter((e) => e.method === 'bluetooth.requestDevicePromptUpdated'); if (all[n]) return all[n].params; await new Promise((ok) => setTimeout(ok, 10)); } };
  for (const [n, options, found, accept, expected] of [[0, '{filters:[{services:[0x180f]}]}', 1, true, '01:02:03:04:05:06 Lamp'], [1, '{acceptAllDevices:true}', 1, false, 'NotFoundError'], [2, "{filters:[{namePrefix:'Fan'}]}", 0, false, 'NotFoundError']]) {
    const answer = ask(options); const p = await prompt(n);
    assert.equal(p.devices.length, found);
    await two.send('bluetooth.handleRequestDevicePrompt', { context, prompt: p.prompt, accept, ...(accept ? { device: p.devices[0].id } : {}) });
    assert.equal((await answer).result.value, expected);
  }
  assert.equal((await ask('{}')).result.value, 'TypeError');

  // Initial script URLs don't navigate. Their load notifications must
  // not carry a made-up navigation ID. A later real commit does have one.
  await two.call(context, `()=>{const f=document.createElement('iframe');f.id='scriptFrame';f.src='javascript:void(0)';document.body.append(f)}`);
  const scriptFrame = created(two).at(-1).context;
  const frameEvents = type => two.events.filter(e => e.params.context === scriptFrame && e.method === 'browsingContext.' + type);
  const waitLoad = async count => {
    for (let i=0; i<100 && frameEvents('load').length < count; ++i) await new Promise(r=>setTimeout(r,10));
    assert.equal(frameEvents('load').length, count);
  };
  await waitLoad(1);
  assert.equal(frameEvents('navigationCommitted').length, 0);
  for (const type of ['domContentLoaded', 'load']) assert.equal(frameEvents(type)[0].params.navigation, null);
  await two.call(context, `()=>{document.getElementById('scriptFrame').srcdoc='<p>next</p>'}`);
  await waitLoad(2);
  const navigation = frameEvents('navigationCommitted').at(-1).params.navigation;
  assert.ok(navigation);
  assert.equal(frameEvents('load')[1].params.navigation, navigation);
  await two.call(context, `()=>document.getElementById('scriptFrame').remove()`);

  // A blank window went nowhere. Printing doesn't wait for a font that never comes.
  await two.call(context, `()=>{open('about:blank')}`); await two.call(context, '()=>new Promise(r=>setTimeout(r,100))');
  const blank = created(two).at(-1).context;
  assert.deepEqual(two.events.filter((e) => e.params.context === blank).map((e) => e.method), ['browsingContext.contextCreated']);
  await two.call(context, `()=>{const f=new FontFace('n','url(${near}/never)');document.fonts.add(f);void f.load()}`);
  await two.call(context, `()=>{document.body.insertAdjacentHTML('beforeend','<h1>Print heading</h1>')}`);
  const began = Date.now();
  const pdf = (await two.send('browsingContext.print', { context })).data;
  assert.ok(Date.now() - began < 3000);
  assert.match(pdf, /^JVBERi0/);
  assert.ok(/\/Outlines\s+\d+\s+0\s+R/.test(Buffer.from(pdf, 'base64').toString('latin1')), 'print retains bookmarks');

  // A window that hasn't said where it is yet shows its blank document.
  await two.call(context, `()=>{open('${near}/slow')}`);
  assert.equal(created(two).at(-1).url, 'about:blank');

  // The last one leaves, the browser stays; closing it ends the process.
  await two.send('session.end'); await two.closed;
  const three = await join();
  assert.equal((await three.send('browsingContext.getTree')).contexts.length, 4);
  const over = new Promise((ok) => child.once('exit', ok));
  await three.send('browser.close'); assert.equal(await over, 0);
  console.log('shared browser: ok');
} finally { clearTimeout(guard); child.kill('SIGKILL'); server.close(); }
process.exit(0);
