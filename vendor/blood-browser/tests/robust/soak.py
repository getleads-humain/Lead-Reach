"""Bounded load against a fresh service. Samples Linux /proc, not just /metrics."""
import sys
import signal
import argparse
from collections import Counter
import concurrent.futures
import contextlib
import http.client
import json
import os
from pathlib import Path
import socket
import subprocess
import threading
import time

from cases import DOC, ASSETS, media

HOST = '127.0.0.1'
MIX = [('markdown', DOC*20), ('html', DOC), ('text', DOC*3), ('metadata', DOC),
       ('links', DOC), ('extract', DOC), ('evaluate', DOC),
       ('screenshot', '<style>main{display:grid}</style>'+DOC*3),
       ('screenshot', media('png', (ASSETS/'alpha.png').read_bytes())),
       ('screenshot', '<svg><path d="M0 0L42 4L6 55Z"/></svg>')]


SCRIPTS = [
    # Garbage, promises, timers and tree changes; pixels; what the loader and storage of a page keep.
    '<main></main><script>let n=0;async function f(){for(let i=0;i<9;i++){await 0;document.querySelector("main").innerHTML+="<p>"+i;'
    'for(let k=0;k<3000;k++)({k,a:[i]})}}f();setTimeout(()=>f().then(()=>document.title="ok"),1)</script>',
    '<canvas width=90 height=60></canvas><script>let c=document.querySelector("canvas").getContext("2d");for(let i=0;i<50;i++)'
    '{c.fillStyle=`hsl(${i*7} 80% 50%)`;c.fillRect(i,i,9,9);c.arc(i,i,5,0,6);c.stroke()}</script>',
    '<div id=x></div><script>customElements.define("a-b",class extends HTMLElement{connectedCallback(){this.attachShadow({mode:"open"})'
    '.innerHTML="<slot></slot>"}});x.innerHTML="<a-b>1</a-b>".repeat(20);fetch("data:,abc").then(r=>r.text()).then(t=>x.append(t));'
    'new MutationObserver(()=>{}).observe(x,{childList:true});eval("1+1");new Blob(["a"]).text();document.cookie="a=b"</script>',
    '<script>function f(){f()}try{f()}catch(e){document.write("<p>caught")}</script>',
]
MIX += [('screenshot', s) for s in SCRIPTS] + [('html', s) for s in SCRIPTS]


def call(conn, path, body=None):
    conn.request('POST' if body else 'GET', path, body, {'Content-Type':'application/json'})
    r = conn.getresponse()
    return r.status, r.read()


def control(port, path):
    with contextlib.closing(http.client.HTTPConnection(HOST, port, timeout=3)) as c:
        status, data = call(c, path)
        if status != 200:
            raise RuntimeError(status, data[:100])
        return data


@contextlib.contextmanager
def serve(a):
    with socket.socket() as sock:
        sock.bind((HOST, 0))
        port = sock.getsockname()[1]
    cmd = [a.binary.resolve(), 'serve', '--host', HOST, '--port', str(port),
           '--workers', str(a.workers), '--max-pages', str(a.recycle),
           '--timeout', '1700', '--memory-mb', '476']
    env = os.environ.copy()
    env.pop('BLOOD_BROWSER_TOKEN', None)
    with subprocess.Popen(cmd, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL) as p:
        try:
            for _ in range(100):
                if p.poll() is not None:
                    raise RuntimeError('service exited', p.returncode)
                try:
                    if json.loads(control(port, '/health'))['ok']:
                        break
                except ConnectionRefusedError:
                    pass
                time.sleep(.05)
            else:
                raise TimeoutError('service not ready')
            yield port, p
        finally:
            p.terminate()
            try:
                p.wait(timeout=5)
            except subprocess.TimeoutExpired:
                p.kill()
                raise


def snapshot(pid):
    proc = Path('/proc')/str(pid)
    try:
        lines = proc.joinpath('status').read_text().splitlines()
        fields = {k:v.strip().split()[0] for k,v in (s.split(':',1) for s in lines) if v.strip()}
        return dict(pid=int(pid), rss=1024*int(fields.get('VmRSS',0)), fds=len(os.listdir(proc/'fd')),
                    zombie=fields['State']=='Z')
    except (ProcessLookupError, FileNotFoundError):
        return None


