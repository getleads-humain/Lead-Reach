// Linux with at least one installed font. Run with a built blood-browser path.
// Atomic replacements of fonts.idx generate IN_MOVED_TO on the cache directory.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, watch } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const browser = process.argv[2];
const server = createServer((req, res) => {
  res.setHeader('Content-Type', 'text/html');
  res.end('<p>Hello from a PDF</p>');
}).listen(0, '127.0.0.1');
try {
  await once(server, 'listening');
  const urls = [1, 2, 3, 4].map(n => 'http://127.0.0.1:' + server.address().port + '/' + n);
  for (const jobs of ['4', '1']) {
    const root = mkdtempSync(join(tmpdir(), 'blood-fonts-'));
    try {
      const dir = join(root, 'blood-browser');
      mkdirSync(dir);
      const env = { ...process.env, XDG_CACHE_HOME: root };
      for (const [phase, expected] of [['cold', 1], ['warm', 0]]) {
        let writes = 0;
        const watcher = watch(dir, (event, name) => {
          if (event === 'rename' && name === 'fonts.idx') writes++;
        });
        try {
          const { stdout } = await promisify(execFile)(browser, ['pdf', '-j', jobs, ...urls], {
            env, maxBuffer: 16 << 20, timeout: 20000
          });
          const pages = stdout.trim().split('\n').map(line => JSON.parse(line));
          assert.equal(pages.length, urls.length);
          for (const page of pages) {
            assert.equal(page.status, 200);
            const pdf = Buffer.from(page.base64, 'base64').toString('latin1');
            assert.ok(pdf.startsWith('%PDF-') && pdf.includes('%%EOF'));
          }
          assert.ok(readFileSync(join(dir, 'fonts.idx')).length > 0);
          // Allow directory events already queued by the child to drain.
          await new Promise(resolve => setImmediate(resolve));
          assert.equal(writes, expected, phase + ' index writes with -j ' + jobs);
        } finally {
          watcher.close();
        }
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
} finally {
  server.close();
}
