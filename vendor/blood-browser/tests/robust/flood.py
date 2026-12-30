#!/usr/bin/env python3
"""Many pages through one service and one DevTools server: 5,000 in a row, 200 at a time, sessions dropped at any moment.

    python3 tests/robust/flood.py BIN [--row 5000] [--at-once 200] [--drops 1500] [--seed 1]

Pages are the corpus and those of churn.py. Prints memory, descriptors and children early and at the end, what the
answers were, and every page process that ended by itself. Exits with 1 for those, for a server that's gone, and for
descriptors or children left behind.
"""
import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import glob
import http.client
import json
import os
from pathlib import Path
import random
import re
import socket
import subprocess
import sys
import tempfile
import threading
import time

import churn
import late
from clients import CommandError, Control, Socket

GEN = sorted(glob.glob(str(Path.home()/'.cache/bb-lab/corpus/gen/**/*.html'), recursive=True))


def state(pid):
    kids = open(f'/proc/{pid}/task/{pid}/children').read().split()
    rss = lambda p: int(re.search(r'VmRSS:\s+(\d+)', open(f'/proc/{p}/status').read())[1])/1024
    all_ = []
    for k in kids:
        try:
            all_.append(rss(k))
        except (OSError, TypeError):
            pass
    return dict(mb=round(rss(pid)), fds=len(os.listdir(f'/proc/{pid}/fd')), children=len(kids), largest_child=round(max(all_, default=0)))


def html(r):
    return open(r.choice(GEN), errors='replace').read() if GEN and r.random() < .7 else churn.page(churn.case(r.randrange(10**9))['lines'])


