"""Summarize complete matrix and recheck runs; never publish raw logs or paths."""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path


def area(suite, name):
    file = name.split('::')[0]
    if suite.startswith('wpt-'):
        return '/'.join(file.split('/')[:2])
    if suite.startswith('selenium'):
        return Path(file).stem.removesuffix('_tests')
    return file.removesuffix('.test.js')


def table(groups):
    print('| Group | Chrome passes | Baseline | Updated | % | Gained | Lost | Timeouts |')
    print('|---|---:|---:|---:|---:|---:|---:|---:|')
    for key in sorted(groups):
        row = groups[key]
        total = row['chrome']
        rate = f"{100 * row['after']/total:.2f}" if total else '—'
        print(f"| {key} | {total} | {row['before']} | {row['after']} | {rate} | "
              f"{row['gained']} | {row['lost']} | {row['timeout']} |")


# Only count the explicit Puppeteer client guard. Never infer support from
# the file name, generic UnsupportedOperation, or a protocol error.
def client_only(report):
    hits = Counter()
    denied = {}
    ambiguous = 0
    sites = Counter()
    guards = {}
    if args.guards:
        proof = json.loads(args.guards.read_text())
        if proof['sha256'] != report['blood']['sha256'] or proof['upstream'] != report['upstream']:
            raise ValueError('guard diagnostics from a different build')
        guards = proof['guards']
    for name, result in report['chrome']['tests'].items():
        if result['status'] != 'passed':
            continue
        error = report['blood']['tests'][name].get('error','').splitlines()
        message = error[0] if error else ''
        if message == ('UnsupportedOperation: CDP support is required for this feature. '
                       'The current browser does not support CDP.'):
            hits[area(report['suite'],name)] += 1
            denied[name] = 'explicit message'
        elif message == 'UnsupportedOperation':
            if name in guards:
                hits[area(report['suite'],name)] += 1
                sites[guards[name]] += 1
                denied[name] = guards[name]
            else:
                ambiguous += 1
    print('## Native Puppeteer: explicit CDP-only client refusals\n')
    print('Both the main table and the per-file table include these as failures.')
    print('The diagnostic denominator removes explicit CDP requirements and')
    print('generic UnsupportedOperation only where a separate run traced the')
    print('same failure to a direct cdpSupported guard. All protocol errors count.\n')
    n = sum(hits.values())
    total = report['areas']['TOTAL']
    remaining = total['reference'] - n
    print(f"* Explicit CDP-only: {n} of {total['reference']} Chrome passes.")
    print(f"* Explicit message: {n-sum(sites.values())}; mapped client guards: {sum(sites.values())}.")
    if sites:
        print('* Guard locations: ' + ', '.join(f'`{site}` ({count})' for site,count in sites.most_common()) + '.')
    print(f"* Unclassified UnsupportedOperation, not excluded: {ambiguous}.")
    if remaining:
        print(f"* Other cases: {total['matched']}/{remaining} "
              f"({100*total['matched']/remaining:.2f}%).")
    print('* Breakdown: ' + ', '.join(f'{name} {count}' for name,count in hits.most_common()) + '.')
    print()
    print('<details><summary>All confirmed CDP-only test names (file::full Mocha title)</summary>')
    print()
    for name,reason in sorted(denied.items()):
        title = name.replace(chr(10), ' ').replace(chr(13), ' ')
        print(f'    {title}  [{reason}]')
    print()
    print('</details>')
    return denied


def outstanding(report, denied):
    misses = Counter()
    timed_out = Counter()
    for test, ref in report['chrome']['tests'].items():
        if ref['status'] != 'passed' or test in denied:
            continue
        row = report['blood']['tests'][test]
        if row['status'] != 'passed':
            path = test.split('::', 1)[0]
            misses[path] += 1
            timed_out[path] += row['status'] == 'timedOut'
    if misses:
        note = ' excluding the verified client guards' if denied else ''
        print(f'Largest remaining files by misses{note} ({sum(misses.values())} misses in all files):')
        print()
        print('| File | Misses | Of which timed out |')
        print('|---|---:|---:|')
        for path, count in sorted(misses.items(), key=lambda row: (-row[1],row[0]))[:12]:
            print(f'| `{path}` | {count} | {timed_out[path]} |')
        print()



parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('baseline', type=Path)
parser.add_argument('candidate', type=Path)
parser.add_argument('--guards', type=Path)
parser.add_argument('--native-only', action='store_true',
                    help='compare two complete Puppeteer runs separately from the six-suite table')
args = parser.parse_args()
suites = ['wpt-classic','wpt-bidi','wpt-interop','selenium','selenium-bidi','puppeteer-native']
if args.native_only:
    suites = ['puppeteer-native']
rows = {}
totals = Counter()
pairs = []
for suite in suites:
    reports = [json.loads((root/suite/'report/results.json').read_text())
               for root in (args.baseline,args.candidate)]
    original, updated = reports
    for k in ('chrome','suite','shard','upstream','grep','timeout','version'):
        if original[k] != updated[k]:
            raise ValueError(f"{suite}: incompatible {k}")
    assert original['shard'].startswith('all ') and not original['grep']
    assert original['suite'] == suite
    assert not pairs or all(x['blood']['sha256'] == y['blood']['sha256']
                            for x,y in zip(pairs[0],reports))
    for data in reports:
        if data['chrome']['tests'].keys() != data['blood']['tests'].keys():
            raise ValueError(f"{suite}: candidate did not collect every reference ID")
        if any(case['status'] == 'missing' for case in data['blood']['tests'].values()):
            raise ValueError(f"{suite}: candidate left unstarted IDs")
    pairs.append(reports)
    groups = defaultdict(Counter)
    for name, result in original['chrome']['tests'].items():
        if result['status'] == 'missing':
            raise ValueError('incomplete reference')
        if result['status'] != 'passed':
            continue
        a,b = [x['blood']['tests'].get(name,{}).get('status','missing') for x in reports]
        before,after = a == 'passed', b == 'passed'
        groups[area(suite,name)].update(chrome=1,before=int(before),after=int(after),
                                        gained=int(after and not before),lost=int(before and not after),
                                        timeout=int(b=='timedOut'))
    rows[suite] = groups
    totals[suite] = sum(groups.values(),Counter())
    assert totals[suite]['before'] == original['areas']['TOTAL']['matched']
    assert totals[suite]['after'] == updated['areas']['TOTAL']['matched']

print('# WebDriver full comparisons, 24 December\n')
print(f"Reference: {pairs[0][0]['version']}.")
print('Generated by report.py. See [method and limitations](../../docs/WEBDRIVER.md).')
print('Counts use the same Chrome-passing IDs throughout. Gains and losses compare')
print('individual outcomes, not necessarily causal changes. Timeouts are a subset')
print('of updated misses. Groups without any reference passes are omitted.\n')
for label, report in zip(('Baseline','Updated'), pairs[0]):
    print(f"* {label}: {report['commit'][:8]}, SHA256 `{report['blood']['sha256']}`")
print()
table(totals)
print()
denied = client_only(pairs[-1][1])
for old,new in pairs:
    suite = old['suite']
    print(f'\n## {suite}\n')
    print(f"{old['upstream'][0]} at {old['upstream'][1][:12]}, {old['shard']} shards, "
          f"{old['timeout']} s limit. Summed elapsed time in seconds: "
          f"reference {old['chrome']['seconds']}, baseline {old['blood']['seconds']}, "
          f"updated {new['blood']['seconds']}.\n")
    if old['blood']['sha256'] == new['blood']['sha256']:
        changes = []
        both = 0
        for name, ref in new['chrome']['tests'].items():
            if ref['status'] != 'passed':
                continue
            a, b = [v['blood']['tests'][name]['status'] for v in (old, new)]
            if a == b == 'passed':
                both += 1
            if (a == 'passed') != (b == 'passed'):
                changes.append(f'{a} → {b}: {name}')
        print(f'Same binary: {both} matched twice, {len(changes)} changed pass status.\n')
        for change in sorted(changes):
            print('    ' + ' '.join(change.splitlines()))
        print()
    outstanding(new, denied if suite == 'puppeteer-native' else {})
    table(rows[suite])