def sample(p):
    if p.poll() is not None:
        raise RuntimeError('service exited', p.returncode)
    children = Path(f'/proc/{p.pid}/task/{p.pid}/children').read_text().split()
    return snapshot(p.pid), [w for pid in children if (w:=snapshot(pid))]


def quantiles(hist):
    out = {}
    for q in (50,95,99,100):
        total = hist.total()
        left = total*q
        for ms,n in sorted(hist.items()):
            left -= n*100
            if left <= 0:
                out[q] = ms
                break
    return out


def soak(a, port, p, log):
    lock = threading.Lock()
    codes, hist, totals, peaks = Counter(), Counter(), Counter(), Counter()
    start = time.monotonic()
    stop = threading.Event()

    def client(i):
        with contextlib.closing(http.client.HTTPConnection(HOST, port, timeout=3)) as c:
            while not stop.is_set():
                op, doc = MIX[i%len(MIX)]
                data = json.dumps(dict(html=doc, width=160, height=100, script='[1,2,3].length',
                                       spec='{"data":"p"}'))
                t = time.monotonic()
                try:
                    status, res = call(c, '/v1/'+op, data)
                    if status == 200 and (not res or op=='screenshot' and not res.startswith(b'\x89PNG')):
                        status = 'empty/bad'
                except (OSError, http.client.HTTPException) as e:
                    c.close()
                    status = type(e).__name__
                ms = round(1000*(time.monotonic()-t))
                with lock:
                    hist[ms] += 1
                    codes[str(status)] += 1
                i += 1
                if i%31 == 0:
                    c.close()

    prev_z = set()
    alerts = set()
    baseline = {}
    last = {}
    with concurrent.futures.ThreadPoolExecutor(a.workers) as threads:
        tasks = [threads.submit(client, i) for i in range(a.workers)]
        try:
            while (elapsed:=time.monotonic()-start) < a.seconds:
                service, workers = sample(p)
                z = {w['pid'] for w in workers if w['zombie']}
                if z & prev_z:
                    alerts.add('persistent zombie')
                prev_z = z
                with lock:
                    window = hist.copy()
                    hist.clear()
                totals.update(window)
                for role, records in [('service',[service]), ('worker',workers)]:
                    for rec in records:
                        for k in ('rss','fds'):
                            key = role+'_'+k
                            peaks[key] = max(peaks[key], rec[k])
                        if rec['rss'] > 500_000_000:
                            alerts.add(role+' memory')
                if elapsed >= min(10, a.seconds/4):
                    last = {r['pid']:r for r in workers+[service] if not r['zombie']}
                    baseline = {pid:baseline.get(pid,r) for pid,r in last.items()}
                    for pid,r in last.items():
                        if r['fds']-baseline[pid]['fds'] > 16:
                            alerts.add('fd growth')
                        if r['rss']-baseline[pid]['rss'] > 64_000_000:
                            alerts.add('RSS growth')
                print(json.dumps(dict(t=round(elapsed,2), service=service, workers=workers,
                                      count=window.total(), ms=quantiles(window))), file=log, flush=True)
                time.sleep(min(.5, a.seconds-elapsed))
        finally:
            stop.set()
        for task in tasks:
            task.result()
    totals.update(hist)
    metrics = {}
    for line in control(port, '/metrics').decode().splitlines():
        if line.startswith('blood_browser_worker_'):
            name, value = line.split()
            metrics[name[21:]] = int(value)
    if max(totals, default=0)>2000 or not codes['200'] or codes.total()!=codes['200']:
        alerts.add('slow or unsuccessful request')
    if any(v for k,v in metrics.items() if k not in ('starts_total','recycles_total')):
        alerts.add('worker loss')
    print(json.dumps(dict(seconds=round(time.monotonic()-start,2), codes=codes,
                          ms=quantiles(totals), peaks=peaks, metrics=metrics, alerts=sorted(alerts))))
    return int(bool(alerts))


if __name__ == '__main__':
    # `timeout` must not leave browsers behind.
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('binary', type=Path)
    parser.add_argument('--seconds', type=float, default=600)
    parser.add_argument('--workers', type=int, default=3)
    parser.add_argument('--recycle', type=int, default=200)
    parser.add_argument('--log', type=Path, default=Path('out/robust/soak.jsonl'))
    args = parser.parse_args()
    args.log.parent.mkdir(parents=True, exist_ok=True)
    with args.log.open('w') as stream, serve(args) as (port, p):
        raise SystemExit(soak(args, port, p, stream))
