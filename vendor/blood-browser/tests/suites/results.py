"""One vote per stable upstream ID. A candidate can't change the denominator."""
from collections import Counter, defaultdict
import json


def read_journal(journal, interrupted):
    tests = {}
    with journal.open('rb') as f:
        for line in f:
            if not line.endswith(b'\n'):
                # Hard kill during an append: retain the previous running ID.
                break
            test = json.loads(line)
            if test['status'] == 'running':
                test['status'] = interrupted
            tests[test.pop('id')] = test
    return tests


def compare(reference, candidate):
    areas = defaultdict(Counter)
    for name in sorted(reference.keys() | candidate.keys()):
        ref = reference.get(name, {}).get('status', 'missing')
        other = candidate.get(name, {}).get('status', 'missing')
        for area in (name.split('::')[0], 'TOTAL'):
            row = areas[area]
            if ref == 'passed':
                row['reference'] += 1
                row['matched'] += other == 'passed'
                if other != 'passed':
                    row['blood_' + other] += 1
            else:
                row['chrome_' + ref] += 1
    for row in areas.values():
        n = row['reference']
        row['percent'] = round(100 * row['matched'] / n, 2) if n else None
    return areas


def table(areas):
    print('| File | Both / Chrome | % | Chrome non-passes | Blood misses among Chrome passes |')
    print('|---|---:|---:|---|---|')
    for area, row in sorted(areas.items(), key=lambda p: (p[0] == 'TOTAL', p[0])):
        def statuses(prefix):
            return ', '.join(f'{v} {k[len(prefix):]}' for k, v in sorted(row.items())
                             if k.startswith(prefix)) or '—'
        pct = row['percent'] if row['percent'] is not None else '—'
        print(f"| {area} | {row['matched']}/{row['reference']} | {pct} | "
              f"{statuses('chrome_')} | {statuses('blood_')} |")


def combine(paths):
    """Refuse duplicate tests, incomplete sets or changes of reference/build."""
    seen = set()
    merged = None
    for path in paths:
        data = json.loads(path.read_text())
        i, n = map(int, data['shard'].split('/'))
        if not merged:
            count = n
            merged = data
            expected = (data.get('blood', {}).get('sha256') or data['blood']['binary'])
            for side in ('chrome', 'blood'):
                merged[side]['exits'] = [merged[side].pop('exit')]
        else:
            if (n != count or i in seen or
                    data.get('ffmpeg') != merged.get('ffmpeg') or
                    data['chrome'].get('sha256') != merged['chrome'].get('sha256') or
                    (data['blood'].get('sha256') or data['blood']['binary']) != expected or
                    any(data[k] != merged[k] for k in ('suite', 'grep', 'timeout', 'upstream', 'version'))):
                raise ValueError(f'duplicate or incompatible shard: {path}')
            for side in ('chrome', 'blood'):
                if merged[side]['tests'].keys() & data[side]['tests'].keys():
                    raise ValueError(f'overlapping {side} test IDs: {path}')
                merged[side]['tests'].update(data[side]['tests'])
                merged[side]['seconds'] = round(merged[side]['seconds'] + data[side]['seconds'], 2)
                merged[side]['exits'].append(data[side]['exit'])
        seen.add(i)
    if not seen or seen != set(range(1, count + 1)):
        raise ValueError('incomplete shards')
    merged['shard'] = f'all {count}'
    merged['areas'] = compare(merged['chrome']['tests'], merged['blood']['tests'])
    return merged
