"""Resumable, complete control-suite comparisons. One invocation per suite.

Do not re-use an output directory for another build. The suite runner validates
the binary hashes and full shard membership again when combining the report.
"""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import time

COUNTS = {'selenium': 4, 'selenium-bidi': 4, 'puppeteer-native': 8,
          'wpt-classic': 8, 'wpt-bidi': 16, 'wpt-interop': 4}
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('suite', choices=COUNTS)
parser.add_argument('binary', type=Path)
parser.add_argument('revision')
parser.add_argument('--seconds', type=int, default=5400, help='wall budget for this invocation')
parser.add_argument('--timeout', type=int, default=10, help='per-test limit')
args = parser.parse_args()
root = Path(__file__).resolve().parents[2]
run = root / 'tests/suites/run'
binary = args.binary.resolve(strict=True)
revision = subprocess.check_output(['git', 'rev-parse', '--verify', '--end-of-options',
                                    args.revision + '^{commit}'], cwd=root, text=True).strip()
sha = hashlib.sha256(binary.read_bytes()).hexdigest()
dest = root / 'out/webdriver' / sha[:16] / args.suite
dest.mkdir(parents=True, exist_ok=True)
deadline = time.monotonic() + args.seconds
count = COUNTS[args.suite]
paths = []
print(dest, revision, flush=True)
for i in range(1, count+1):
    shard = f'{i}/{count}'
    path = dest / str(i) / 'results.json'
    if path.exists():
        data = json.loads(path.read_text())
        if data['commit'] != revision or data['timeout'] != args.timeout or data['shard'] != shard:
            sys.exit('incompatible prior results: ' + str(path))
    else:
        data = {}
    if 'areas' not in data:
        remaining = int(deadline - time.monotonic())
        # Leave an unstarted shard for the next turn rather than predictably
        # cutting a long pytest or browser run in the middle.
        completed = []
        for prior in paths[:-1]:
            old = json.loads(prior.read_text())
            completed.append(sum(old[k]['seconds'] for k in ('chrome','blood')))
        if remaining < 30 or (completed and remaining < min(max(completed),args.seconds*0.9)):
            sys.exit(124)
        if hashlib.sha256(binary.read_bytes()).hexdigest() != sha:
            sys.exit('binary changed')
        print('start', shard, time.strftime('%H:%M:%S'), flush=True)
        cmd = [run, args.suite, '--browser', binary, '--revision', revision, '--shard', shard,
               '--timeout', str(args.timeout), '--out', path.parent]
        with (dest / f'{i}.log').open('w') as log:
            rc = subprocess.call(['timeout', '--foreground', '-k', '12', str(remaining), *cmd],
                                 cwd=root, stdout=log, stderr=subprocess.STDOUT)
        if rc not in (0, 1) or not path.exists():
            sys.exit(rc or 2)
        data = json.loads(path.read_text())
    if data['blood']['sha256'] != sha or not data['chrome']['tests'] or not data['blood']['tests']:
        sys.exit('missing or incompatible results: ' + str(path))
    print('done', shard, time.strftime('%H:%M:%S'), data['areas']['TOTAL'], flush=True)
    paths.append(path)
with (dest / 'summary.md').open('w') as report:
    rc = subprocess.call([run, args.suite, '--report', *paths, '--out', dest / 'report'],
                         cwd=root, stdout=report)
print('report', (dest / 'summary.md').read_text()[-400:], flush=True)
sys.exit(rc)
