// A self-rearming frame must not run between every part of a ready reply.
// Count draws, so the assertion doesn't depend on total machine speed.
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import http from 'node:http';
import {promisify} from 'node:util';

const server = http.createServer((req, res) => {
  // Keep the document interactive while the frame requests the data.
  if (req.url === '/hold.js') return setTimeout(() => res.end(''), 250);
  if (req.url !== '/') return res.end('ok');
  res.setHeader('content-type', 'text/html');
  res.end(`<body><script async src="/hold.js"></script>waiting<script>
    let draws = 0, done = false;
    function draw() {
      if (done) return;
      draws++;
      requestAnimationFrame(draw);
      if (draws === 1) {
        Promise.all([1,2,3,4].map(i => fetch('/'+i).then(r => r.text()))).then(parts => {
          done = true;
          document.body.textContent = parts.join('') + ' ' + draws;
        });
      }
      const end = performance.now() + 40;
      while (performance.now() < end) {}
    }
    requestAnimationFrame(draw);
  </script>`);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
try {
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  const {stdout} = await promisify(execFile)(process.argv[2], ['text', url], {timeout: 10000});
  console.log(stdout);
  assert.match(stdout.trim(), /^okokokok [1-4]$/);
} finally {
  server.close();
}
