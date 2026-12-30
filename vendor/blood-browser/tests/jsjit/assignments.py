"""Exercise process-pool entry points, not just the single-job renderer."""
import concurrent.futures
import http.client
import json
import os
from pathlib import Path
import subprocess
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'service'))
from warm import call, service

browser = str(Path(sys.argv[1]).resolve())
require = '--require-native' in sys.argv
fallback = '--expect-fallback' in sys.argv
os.environ.pop('BLOOD_JS_JIT', None)

def source(salt, n):
    return f'''(() => {{
      if ("__prior" in window) throw Error("assignment leaked");
      window.__prior = {salt};
      function work(n, key) {{
        let v=0;
        for (let i=0;i<n;++i) v += i ^ key;
        return v;
      }}
      return work({n}, window.__prior);
    }})()'''

def check(out, salt, n, disabled=False):
    assert out['data'] == sum(i ^ salt for i in range(n))
    assert not out['notes'], out['notes']
    t = out['timings']
    pages = t.get('js native pages #n', 0)
    runs = t.get('js native iterations #n', 0)
    if n < 64 or disabled or fallback:
        assert pages == runs == 0, t
    elif require:
        assert pages == 1 and runs >= n - 128, t

for disabled in (False, True):
    if disabled:
        os.environ['BLOOD_JS_JIT'] = '0'
    p = subprocess.run([browser, 'eval', '--concurrency', '2', '--script', source(17, 10000),
                        '--timings', *['data:text/html,%3Cp%3E' + str(i) for i in range(6)]],
                       capture_output=True, text=True, timeout=30, check=True)
    lines = p.stdout.splitlines()
    assert len(lines) == 6, p.stdout[:400]
    for line in lines:
        check(json.loads(line), 17, 10000, disabled)
    for worker in ('--warm-workers', '--cold-workers'):
        with service(browser, 2, pages=5, extra=[worker]) as (port, _):
            def probe(i):
                n = 8 if i % 3 == 2 else 10000
                conn = http.client.HTTPConnection('127.0.0.1', port, timeout=15)
                try:
                    data = call(conn, dict(html='<p>job</p>', script=source(i, n),
                                           json=True, timings=True), 'evaluate')
                    check(json.loads(data), i, n, disabled)
                finally:
                    conn.close()
            # Deliberately overlap requests, reassign workers, then recycle.
            with concurrent.futures.ThreadPoolExecutor(4) as pool:
                list(pool.map(probe, range(16)))
        print(worker, 'off' if disabled else 'automatic', '16 isolated assignments')
