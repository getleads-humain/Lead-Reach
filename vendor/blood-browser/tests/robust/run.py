#!/usr/bin/env python3
"""Exercise a Linux release binary via the same framed jobs used by serve."""
import sys
import signal
import argparse
import base64
from collections import Counter
import json
from pathlib import Path
import random
import re
import wire
from time import monotonic, sleep

from cases import TARGETS, generate
from worker import Pool


def shard(s):
    i, n = map(int, s.split('/'))
    if not 1 <= i <= n:
        raise argparse.ArgumentTypeError('need 1 <= i <= n')
    return i, n


def schedule(seed, partition, targets):
    i, n = partition
    for_round = []
    last = -1
    index = i - 1
    while True:
        round_no, at = divmod(index, len(targets))
        if last != round_no:
            last = round_no
            for_round = targets[:]
            random.Random(f'{seed}/{round_no}').shuffle(for_round)
        yield index, for_round[at], (seed << 40) + index
        index += n


def run(pool, case):
    # No external origins. Unexpected loads go to a closed local proxy.
    job = dict(width=128, height=96, timeout_ms=600)
    job.update(case['job'])
    job.update(allow_file=False, proxy='http://127.0.0.1:1')
    if 'wire' in case:
        with wire.listener(case, job) as srv:
            result = pool.run(job)
            # The answer can overtake the server thread's own count of what it sent.
            for _ in range(50):
                if srv.sent or case['wire'] not in wire.KINDS:
                    break
                sleep(.002)
        result.update(connects=srv.connects, sent=srv.sent)
        if not srv.connects or (case['wire'] in wire.KINDS and not srv.sent):
            result.setdefault('bug', 'fixture')
        return result
    return pool.run(job)


def signature(out):
    msg = out.get('error', '')
    # Keep trap locations, not ASLR addresses.
    trap = re.search(r'blood trap: [^\n]+', msg)
    return out.get('bug'), trap[0] if trap else ''


def ddmin(s, accept):
    chunks = 2
    while s:
        step = (len(s)+chunks-1)//chunks
        for i in range(0, len(s), step):
            candidate = s[:i]+s[i+step:]
            if accept(candidate):
                s = candidate
                chunks = max(2, chunks-1)
                break
        else:
            if step == 1:
                break
            chunks *= 2
    return s


def reduce_case(pool, case, result, until, save):
    # Always minimize in fresh workers. Keep the original if history matters.
    count = 0

    def accepts(candidate):
        nonlocal count
        if monotonic() >= until or count >= 200:
            raise TimeoutError()
        count += 1
        pool.close()
        if signature(run(pool, candidate)) != signature(result):
            return False
        save(candidate)
        return True

    try:
        if not accepts(case):
            return
        if 'data' in case:
            ddmin(base64.b64decode(case['data']), lambda b: accepts(dict(case, data=base64.b64encode(b).decode())))
            return
        job = case['job'].copy()
        for k in list(job):
            if k not in ('what', 'html', 'url'):
                trial = job.copy()
                del trial[k]
                if accepts(dict(case, job=trial)):
                    job = trial
        for k in sorted(job, key=lambda x: -len(str(job[x]))):
            if k != 'what' and isinstance(job[k], str):
                # Whole lines first: scripts have one statement a line.
                lines = ddmin(job[k].splitlines(True), lambda v: accepts(dict(case, job={**job, k: ''.join(v)})))
                job[k] = ''.join(lines)
                job[k] = ddmin(job[k], lambda v: accepts(dict(case, job={**job, k: v})))
    except TimeoutError:
        pass
    finally:
        pool.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('binary', type=Path)
    parser.add_argument('--seed', type=int, default=1)
    parser.add_argument('--shard', type=shard, default='1/1')
    parser.add_argument('--seconds', type=float, default=60)
    parser.add_argument('--cases', type=int)
    parser.add_argument('--batch', type=int, default=64)
    parser.add_argument('--targets', help='comma-separated names')
    parser.add_argument('--out', type=Path, default=Path('out/robust'))
    parser.add_argument('--replay', type=Path)
    parser.add_argument('--shrink-seconds', type=float, default=8)
    a = parser.parse_args()
    pool = Pool(a.binary.resolve(), a.batch)
    try:
        if a.replay:
            res = run(pool, json.loads(a.replay.read_text())['case'])
            print(json.dumps(res))
            return int('bug' in res)
        choices = TARGETS + wire.KINDS
        targets = a.targets.split(',') if a.targets else choices
        unknown = set(targets)-set(choices)
        if unknown:
            parser.error(f'unknown targets {unknown}; choose from {choices}')
        start = monotonic()
        stop = start + a.seconds
        kinds, bugs, statuses = Counter(), Counter(), Counter()
        out = a.out / f'{a.seed}-{a.shard[0]}of{a.shard[1]}'
        out.mkdir(parents=True, exist_ok=True)
        seen = set()
        with (out/'run.jsonl').open('w', buffering=1) as log:
            for count, (i, kind, seed) in enumerate(schedule(a.seed, a.shard, targets)):
                if monotonic() >= stop or count == a.cases:
                    break
                case = wire.case(kind, seed) if kind in wire.KINDS else generate(kind, seed)
                res = run(pool, case)
                kinds[kind] += 1
                statuses[res.get('status', 'no-answer')] += 1
                row = dict(index=i, seed=seed, kind=kind, **res)
                print(json.dumps(row), file=log)
                if 'bug' in res:
                    bugs[res['bug']] += 1
                    path = out/f'{kind}-{i}.json'
                    print(path, res, flush=True)

                    def save(c):
                        temp = path.with_suffix('.tmp')
                        temp.write_text(json.dumps(dict(row, case=c), indent=2)+'\n')
                        temp.replace(path)

                    save(case)
                    sig = (kind, signature(res))
                    if sig not in seen:
                        seen.add(sig)
                        reduce_case(pool, case, res, min(stop, monotonic()+a.shrink_seconds), save)
        print(json.dumps(dict(cases=kinds.total(), seconds=round(monotonic()-start, 2),
                              bugs=bugs, outcomes=statuses, targets=kinds)))
        return int(bool(bugs))
    finally:
        pool.close()


if __name__ == '__main__':
    # `timeout` must not leave browsers behind.
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
    raise SystemExit(main())
