#!/usr/bin/env python3
"""Measure a cold compiler invocation, not package fetch or a warm incremental build.

Run at the checkout you want to measure after blood pkg fetch. Output is
a *new* directory outside the repository. No existing caches are removed.
"""
import argparse
import json
import os
from pathlib import Path
import resource
import subprocess
import time

root = Path(__file__).resolve().parents[2]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('--target', default='pkg/app')
    parser.add_argument('--jobs', type=int)
    parser.add_argument('--opt', choices='0123sz')
    parser.add_argument('--lto', choices=['off', 'thin', 'full'])
    parser.add_argument('--disposable', action='store_true', help='skip publishing incremental state')
    parser.add_argument('--symbols', action='store_true')
    parser.add_argument('--timeout', type=int, default=1200)
    args = parser.parse_args()
    out = args.out.resolve()
    if out.is_relative_to(root) or out.exists():
        parser.error('choose a new directory outside the repository')
    if args.timeout <= 0:
        parser.error('expected a positive timeout in seconds')
    if args.jobs is not None and not 1 <= args.jobs <= 64:
        parser.error('expected 1..64 workers')
    out.mkdir(parents=True, mode=0o700)
    env = os.environ.copy()
    env['BLOOD_OBJ_CACHE'] = str(out / 'objects')
    (out / 'objects').mkdir(mode=0o700)
    env['BLOOD_LIBLLVM_TRACE'] = '1'
    if args.jobs:
        env['BLOOD_JOBS'] = str(args.jobs)
    env['BLOOD_QUERY_V2_COLD'] = '1' if args.disposable else '0'
    trace = out / 'trace.json'
    exe = out / 'program'
    cmd = ['blood', '--db', str(out / 'db'), 'build', args.target, '--release',
           '--self-profile', '--self-profile-trace', str(trace), '-o', str(exe)]
    if args.opt:
        cmd.extend(['--opt', args.opt])
    if args.lto:
        cmd.extend(['--lto', args.lto])
    if args.symbols:
        cmd.append('--symbols')
    print(' '.join(cmd), flush=True)
    metadata = dict(target=args.target, jobs=env.get('BLOOD_JOBS', 'auto'),
                    threads=env.get('BLOOD_THREADS', 'auto'),
                    cc=Path(env['BLOOD_CC']).name if env.get('BLOOD_CC') else 'auto',
                    release_cc=env.get('BLOOD_RELEASE_CC', 'auto'),
                    keep_symbols=env.get('BLOOD_KEEP_SYMS') == '1',
                    dirty=bool(subprocess.check_output(['git', 'status', '--porcelain'], cwd=root)),
                    disposable=args.disposable, symbols=args.symbols, opt=args.opt, lto=args.lto,
                    version=subprocess.check_output(['blood', '--version'], text=True).strip(),
                    revision=subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=root, text=True).strip())
    if hasattr(os, 'sched_getaffinity'):
        metadata['cpus'] = len(os.sched_getaffinity(0))
    with (out / 'compiler.log').open('wb') as log:
        before = resource.getrusage(resource.RUSAGE_CHILDREN)
        start = time.monotonic()
        subprocess.run(cmd, cwd=root, env=env, stdout=log, stderr=subprocess.STDOUT,
                       timeout=args.timeout, check=True)
        elapsed = time.monotonic() - start
        after = resource.getrusage(resource.RUSAGE_CHILDREN)
    def sec(v):
        return round(v, 3)

    metadata.update(wall=sec(elapsed), user=sec(after.ru_utime-before.ru_utime),
                    system=sec(after.ru_stime-before.ru_stime), binary_bytes=exe.stat().st_size,
                    maxrss=after.ru_maxrss)
    # Durations nest: lib_llvm is part of emit. These are elapsed seconds,
    # not CPU time. ru_maxrss is in KiB on Linux, bytes on macOS.
    stages = []
    for e in json.loads(trace.read_text())['traceEvents']:
        if e['ph'] == 'X' and e['dur'] >= 100000:
            stages.append(dict(name=e['name'], start=sec(e['ts']/1e6), seconds=sec(e['dur']/1e6),
                               peak_bytes=e.get('args', {}).get('rss_peak_bytes')))
    report = json.dumps(dict(**metadata, stages=stages), indent=2)
    (out / 'report.json').write_text(report+'\n')
    print(report)


if __name__ == '__main__':
    main()
