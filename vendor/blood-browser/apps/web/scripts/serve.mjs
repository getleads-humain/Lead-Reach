// Serves out/ the way a static host does. `npm start [-- --port N]`, or import serve() in tests.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../out', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.woff2': 'font/woff2', '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json', '': 'application/json',
};
/** The file for a URL path, or null. */
export function find(url) {
  const name = path.join(root, path.normalize('/' + decodeURIComponent(url.split(/[?#]/)[0])));
  return [name, name.replace(/\/$/, '') + '.html', path.join(name, 'index.html')].find((f) => f.startsWith(root) && existsSync(f) && statSync(f).isFile()) ?? null;
}
export function serve(port = 0, host = '127.0.0.1') {
  if (!existsSync(root)) throw new Error('There is no out/ yet. Run npm run build first.');
  const server = createServer((req, res) => {
    let file = null;
    try { file = find(req.url); } catch { /* a malformed escape */ }
    const send = file ?? path.join(root, '404.html');
    res.writeHead(file ? 200 : 404, { 'content-type': types[path.extname(send)] ?? 'application/octet-stream' });
    if (req.method === 'HEAD') return res.end();
    createReadStream(send).pipe(res);
  });
  return new Promise((ok) => server.listen(port, host, () => ok({ url: `http://${host}:${server.address().port}`, close: () => { server.closeAllConnections(); server.close(); } })));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf('--port');
  console.log((await serve(at > 0 ? Number(process.argv[at + 1]) : 3000)).url);
}
