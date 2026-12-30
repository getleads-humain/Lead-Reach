#!/usr/bin/env python3
"""Compare complete tests/suites/run results against one immutable Chrome control.

Usage: python3 -B tests/platform/compare.py BEFORE/results.json AFTER/results.json
"""
import argparse
from collections import Counter, defaultdict
from pathlib import Path
import json


def load(path, count_interrupted=False):
    data = json.loads(path.read_text())
    reference = data['chrome']['tests']
    if not reference or set(reference) != set(data['blood']['tests']):
        raise ValueError(f'{path}: empty or different test inventories')
    for side in ('chrome', 'blood'):
        statuses = Counter(t['status'] for t in data[side]['tests'].values())
        if statuses['missing'] or statuses['running'] or (statuses['interrupted'] and not count_interrupted):
            raise ValueError(f'{path}: incomplete {side} ({statuses})')
    return data


def comparison(a, b):
    for k in ('suite', 'shard', 'grep', 'timeout', 'version', 'upstream', 'ffmpeg'):
        if a.get(k) != b.get(k):
            raise ValueError('different selections: ' + k)
    if a['chrome'] != b['chrome']:
        raise ValueError('not the same reference')
    rows = defaultdict(Counter)
    changes = {1: [], -1: []}
    for name, result in sorted(a['chrome']['tests'].items()):
        yes = result['status'] == 'passed'
        x, y = [int(yes and data['blood']['tests'][name]['status'] == 'passed') for data in (a, b)]
        if x != y:
            changes[y - x].append(name)
        for key in (name.split('::')[0], 'TOTAL'):
            rows[key].update(ids=1, ref=int(yes), before=x, after=y, gained=int(y > x), lost=int(y < x))
    for label, data in [('before', a), ('after', b)]:
        total = data['areas']['TOTAL']
        if (total['reference'], total['matched']) != (rows['TOTAL']['ref'], rows['TOTAL'][label]):
            raise ValueError('journal and runner totals disagree')
    return rows, changes


def table(rows):
    print('| File | IDs | Chrome passed | Before | After | Gained | Lost |')
    print('|---|---:|---:|---:|---:|---:|---:|')
    for name in sorted(rows, key=lambda x: (x == 'TOTAL', x)):
        values = [rows[name][k] for k in ('ids', 'ref', 'before', 'after', 'gained', 'lost')]
        print('| ' + name.replace('|', '&#124;') + ' | ' + ' | '.join(map(str, values)) + ' |')


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('before', type=Path)
    p.add_argument('after', type=Path)
    p.add_argument('--changes', type=Path, help='local JSON file for investigating individual flips')
    p.add_argument('--count-interrupted', action='store_true',
                   help='accept final interrupted verdicts as non-passes, never retry')
    args = p.parse_args()
    a, b = load(args.before, args.count_interrupted), load(args.after, args.count_interrupted)
    rows, changes = comparison(a, b)
    print(f"### {a['suite']}: {a['commit'][:8]} → {b['commit'][:8]}\n")
    for data in (a, b):
        for side in ('chrome', 'blood'):
            n = sum(t['status'] == 'interrupted' for t in data[side]['tests'].values())
            if n:
                print(f"{data['commit'][:8]} {side}: {n} interrupted, counted as non-passes.\n")
    table(rows)
    if args.changes:
        args.changes.write_text(json.dumps(changes, indent=2))
