"""Aggregate testlab WPT output by wrapper, counting each manifest variant."""
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit


def family(test):
    path = urlsplit(test['id']).path
    for name in ['worker','sharedworker','serviceworker','window','any']:
        if path.endswith('.' + name + '.html'):
            return '.' + name
    return 'HTML/XHTML'


def table(rows, group):
    print('|Group|Pass|Rate|Fail|Timeout|Error|Crash|Reported subtests|')
    print('|---|---:|---:|---:|---:|---:|---:|---:|')
    for key in sorted({group(t) for t in rows}) + ['All']:
        selected = [t for t in rows if key == 'All' or group(t) == key]
        n = len(selected)
        good = sum(t['pass'] for t in selected)
        counts = [sum(t['status'] == status for t in selected) for status in ('timeout','error','crash')]
        subs = sum(t.get('total',0) for t in selected)
        ok = sum(t.get('passed',0) for t in selected)
        print(f'|{key}|{good}/{n}|{good/n:.1%}|{n-good-sum(counts)}|{counts[0]}|{counts[1]}|{counts[2]}|{ok}/{subs}|')
    print()


if __name__ == '__main__':
    report = json.loads(Path(sys.argv[1]).read_text())
    rows = report['results']
    assert len(rows) == report['total'] and all(row['kind']=='harness' for row in rows)
    print(f"Manifest {report['manifest']}, {report['ms']/1000:.2f} seconds.\n")
    table(rows, lambda t: t['category'])
    table(rows, family)
