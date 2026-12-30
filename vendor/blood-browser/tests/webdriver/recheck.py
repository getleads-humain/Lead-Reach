"""Re-run all candidate tests against a frozen Chrome denominator.

    timeout 2400 python3 tests/webdriver/recheck.py out/webdriver/HASH/wpt-bidi out/browser REV

Reads but never modifies matrix.py results. Uses the same suites/run execute,
comparison and report code. No filtering based on status. Re-invoke when
more reference shards have finished. Separate from fresh paired runs.
--lanes 4 runs four shards side by side (each has its own servers and ports).
"""
import argparse
from datetime import datetime, timezone
import fcntl
from functools import partial
import hashlib
import json
from pathlib import Path
import runpy
import signal
import subprocess
import sys
import time
from types import SimpleNamespace


def digest(path):
    with open(path, 'rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('reference', type=Path)
parser.add_argument('binary', type=Path)
parser.add_argument('revision')
parser.add_argument('--repeat', type=int, default=0,
                    help='run a new full candidate comparison in a separate numbered directory')
parser.add_argument('--lanes', type=int, default=1, help='shards to run side by side')
parser.add_argument('--lane', type=int, help=argparse.SUPPRESS)
args = parser.parse_args()
if args.lanes < 1:
    parser.error('expected at least one lane')
if args.lanes > 1 and args.lane is None:
    # One process per lane, then this one checks every shard and writes the report.
    command = [sys.executable, *sys.argv]
    lanes = [subprocess.Popen(command + [f'--lane={k}']) for k in range(args.lanes)]
    try:
        codes = [lane.wait() for lane in lanes]
    finally:
        for lane in lanes:
            if lane.poll() is None:
                lane.terminate()
    if any(codes):
        sys.exit(f'lanes ended with {codes}')
here = Path(__file__).resolve().parents[2]
run = here / 'tests/suites/run'
sys.path.insert(0, str(run.parent))
runner = runpy.run_path(str(run))
signal.signal(signal.SIGTERM, runner['terminate'])
source = args.reference.resolve(strict=True)
suite = source.name
key = runner['SUITES'][suite]
if key not in ('wpt', 'se', 'pp'):
    sys.exit('expected a WebDriver suite')
exe = args.binary.resolve(strict=True)
sha = digest(exe)
revision = subprocess.check_output(['git', 'rev-parse', '--verify', '--end-of-options',
                                    args.revision + '^{commit}'], cwd=here, text=True).strip()
if args.repeat < 0:
    parser.error('repeat number must be positive')
run_id = sha[:16] + (f'-repeat-{args.repeat}' if args.repeat else '')
dest = here / 'out/webdriver' / run_id / ('against-' + source.parent.name) / suite
print(dest, revision, flush=True)
root = runner['prepare'](key)
paths = []
count = int(json.loads((source / '1/results.json').read_text())['shard'].split('/')[1])
for i in range(1, count + 1):
    old = source / str(i) / 'results.json'
    if not old.exists():
        break
    if args.lane is not None and (i - 1) % args.lanes != args.lane:
        continue
    data = json.loads(old.read_text())
    if 'areas' not in data:
        break
    if (data['suite'] != suite or data['grep'] or data['shard'] != f'{i}/{count}'
            or list(runner['PINS'][key]) != data['upstream']
            or digest(data['chrome']['binary']) != data['chrome']['sha256']
            or not data['chrome']['tests']):
        sys.exit('incompatible reference: ' + str(old))
    if any(t['status'] == 'missing' for t in data['chrome']['tests'].values()):
        sys.exit('finish the reference first: ' + str(old))
    path = dest / str(i) / 'results.json'
    paths.append(path)
    if path.exists():
        saved = json.loads(path.read_text())
        if (saved['commit'] != revision or saved['blood']['sha256'] != sha
                or saved['chrome'] != data['chrome'] or saved['timeout'] != data['timeout']):
            sys.exit('incompatible recheck: ' + str(path))
        continue
    path.parent.mkdir(parents=True, exist_ok=True)
    opt = SimpleNamespace(suite=suite, key=key, i=i, n=count, shard=data['shard'],
                          grep='', timeout=data['timeout'], workers=4, out=path.parent, resume=False, media=None)
    if digest(exe) != sha:
        sys.exit('candidate changed')
    print('start', opt.shard, time.strftime('%H:%M:%S'), flush=True)
    with (path.parent / '.run.lock').open('a') as lease:
        fcntl.flock(lease, fcntl.LOCK_EX | fcntl.LOCK_NB)
        result = runner['run_side'](opt, root, 'blood', exe, partial(runner['watch'], lease=lease))
    if not result['tests']:
        sys.exit('no tests: ' + str(path))
    data['referenceDate'] = data['date']
    data['date'] = datetime.now(timezone.utc).isoformat()
    data['commit'] = revision
    data['blood'] = dict(result, sha256=sha)
    data['files'] = {'chrome':data['chrome']['sha256'], 'blood':sha}
    data['areas'] = runner['compare'](data['chrome']['tests'], result['tests'])
    path.write_text(json.dumps(data, indent=2))
    print(data['areas']['TOTAL'], flush=True)
if args.lane is not None:
    sys.exit()
if len(paths) < count:
    sys.exit(f'Waiting for paired shard {len(paths)+1}/{count}')
with (dest / 'summary.md').open('w') as f:
    subprocess.run([run, suite, '--report', *paths, '--out', dest / 'report'],
                   cwd=here, stdout=f, check=True)
print((dest / 'summary.md').read_text().splitlines()[-1])
