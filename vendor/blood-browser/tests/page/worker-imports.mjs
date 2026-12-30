// Two loopback origins. Classic imports may execute a cross-origin JS
// response but a module import still needs CORS. No external traffic.
import http from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import assert from 'node:assert/strict';
const exec = promisify(execFile);
const listen = server => new Promise(resolve => server.listen(0, '127.0.0.1',
  () => resolve('http://127.0.0.1:' + server.address().port)));
const hits = new Map();
const service = http.createServer((req, res) => {
  hits.set(req.url, [req.headers['sec-fetch-mode'], req.headers.cookie || '']);
  res.setHeader('content-type', req.url === '/html' ? 'text/html' : 'text/javascript');
  if (req.url === '/private') res.setHeader('cross-origin-resource-policy', 'same-origin');
  if (req.url === '/site') res.setHeader('cross-origin-resource-policy', 'same-site');
  res.end('self.answer=41');
});
const page = http.createServer();
const origin = await listen(page), other = await listen(service);
try {
  const html = `<body><script>
    var log=[];
    document.cookie="sentinel=123;path=/";
    for (const name of ["ok","html","site","private","module"]) {
      const url = ${JSON.stringify(other)} + "/" + name;
      const module = name === "module";
      const src = module ? 'import "' + url + '";postMessage(answer+1)' :
        'try{importScripts("' + url + '");postMessage(answer+1)}catch(e){postMessage(e.name)}';
      const worker = new Worker(URL.createObjectURL(new Blob([src],{type:"text/javascript"})),
        {type:module?"module":"classic"});
      worker.onmessage = e => log.push(name+":"+e.data);
      worker.onerror = e => { e.preventDefault(); log.push(name+":error") };
    }
  </script>`;
  const { stdout } = await exec(process.argv[2] || 'out/browser', ['render', origin, '--outputs', 'data',
    '--script', 'log.sort().join(",")', '--html', html, '--json', '--wait-until', 'networkidle',
    '--timeout', '6000'], { timeout: 9500 });
  assert.equal(JSON.parse(stdout).data.data, 'html:NetworkError,module:error,ok:42,private:NetworkError,site:NetworkError');
  assert.deepEqual(hits.get('/ok'), ['no-cors', 'sentinel=123']);
  assert.deepEqual(hits.get('/module'), ['cors', '']);
} finally { service.close(); page.close(); }
