"""Opt-in live smoke test: no redirect following or subresource requests."""
import os
import subprocess
import sys
import time

SITES = ['example.com', 'www.iana.org', 'www.w3.org', 'www.wikipedia.org',
         'www.mozilla.org', 'www.python.org', 'www.debian.org', 'www.gnu.org',
         'www.rust-lang.org', 'github.com', 'www.cloudflare.com', 'www.google.com']

for site in SITES:
    start = time.monotonic()
    try:
        p = subprocess.run([sys.argv[1], 'https://' + site + '/'],
                           env=dict(os.environ, PROBE_ACTION='site', PROBE_PUBLIC='1'),
                           text=True, capture_output=True, timeout=16)
        status = p.stdout.strip() if p.returncode == 0 else f'exit {p.returncode}'
    except subprocess.TimeoutExpired:
        status = 'HUNG'
    print(site, status, round(1000 * (time.monotonic() - start)), 'ms', flush=True)
