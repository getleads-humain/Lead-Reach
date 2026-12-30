"""Replay lost IDs on immutable releases. Never update a suite verdict."""
import argparse
from collections import defaultdict
import hashlib
import json
from pathlib import Path
import runpy
import signal
import subprocess
from types import SimpleNamespace
from history import SCHEDULE, repro, HISTORY
from matrix import HERE, OUT, ROOT

runner = runpy.run_path(str(HERE/'run'))


def probe(rev, suite, names, binary, path):
    key = runner['SUITES'][suite]
    pattern = '|'.join(sorted({repro(suite, test) for test in names}))
    path.mkdir(parents=True, exist_ok=False)
    budget = SCHEDULE[suite][0]
    opt = SimpleNamespace(suite=suite, key=key, i=1, n=1, shard='1/1', resume=False,
                          grep=pattern, timeout=budget, workers=1, out=path, media=None)
    root = runner['prepare'](key)
    if key == 'pw' and not suite.startswith(('journey-', 'demo-')):
        runner['hook_pw'](root)
    if key in ('py', 'pw'):
        opt.media = runner['media_tool'](key, root)
    result = runner['run_side'](opt, root, 'blood', binary, runner['watch'])
    result.update(revision=rev, suite=suite, grep=pattern)
    (path/'probe.json').write_text(json.dumps(result, indent=2))
    # A short upstream ID can match extra tests. Ignore those here. Missing
    # or unstarted outcomes can never prove a bisection boundary.
    return {test: result['tests'].get(test, {}).get('status', 'missing') for test in names}


def verdict(statuses):
    if not statuses or any(s not in ('passed', 'failed', 'timedOut') for s in statuses):
        return '?'
    return ('pass' if all(s == 'passed' for s in statuses) else
            'fail' if all(s == 'failed' for s in statuses) else
            'timeout' if all(s == 'timedOut' for s in statuses) else 'mixed')


def boundary(chain, observations):
    # The full run and two endpoint probes are independent. Require a
    # stable, adjacent good/bad pair; report the merge, not a guessed author.
    if observations[0] != 'pass' or observations[-1] not in ('fail', 'timeout'):
        return 'unstable or incomplete'
    for i, status in enumerate(observations[1:], 1):
        if status != 'pass':
            if status in ('fail', 'timeout') and all(s == status for s in observations[i:]):
                return f'first bad main {chain[i][:8]} ({status})'
            break
    return 'unresolved interval'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('old')
    parser.add_argument('new')
    parser.add_argument('--builds', type=Path, default=ROOT/'out')
    parser.add_argument('--suite', choices=SCHEDULE)
    parser.add_argument('--repeat', type=int, default=2)
    a = parser.parse_args()
    if a.repeat < 2:
        parser.error('need at least two independent probes')
    commits = subprocess.check_output(['git', 'rev-list', '--first-parent', 'origin/main'],
                                      cwd=ROOT, text=True).splitlines()[::-1]
    old, new = [json.loads((HISTORY/f'{v}.json').read_text()) for v in (a.old, a.new)]
    chain = commits[commits.index(old['commit']):commits.index(new['commit'])+1]
    if len(chain) < 2:
        parser.error('invalid main interval')
    target = OUT / a.new
    grouped = defaultdict(list)
    for suite, _, test, _ in json.loads((target/'lost.json').read_text()):
        if a.suite is None or suite == a.suite:
            grouped[suite].append(test)
    probes = target/'diagnostics'
    observations = []
    for rev in chain:
        binary = (a.builds/rev[:8]).resolve()
        results = {}
        observations.append(results)
        if not binary.exists() and rev not in (chain[0], chain[-1]):
            print('not built', rev[:8])
            continue
        with binary.open('rb') as f:
            sha = hashlib.file_digest(f, 'sha256').hexdigest()
        for release in (old, new):
            if release['commit'] == rev and sha != release['binary']:
                raise ValueError(f'wrong binary {rev}')
        for suite, names in grouped.items():
            runs = []
            for i in range(a.repeat):
                path = probes / sha / suite / str(i)
                record = path/'probe.json'
                if record.exists():
                    d = json.loads(record.read_text())
                    if d['revision'] != rev:
                        raise ValueError('incompatible probe')
                    runs.append({k: d['tests'].get(k, {}).get('status', 'missing') for k in names})
                else:
                    runs.append(probe(rev, suite, names, binary, path))
            for name in names:
                results[suite + ':' + name] = verdict([r[name] for r in runs])
    notes = {}
    for key in observations[0]:
        statuses = [r.get(key, '?') for r in observations]
        notes[key] = boundary(chain, statuses) + '; ' + ', '.join(
            c[:8] + ' ' + s for c,s in zip(chain, statuses) if s != '?')
    probes.mkdir(exist_ok=True)
    (probes / ((a.suite or 'all')+'.json')).write_text(json.dumps(notes, indent=2)+'\n')
    print(len(notes), 'diagnoses in', probes)


if __name__ == '__main__':
    signal.signal(signal.SIGTERM, runner['terminate'])
    main()
