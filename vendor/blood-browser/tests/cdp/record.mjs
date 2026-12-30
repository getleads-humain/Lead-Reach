// A DevTools proxy that writes down what goes through it. Point a library at it instead of Chrome:
//   node record.mjs --target http://127.0.0.1:9222 --port 9333 --out trace.jsonl
// Each line is {dir: "send"|"recv", id, sessionId, method, params|result|error}. `summary()` counts
// methods; `node record.mjs --summary trace.jsonl` prints what a trace holds.
import fs from 'node:fs';
import http from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';

export async function record({ target, port = 0, out }) {
  const lines = out ? fs.createWriteStream(out) : null;
  const log = [];
  const note = (dir, text) => {
    const m = JSON.parse(text);
    log.push({ dir, ...m });
    lines?.write(JSON.stringify({ dir, ...m }) + '\n');
  };
  const server = http.createServer(async (req, res) => {
    const r = await fetch(target + req.url, { method: req.method });
    const own = `127.0.0.1:${server.address().port}`;
    const text = (await r.text()).replaceAll(new URL(target).host, own);
    res.writeHead(r.status, { 'content-type': 'application/json' });
    res.end(text);
  });
  const wss = new WebSocketServer({ server, maxPayload: 1 << 28 });
  wss.on('connection', (client, req) => {
    const up = new WebSocket(target.replace('http', 'ws') + req.url, { maxPayload: 1 << 28 });
    const early = [];
    client.on('message', d => { const t = d.toString(); note('send', t); up.readyState === 1 ? up.send(t) : early.push(t); });
    up.on('open', () => { for (const t of early) up.send(t); });
    up.on('message', d => { const t = d.toString(); note('recv', t); client.send(t); });
    up.on('close', () => client.close());
    client.on('close', () => up.close());
    up.on('error', () => client.close());
  });
  await new Promise(r => server.listen(port, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}`, log, close: () => { wss.close(); server.closeAllConnections(); server.close(); lines?.end(); } };
}

export function summary(log) {
  const sent = {}, got = {};
  for (const m of log) {
    if (m.dir === 'send') sent[m.method] = (sent[m.method] ?? 0) + 1;
    else if (m.method) got[m.method] = (got[m.method] ?? 0) + 1;
  }
  return { sent, got };
}

if (import.meta.filename === process.argv[1]) {
  const arg = n => { const i = process.argv.indexOf('--' + n); return i < 0 ? undefined : process.argv[i + 1]; };
  if (arg('summary')) {
    const { sent, got } = summary(fs.readFileSync(arg('summary'), 'utf8').trim().split('\n').map(l => JSON.parse(l)));
    for (const [k, v] of Object.entries(sent).sort()) console.log(`-> ${k} ${v}`);
    for (const [k, v] of Object.entries(got).sort()) console.log(`<- ${k} ${v}`);
  } else {
    const r = await record({ target: arg('target') ?? 'http://127.0.0.1:9222', port: Number(arg('port') ?? 9333), out: arg('out') });
    console.log(r.url);
  }
}