def service(a, base, bad):
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        port = s.getsockname()[1]
    err = tempfile.TemporaryFile()
    p = subprocess.Popen([a.binary, 'serve', '--port', str(port), '--workers', '6', '--queue', '500'], stdout=subprocess.DEVNULL, stderr=err)
    time.sleep(1)

    def ask(k):
        r = random.Random(f'{a.seed}-{k}')
        c = http.client.HTTPConnection('127.0.0.1', port, timeout=60)
        try:
            c.request('POST', '/v1/'+r.choice(('screenshot', 'markdown', 'pdf', 'text', 'html')), json.dumps(dict(url=f'{base}/page/{a.seed}-{k}', timeout_ms=1500)), {'Content-Type': 'application/json'})
            if r.random() < .03:
                return 'left early'
            q = c.getresponse()
            body = q.read()
            return q.status if q.status == 200 else f'{q.status} {json.loads(body)["error"]["code"]}: {json.loads(body)["error"]["message"][:60]}'
        except Exception as e:
            return type(e).__name__
        finally:
            c.close()
    try:
        for name, n, wide in (('in a row', a.row, 1), (f'{a.at_once} at a time', a.at_once*10, a.at_once)):
            t = time.monotonic()
            with ThreadPoolExecutor(wide) as pool:
                got = Counter(pool.map(ask, range(n//10)))
                early = state(p.pid)
                got += Counter(pool.map(ask, range(n//10, n)))
            time.sleep(3)
            end = state(p.pid)
            print(f'service, {n} {name}, {time.monotonic()-t:.0f} s:', early, '->', end, dict(got.most_common(8)), flush=True)
            if end['fds'] > early['fds']+3 or end['children'] > 7:
                bad.append('service leaves things behind')
            bad.extend(f'service {k}: {v}' for k, v in got.items() if 'internal' in str(k).lower() or 'crash' in str(k).lower() or 'ended' in str(k))
    except OSError as e:
        bad.append(f'service gone: {e} {p.poll()}')
    finally:
        p.kill()


def devtools(a, base, bad):
    b = Control(Path(a.binary).resolve())
    lock, n, done = threading.Lock(), [0], Counter()

    def one(k):
        r = random.Random(f'{a.seed}/{k}')
        try:
            s = Socket(b.port, b.browser)
        except OSError as e:
            return done.update([type(e).__name__])
        try:
            ctx = s.call('Target.createBrowserContext')['browserContextId']
            for _ in range(r.randrange(1, 4)):
                tab = s.call('Target.createTarget', url='about:blank', browserContextId=ctx)['targetId']
                sid = s.call('Target.attachToTarget', targetId=tab, flatten=True)['sessionId']
                for m in r.sample(['Page', 'Network', 'Runtime', 'DOM', 'CSS', 'Log', 'Fetch', 'Accessibility'], 4):
                    s.call(m+'.enable', session=sid)
                frame = s.call('Page.getFrameTree', session=sid)['frameTree']['frame']['id']
                todo = [('Page.navigate', dict(url=f'{base}/html/slow/{k}')), ('Page.setDocumentContent', dict(frameId=frame, html=html(r))), ('Page.captureScreenshot', dict(captureBeyondViewport=r.random() < .3)), ('Page.printToPDF', {}), ('Runtime.evaluate', dict(expression='new Promise(r=>setTimeout(r,'+str(r.randrange(300))+'))', awaitPromise=True)), ('Page.reload', {}), ('Page.stopLoading', {}), ('DOM.getDocument', dict(depth=-1)), ('Page.setDocumentContent', dict(frameId=frame, html=html(r))), ('Runtime.evaluate', dict(expression='document.body.innerHTML="";open("/html/late/1")')), ('Accessibility.getFullAXTree', {}), ('Page.close', {}), ('Target.closeTarget', dict(targetId=tab)), ('Emulation.setDeviceMetricsOverride', dict(width=r.randrange(1, 3000), height=r.randrange(1, 3000), deviceScaleFactor=r.choice((0, 1, 2)), mobile=r.random() < .5))]
                for m, v in r.choices(todo, k=r.randrange(1, 9)):
                    s.n += 1
                    s.send(json.dumps(dict(id=s.n, method=m, params=v, **({} if m.startswith('Target') else dict(sessionId=sid)))))
                    if r.random() < .5:
                        for _ in s.messages(r.choice((0, .01, .05, .2))):
                            pass
            end = r.random()
            if end < .4:
                s.call('Target.disposeBrowserContext', browserContextId=ctx)
            done.update(['disposed' if end < .4 else 'dropped'])
        except (CommandError, TimeoutError, OSError) as e:
            done.update([type(e).__name__])
        finally:
            s.close()
            with lock:
                n[0] += 1
    try:
        with ThreadPoolExecutor(8) as pool:
            list(pool.map(one, range(a.drops//10)))
            time.sleep(4)
            early = state(b.proc.pid)
            list(pool.map(one, range(a.drops//10, a.drops)))
        time.sleep(6)
        end = state(b.proc.pid)
        print(f'DevTools, {a.drops} sessions:', early, '->', end, dict(done), flush=True)
        if end['fds'] > early['fds']+4 or end['children'] > early['children']+2:
            bad.append('DevTools leaves things behind')
    except OSError as e:
        bad.append(f'DevTools gone: {e} {b.proc.poll()}')
    lost = b.errors().count('unexpectedly')
    if lost:
        bad.append(f'{lost} page processes ended by themselves')
    b.close()


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('binary')
    p.add_argument('--row', type=int, default=5000)
    p.add_argument('--at-once', type=int, default=200)
    p.add_argument('--drops', type=int, default=1500)
    p.add_argument('--seed', type=int, default=1)
    a = p.parse_args()
    bad, base = [], f'http://127.0.0.1:{late.start()}'
    late.PAGE[0] = lambda k: html(random.Random(k))
    if a.row:
        service(a, base, bad)
    if a.drops:
        devtools(a, base, bad)
    print('BAD', bad) if bad else print('fine')
    return int(bool(bad))


if __name__ == '__main__':
    raise SystemExit(main())
