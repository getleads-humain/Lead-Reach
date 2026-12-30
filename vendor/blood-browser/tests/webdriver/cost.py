"""Interleaved end-to-end loopback WebDriver timings. No browser library or external URL."""
import argparse
from contextlib import contextmanager, ExitStack
from hashlib import sha256
from http.client import HTTPConnection
import json
from math import ceil
import os
from pathlib import Path
import platform
import socket
import statistics
import subprocess
import sys
import time

now = time.perf_counter_ns
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('browser', type=Path)
parser.add_argument('chromedriver', type=Path)
mode = parser.add_mutually_exclusive_group()
mode.add_argument('--experiment', type=Path, help='release build with autospeed prepared-page support')
mode.add_argument('--pool', type=Path, help='release with sequential reuse; time consecutive bursts instead of alternating every turn')
parser.add_argument('--rounds', type=int, default=5)
parser.add_argument('--turns', type=int, default=12)
parser.add_argument('--out', type=Path, required=True)
args = parser.parse_args()
assert args.rounds > 0 and args.turns > 0


def command(port, verb, path, body=None):
    con = HTTPConnection('127.0.0.1', port, timeout=15)
    try:
        con.request(verb, path, body, {'Content-Type': 'application/json'})
        r = con.getresponse()
        value = json.loads(r.read())['value']
        if r.status != 200:
            raise RuntimeError((path, r.status, value.get('error')))
        return value
    finally:
        con.close()


def children(pid):
    f = Path(f'/proc/{pid}/task/{pid}/children')
    return list(map(int,f.read_text().split())) if f.is_file() else []


@contextmanager
def service(label, exe, fold):
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        port = s.getsockname()[1]
    cmd = [str(exe), f'--port={port}']
    env = dict(os.environ)
    env.pop('BLOOD_BROWSER_PAGE_FORK',None)
    env.pop('BLOOD_BROWSER_TOKEN',None)
    if label != 'Chrome':
        cmd.append('--max-sessions=1')
        if label == 'fresh':
            cmd.append('--process-per-page')
        if fold:
            env['BLOOD_BROWSER_PAGE_FORK'] = '1'
    start = now()
    proc = subprocess.Popen(cmd, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                            stderr=subprocess.DEVNULL, env=env)
    try:
        while True:
            if proc.poll() is not None or now() - start > 10_000_000_000:
                raise RuntimeError(label + ' service did not start')
            try:
                if command(port,'GET','/status')['ready']:
                    break
            except OSError:
                pass
            time.sleep(.001)
        yield port, proc.pid, (now()-start)/1e6
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait(timeout=3)


caps = json.dumps({'capabilities': {'alwaysMatch': {
    'browserName': 'chrome', 'goog:chromeOptions': {'args': [
        '--headless', '--no-sandbox', '--disable-background-networking']}}}})
script = json.dumps(dict(script='return document.URL',args=[]))


def turn(label, server):
    port, pid, _ = server
    t0 = now()
    session = command(port,'POST','/session',caps)
    t1 = now()
    path = '/session/' + session['sessionId']
    try:
        doc = command(port,'POST',path+'/execute/sync',script)
        t2 = now()
        assert doc in ('about:blank','data:,'), doc
        assert session['capabilities']['browserName'] == 'chrome'
        direct = children(pid)
        if label == 'prepared':
            assert len(direct) == 1 and children(direct[0]), 'not a prepared page'
        if label in ('exec','Blood','fresh','pool'):
            assert direct, 'missing direct page'
    finally:
        t3 = now()
        result = command(port,'DELETE',path)
        t4 = now()
        assert result is None, result
    return dict(page_pid=direct[0] if len(direct)==1 else None,start=(t1-t0)/1e6,first=(t2-t1)/1e6,usable=(t2-t0)/1e6,
                close=(t4-t3)/1e6,total=(t2-t0+t4-t3)/1e6)


variants = [('Blood',args.browser.resolve(strict=True),False),
            ('Chrome',args.chromedriver.resolve(strict=True),False)]
if args.experiment:
    exp = args.experiment.resolve(strict=True)
    variants += [('exec',exp,False),('prepared',exp,True)]
if args.pool:
    exp = args.pool.resolve(strict=True)
    variants += [('fresh',exp,False),('pool',exp,False)]
samples = []
meta = dict(machine=platform.machine(),cpu=sorted(os.sched_getaffinity(0)),
            builds={k:sha256(p.read_bytes()).hexdigest() for k,p,_ in variants},
            reference=subprocess.check_output([args.chromedriver,'--version'],text=True,timeout=4).strip(),
            rounds=args.rounds,turns=args.turns,burst=bool(args.pool))
print(meta,flush=True)
for r in range(args.rounds):
    with ExitStack() as stack:
        services = {}
        for label, exe, fold in variants:
            services[label] = stack.enter_context(service(label, exe, fold))
        # Rotate every turn, except for the explicit burst experiment.
        # Launching a Chrome session between two turns can exceed the
        # service's idle grace; that would benchmark eviction, not reuse.
        schedule = []
        if args.pool:
            at = r % len(variants)
            for label,_,_ in variants[at:]+variants[:at]:
                schedule.extend((label,i) for i in range(-1,args.turns))
        else:
            for i in range(-1,args.turns):
                at = (i+1+r) % len(variants)
                schedule.extend((label,i) for label,_,_ in variants[at:]+variants[:at])
        last = {}
        for label,i in schedule:
            row = turn(label,services[label])
            if i == -1:
                row['listen'] = services[label][2]
            pid = row.pop('page_pid')
            if label in ('fresh','pool'):
                row['reuse'] = None if pid is None or last.get(label) is None else pid == last[label]
                if label == 'fresh':
                    assert not row['reuse'], 'worker reused in process-per-page mode'
                last[label] = pid
            samples.append(dict(label=label, round=r, index=i, **row))
        print('round',r+1,flush=True)
        args.out.write_text(json.dumps(dict(metadata=meta,samples=samples),indent=2))
for cold in (True,False):
    print('cold' if cold else 'warm','(median / nearest-rank p95, milliseconds)')
    for label,_,_ in variants:
        rows = [s for s in samples if s['label']==label and (s['index']==-1)==cold]
        fields = []
        for field in (['listen'] if cold else [])+['start','first','usable','close','total']:
            values = sorted(x[field] for x in rows)
            fields.append(f'{field}={statistics.median(values):.3f}/{values[ceil(.95*len(values))-1]:.3f}')
        if not cold and label in ('fresh','pool'):
            fields.append(f"same-pid={sum(r['reuse'] is True for r in rows)} indeterminate={sum(r['reuse'] is None for r in rows)}")
        print(label,len(rows),*fields)
