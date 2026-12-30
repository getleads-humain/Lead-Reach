"""Compare two release jsprobe binaries using the pinned full execution suite."""
import argparse
import json
from pathlib import Path
import sys

repo = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(repo/'tests/test262'))
import run


def measure(probe, report, jobs):
    # The standard driver, with no change to deadlines, feature filters
    # or error handling. Only the executable path differs between runs.
    run.ENGINE = probe
    sys.argv = ['run.py', '--full', '--no-build', '--jobs', str(jobs), '--report', str(report)]
    run.main()


def read(path):
    report = json.loads(path.read_text())
    if not report['full'] or report['shard'] != '0/1' or report['pin'] != run.PIN:
        raise ValueError(f'not a complete report at the pinned revision: {path}')
    totals = report['directories']['.']
    cases = {(name, mode): status for name, mode, status, ns in report['failures']}
    if totals['fail'] != len(cases) or totals.get('skip', 0):
        raise ValueError(f'inconsistent report: {path}')
    return totals['pass'] + len(cases), cases


def rerun(probe, changed):
    run.ENGINE = probe
    results = {}
    for key in changed:
        case, = [v for v in run.variants(run.SUITE/'test'/key[0]) if v[1] == key[1]]
        name, mode, status, ns = run.batch([case])[0]
        results[key] = status[:400]
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('baseline',type=Path)
    parser.add_argument('candidate',type=Path)
    parser.add_argument('directory',type=Path)
    parser.add_argument('--jobs',type=int,default=6)
    parser.add_argument('--reports-only',action='store_true',help='compare already completed runs')
    args = parser.parse_args()
    args.directory.mkdir(parents=True,exist_ok=True)
    old = args.directory/'baseline.json'
    new = args.directory/'candidate.json'
    probes = [args.baseline.resolve(),args.candidate.resolve()]
    if not args.reports_only:
        for probe, path in zip(probes,[old,new]):
            if path.exists():
                parser.error(f'refusing to overwrite {path}')
            measure(probe,path,args.jobs)
    total,a = read(old)
    other,b = read(new)
    if total != other:
        parser.error('variant counts differ')
    print(f'{total} variants, {total-len(a)} -> {total-len(b)} passed')
    print(f'{len(a.keys()-b.keys())} new passes, {len(b.keys()-a.keys())} lost passes')
    changed = sorted(k for k in a.keys()|b.keys() if a.get(k) != b.get(k))
    print(f'{len(changed)} changed statuses (including error messages)',flush=True)
    # A single isolated replay of each difference helps identify clock
    # noise. Never substitute its result into either complete report.
    if len(changed) > 100:
        return 1
    before,after = (rerun(probe,changed) for probe in probes)
    for k in changed:
        print(*k, 'original:', a.get(k,'pass')[:100], '->', b.get(k,'pass')[:100],
              'replay:',before[k][:100], '->',after[k][:100])
    return int(bool(changed))


if __name__ == '__main__':
    sys.exit(main())
