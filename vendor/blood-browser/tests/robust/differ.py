#!/usr/bin/env python3
"""The same scripts on two builds must give the same results.

    timeout 75 python3 tests/robust/differ.py /tmp/bb /tmp/bbgc --seconds 60 --shard 1/4

With one of stress.sh as the second, a value that was collected too early shows even when nothing traps.
"""
import sys
import signal
import argparse
from collections import Counter
import json
from pathlib import Path
import random
from time import monotonic

import scripts
from run import shard
from worker import Worker

# What a program left behind, as text; functions and errors by name only. No clocks, no stacks.
RESULT = '''(()=>{const seen=new Set();const show=(v,d)=>{try{if(v===null||typeof v!=="object"&&typeof v!=="function")return typeof v+":"+String(v).slice(0,200);
if(seen.has(v)||d>3)return "again";seen.add(v);if(v instanceof Error)return v.name;
const k=Reflect.ownKeys(v).slice(0,40);return Object.prototype.toString.call(v)+"{"+k.map(k=>{const p=Object.getOwnPropertyDescriptor(v,k);return String(k)+"="+(p&&"value" in p?show(p.value,d+1):"accessor")}).join()+"}"}catch(e){return "!"+(e&&e.name)}};
T=99;return [[a,b,c,d,f,g,globalThis.x,V,L].map(v=>show(v,0)),document.body.innerHTML.slice(0,4000)]})()'''


def ask(pool, binary, job):
    w = pool.get(binary) or Worker(binary)
    pool[binary] = w
    try:
        head, body = w.ask(job, 6)
        w.count += 1
        if w.count >= 50:
            w.close()
            del pool[binary]
        # Limits strike at different moments.
        if any('limit' in n or 'timed out' in n or 'gave up' in n for n in head['notes']+[head['message']]):
            return None
        return head['fail'], body.decode(errors='replace')
    except Exception as e:
        w.close()
        pool.pop(binary, None)
        return 'died', repr(e)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('one', type=Path)
    p.add_argument('two', type=Path)
    p.add_argument('--seed', type=int, default=1)
    p.add_argument('--shard', type=shard, default='1/1')
    p.add_argument('--seconds', type=float, default=60)
    p.add_argument('--out', type=Path, default=Path('out/robust/differ'))
    a = p.parse_args()
    a.out.mkdir(parents=True, exist_ok=True)
    pool, counts = {}, Counter()
    stop, i = monotonic()+a.seconds, a.shard[0]
    while monotonic() < stop:
        r = random.Random(f'{a.seed}/{i}')
        kind = r.choice(['program', 'program', 'api'])
        body, source = getattr(scripts, kind)(r)
        blocks = [source, 'var a,b,c,d,f,g'] if kind == 'api' else source
        job = dict(what='Evaluate', url='https://x.invalid/', timeout_ms=3000, source=RESULT, width=128, height=96, allow_file=False,
                   proxy='http://127.0.0.1:1', html=body + ''.join('\n<script>' + b.replace('</', '<\\/') + '\n</script>' for b in blocks))
        one, two = ask(pool, a.one, job), ask(pool, a.two, job)
        if one is None or two is None:
            counts['limit'] += 1
        elif one == two:
            counts['same'] += 1
        # Random numbers, clocks and network timing differ by themselves.
        elif ask(pool, a.one, job) != one:
            counts['unsteady'] += 1
        else:
            counts['different'] += 1
            (a.out/f'{a.seed}-{i}.json').write_text(json.dumps(dict(one=one, two=two, job=job), indent=1))
            print(i, kind, flush=True)
        i += a.shard[1]
    for w in pool.values():
        w.close()
    print(json.dumps(counts))
    return int(bool(counts['different']))


if __name__ == '__main__':
    # `timeout` must not leave browsers behind.
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
    raise SystemExit(main())
