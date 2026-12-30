"""Combine complete, disjoint full-suite shards and emit a reproducible Markdown table."""
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path
import run


def summarize(folder):
    dirs = defaultdict(Counter)
    failures = []
    seen = set()
    for i in range(4):
        data = json.loads((folder / f'shard-{i}.json').read_text())
        if (data['pin'], data['shard'], data['paths'], data['full']) != (run.PIN, f'{i}/4', ['.'], True):
            raise ValueError(f'wrong suite or shard {i}')
        for path, counts in data['directories'].items():
            dirs[path].update(counts)
        for row in data['failures']:
            key = tuple(row[:2])
            if key in seen:
                raise ValueError(f'duplicate failure {key}')
            seen.add(key)
            failures.append(row)
    if dirs['.']['fail'] != len(failures) or dirs['.']['skip']:
        raise ValueError('inconsistent counts or skipped variants')
    failures.sort()
    (folder / 'combined.json').write_text(json.dumps(dict(pin=run.PIN, directories=dirs, failures=failures), indent=2))
    rows = ['| Directory | Passed | Failed | Pass rate |', '|---|---:|---:|---:|']
    deep = rows.copy()
    for d, c in sorted(dirs.items()):
        n = c['pass'] + c['fail']
        label = 'All' if d == '.' else f'`{d}`'
        row = f"| {label} | {c['pass']:,} | {c['fail']:,} | {100*c['pass']/n:.2f}% |"
        (deep if d.count('/') > 1 else rows).append(row)
    rows += ['', '<details><summary>Nested directories</summary>', '', *deep, '', '</details>', '']
    (folder / 'rates.md').write_text('\n'.join(rows))
    print(rows[2])
    return int(bool(failures))


if __name__ == '__main__':
    sys.exit(summarize(Path(sys.argv[1])))
