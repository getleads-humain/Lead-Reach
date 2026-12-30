#!/usr/bin/env python3
"""Run the pinned suite. Modes count separately. Shards are zero-based, by file."""
import argparse
import collections
import concurrent.futures
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import yaml

ROOT = Path(__file__).resolve().parents[2]
PIN = '3bdf15a6e251c469fea90cc613486b84272785a7'
SUITE = ROOT / 'third_party/checkouts/test262'
ENGINE = ROOT / 'out/jsprobe'
SKIP = {'SharedArrayBuffer', 'Atomics', 'Atomics.waitAsync',
        'source-phase-imports', 'import-defer'}
META = re.compile(r'/\*---(.*?)---\*/', re.S)


def prepare(build=True):
    if not SUITE.exists():
        SUITE.mkdir(parents=True)
        subprocess.run(['git', 'init', '-q'], cwd=SUITE, check=True)
        subprocess.run(['git', 'fetch', '--depth=1', 'https://github.com/tc39/test262.git', PIN],
                       cwd=SUITE, timeout=180, check=True)
        subprocess.run(['git', 'checkout', '--detach', 'FETCH_HEAD'], cwd=SUITE, check=True)
    head = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=SUITE, text=True).strip()
    if head != PIN:
        raise SystemExit(f'Expected test262 {PIN}, found {head} in {SUITE}')
    ENGINE.parent.mkdir(exist_ok=True)
    if not build:
        if not ENGINE.is_file():
            raise SystemExit(f"Build {ENGINE} before using --no-build")
        return
    subprocess.run(['blood', 'build', 'jsprobe.main', '-o', ENGINE], cwd=ROOT, timeout=300, check=True)


def variants(path):
    match = META.search(path.read_text(encoding='utf-8', errors='replace'))
    if not match:
        raise ValueError(f'No metadata: {path}')
    meta = yaml.load(match.group(1), Loader=getattr(yaml, 'CSafeLoader', yaml.SafeLoader))
    flags = meta.get('flags', [])
    neg = meta.get('negative', {})
    why = sorted(SKIP.intersection(meta.get('features', [])))
    modes = ['sloppy', 'strict']
    if 'module' in flags:
        modes = ['module']
    elif 'onlyStrict' in flags:
        modes = ['strict']
    elif 'noStrict' in flags or 'raw' in flags:
        modes = ['sloppy']
    harness = [] if 'raw' in flags else ['sta.js', 'assert.js']
    if 'async' in flags:
        harness.append('doneprintHandle.js')
    harness.extend(meta.get('includes', []))
    for mode in modes:
        items = [str(path), mode, neg.get('phase', ''), neg.get('type', ''),
                 'async' if 'async' in flags else 'sync']
        items.extend(str(SUITE / 'harness' / name) for name in harness)
        yield str(path.relative_to(SUITE / 'test')), mode, '\t'.join(items), why


def batch(cases):
    results = []
    with tempfile.TemporaryDirectory() as work:
        manifest = Path(work) / 'cases'
        while cases:
            manifest.write_text(''.join(c[2] + '\n' for c in cases))
            try:
                proc = subprocess.run([ENGINE, manifest], capture_output=True, timeout=3 + len(cases))
                output = proc.stdout
                failure = f'exit {proc.returncode}: ' + proc.stderr.decode(errors='replace')[:240]
            except subprocess.TimeoutExpired as e:
                output = e.stdout or b''
                failure = 'timeout'
            for line in output.splitlines():
                try:
                    ns, msg = line.split(b'\t', 1)
                    result = (json.loads(msg), int(ns))
                except (ValueError, UnicodeError):
                    break
                results.append((*cases[0][:2], *result))
                cases = cases[1:]
            if cases:
                results.append((*cases[0][:2], failure, 0))
                cases = cases[1:]
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('paths', nargs='*', default=[])
    parser.add_argument('--full', action='store_true', help='all trees by default; try even unsupported features and modules')
    parser.add_argument('--no-build', action='store_true', help='reuse out/jsprobe across parallel shards')
    parser.add_argument('--shard', default='0/1')
    parser.add_argument('--jobs', type=int, default=min(6, os.cpu_count() or 1))
    parser.add_argument('--batch', type=int, default=16)
    parser.add_argument('--report', type=Path, default=ROOT / 'out/test262.json')
    args = parser.parse_args()
    i, n = map(int, args.shard.split('/'))
    if not 0 <= i < n or min(args.jobs, args.batch) < 1:
        parser.error('need 0 <= i < n and positive jobs and batch')
    prepare(not args.no_build)
    if not args.paths:
        args.paths = ['.'] if args.full else ['language', 'built-ins']
    files = set()
    for path in args.paths:
        p = SUITE / 'test' / path
        if not p.exists():
            parser.error(f'no such directory or file: {path}')
        files.update(p.rglob('*.js') if p.is_dir() else [p])
    selected = sorted(p for p in files if not p.name.endswith('_FIXTURE.js'))[i::n]
    if not selected:
        parser.error('empty shard')
    counts = collections.defaultdict(collections.Counter)
    skipped = collections.Counter()
    failures = []
    cases = []

    def record(name, state):
        for d in Path(name).parents:
            counts[str(d)][state] += 1

    for p in selected:
        for case in variants(p):
            if case[3] and not args.full:
                skipped.update(case[3])
                record(case[0], 'skip')
            else:
                cases.append(case)
    chunks = [cases[j:j + args.batch] for j in range(0, len(cases), args.batch)]
    with concurrent.futures.ThreadPoolExecutor(args.jobs) as pool:
        for results in pool.map(batch, chunks):
            for name, mode, status, ns in results:
                record(name, 'pass' if status == 'pass' else 'fail')
                if status != 'pass':
                    failures.append([name, mode, status[:400], ns])
    report = dict(pin=PIN, full=args.full, shard=args.shard, paths=args.paths, directories=counts,
                  skipped=skipped, failures=failures)
    args.report.write_text(json.dumps(report, indent=2, sort_keys=True) + '\n')
    for d, c in sorted(counts.items()):
        if d.count('/') <= 1 or d in args.paths:
            total = c['pass'] + c['fail']
            print(f"{d}: {c['pass']}/{total} passed; {c['skip']} skipped")
    return int(bool(failures))


if __name__ == '__main__':
    raise SystemExit(main())
