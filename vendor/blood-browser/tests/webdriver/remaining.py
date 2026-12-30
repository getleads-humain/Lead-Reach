"""Finish only unstarted pytest IDs after a watchdog stopped between tests.

Supply paths to completed paired results.json files. Keep the original result
and journals intact. Re-run the report command after completing any tails.
"""
import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import runpy
import sys
import time
from types import SimpleNamespace

suites = Path(__file__).resolve().parents[1] / "suites"
sys.path.insert(0, str(suites))
runner = runpy.run_path(str(suites / 'run'))
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('paths', nargs='+', type=Path)
parser.add_argument('--interrupted', action='store_true',
                    help='import a stopped partial matrix shard, including a partial Chrome phase')
args = parser.parse_args()


def import_stopped(path):
    # Only use on a stopped matrix run. A previous paired shard pins
    # selection, build, binaries and timeouts even if Chrome was stopped.
    folder = path.parent
    # pytest runs in a new session. Do not mix its live journal with a
    # second copy even if an outer timeout already stopped the CLI.
    for proc in Path('/proc').glob('[0-9]*'):
        try:
            if b'pytest_runner.py' not in (proc / 'cmdline').read_bytes():
                continue
            if any(k.startswith(b'JOURNAL=' + os.fsencode(folder) + b'/')
                   for k in (proc / 'environ').read_bytes().split(bytes([0]))):
                sys.exit('pytest is still running for this shard: ' + proc.name)
        except OSError:
            continue
    i = int(folder.name)
    prior = json.loads((folder.parent / str(i-1) / 'results.json').read_text())
    old_i, count = map(int, prior['shard'].split('/'))
    assert i == old_i+1 and i <= count and 'areas' in prior and not prior['grep']
    assert runner['SUITES'][prior['suite']] in ('wpt','se')
    data = {k:prior[k] for k in ('suite','version','upstream','grep','timeout','commit')}
    data['shard'] = f'{i}/{count}'
    data['files'] = {}
    meta = {}
    if path.exists():
        meta = json.loads(path.read_text())
        assert 'areas' not in meta and all(data[k] == meta[k] for k in data if k != 'files')
    # The original matrix logfile starts at shard launch. Where no complete
    # result exists, journal mtime gives a lower bound on elapsed seconds.
    start = (folder.parent / f'{i}.log').stat().st_mtime
    data['date'] = meta.get('date',datetime.fromtimestamp(start,timezone.utc).isoformat())
    data['imported'] = 'partial phase times approximate; original journals retained'
    for label in ('chrome','blood'):
        info = prior[label]
        digest = hashlib.sha256(Path(info['binary']).read_bytes()).hexdigest()
        assert digest == info['sha256'] == meta.get('files',{}).get(label,digest)
        data['files'][label] = digest
        if label in meta:
            data[label] = meta[label]
        else:
            journal = folder / (label + '.jsonl')
            if journal.exists() and journal.stat().st_size:
                tests = runner['read_journal'](journal,'interrupted')
                assert tests and any(v['status'] != 'missing' for v in tests.values())
                seconds = round(max(0, journal.stat().st_mtime - start), 2)
            else:
                assert label == 'blood' and data['chrome']['tests']
                tests = {k:dict(status='missing', error='', ms=0) for k in data['chrome']['tests']}
                seconds = 0
            data[label] = dict(tests=tests, binary=info['binary'], sha256=digest, seconds=seconds, exit=124)
        start += data[label]['seconds']
    data['areas'] = runner['compare'](data['chrome']['tests'], data['blood']['tests'])
    if path.exists():
        path.rename(path.with_name('before-import-' + str(time.time_ns()) + '.json'))
    path.write_text(json.dumps(data,indent=2))

for path in args.paths:
    path = path.resolve()
    if args.interrupted:
        import_stopped(path)
    data = json.loads(path.read_text())
    suite = data['suite']
    assert 'areas' in data, 'do not run on an active shard'
    key = runner['SUITES'][suite]
    assert key in ('wpt','se') and list(runner['PINS'][key]) == data['upstream']
    opt = SimpleNamespace(**{k:data[k] for k in ['suite','shard','grep','timeout']}, key=key)
    for label in ('chrome', 'blood'):
        old = data[label]
        missing = [k for k, v in old['tests'].items() if v['status'] == 'missing']
        if not missing:
            continue
        exe = Path(old['binary'])
        assert hashlib.sha256(exe.read_bytes()).hexdigest() == old['sha256']
        print(path, label, len(missing), 'unstarted', flush=True)
        suffix = str(time.time_ns())
        resume = path.parent / f'{label}.{suffix}.ids'
        resume.write_text(json.dumps(missing))
        journal = resume.with_suffix('.jsonl')
        journal.touch()
        log = resume.with_suffix('.log')
        env = dict(os.environ, BINARY=str(exe), JOURNAL=str(journal), RESUME_IDS=str(resume))
        env.pop('CI', None)
        root = runner['prepare'](key)
        start = time.monotonic()
        rc = runner['clients'].pytest_run(opt, root, env, label, log, journal, runner['watch'])
        more = runner['read_journal'](journal, 'timedOut' if rc == 124 else 'interrupted')
        assert more and set(more) <= set(missing)
        old['tests'].update(more)
        old['seconds'] = round(old['seconds'] + time.monotonic() - start, 2)
        old.setdefault('continuations', []).append(dict(exit=rc, journal=journal.name))
        data['areas'] = runner['compare'](data['chrome']['tests'], data['blood']['tests'])
        print(data['areas']['TOTAL'], flush=True)
        path.rename(path.with_name('before-' + suffix + '.json'))
        path.write_text(json.dumps(data,indent=2))
