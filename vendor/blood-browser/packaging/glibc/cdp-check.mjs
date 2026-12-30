// A minimal DevTools client: opens a tab on a running `blood-browser serve --cdp`, loads a page and reads its title.
//   node packaging/glibc/cdp-check.mjs PORT URL EXPECTED_TITLE
// Node 22+ (global WebSocket). Exits 0 when the title matches. With BLOOD_BROWSER_TOKEN set, it authenticates.
const [port, url, expected] = process.argv.slice(2);
const token = process.env.BLOOD_BROWSER_TOKEN;
const version = await (await fetch(`http://127.0.0.1:${port}/json/version`, token ? { headers: { authorization: `Bearer ${token}` } } : {})).json();
const endpoint = new URL(version.webSocketDebuggerUrl);
if (token && !endpoint.searchParams.has('token')) endpoint.searchParams.set('token', token);
const ws = new WebSocket(endpoint);
let next = 0;
const waiting = new Map();
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id !== undefined && waiting.has(msg.id)) {
    const { resolve, reject } = waiting.get(msg.id);
    waiting.delete(msg.id);
    msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
  }
};
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  const id = ++next;
  waiting.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
});
const timer = setTimeout(() => { console.error('cdp: timed out'); process.exit(1); }, 60000);
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
await send('Page.navigate', { url }, sessionId);
let title = '';
for (let i = 0; i < 100 && title !== expected; i++) {
  await new Promise((r) => setTimeout(r, 100));
  title = (await send('Runtime.evaluate', { expression: 'document.readyState === "complete" ? document.title : ""', returnByValue: true }, sessionId)).result.value;
}
clearTimeout(timer);
console.log(`cdp: ${version.Browser}, title ${JSON.stringify(title)}`);
ws.close();
process.exit(title === expected ? 0 : 1);
