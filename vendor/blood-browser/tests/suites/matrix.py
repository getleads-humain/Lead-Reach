"""One plain-main release, all upstream IDs, unchanged Chrome denominators."""
from pathlib import Path
import argparse
import fcntl
import hashlib
import json
import subprocess
import time

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = ROOT / 'out/main'
# (suite, seconds per test, shards); each suite is measured independently.
# Shards keep one command under ten minutes and can run side by side. Chrome needs a
# display (Xvfb will do): Playwright's inspector tests open windows. Without one about
# 180 of them fail in Chrome too and drop out of the denominator.
PLAN = {
    'pw': [('page', 30, 6), ('page-cdp', 30, 6), ('library', 30, 8), ('library-cdp', 30, 8)],
    'wd': [('wpt-interop', 12, 1), ('wpt-classic', 12, 16), ('wpt-bidi', 12, 12)],
    'pp': [('puppeteer', 15, 4), ('puppeteer-bidi', 15, 4), ('puppeteer-native', 15, 4)],
    'clients': [('chromedp', 12, 1), ('selenium', 15, 4), ('selenium-bidi', 15, 12)],
    'smoke': [('demo-' + client, 25, 1) for client in ('selenium-js', 'selenium-java', 'chromedp')],
    'journeys': [('journey-' + client, 25, 1) for client in (
        'playwright', 'python-sync', 'python-async', 'puppeteer', 'puppeteer-bidi',
        'puppeteer-native', 'selenium', 'selenium-bidi')],
    'sync': [('python-sync', 10, 24)],
    'async': [('python-async', 10, 24)],
}


def call(cmd, path, budget):
    print(time.strftime('%H:%M:%S'), path, flush=True)
    with path.open('a') as log:
        proc = subprocess.Popen(cmd, cwd=ROOT, stdout=log, stderr=subprocess.STDOUT)
        try:
            rc = proc.wait(timeout=budget)
        finally:
            if proc.poll() is None:
                proc.terminate()
                proc.wait(timeout=30)
    if rc not in (0, 1):
        raise SystemExit(f'runner error {rc}: {path}')


def wait_reference(ref, timeout=12000):
    # A runner writes the manifest before starting Chrome. An existing
    # manifest isn't proof of an intact reference after a crash, either.
    deadline = time.monotonic() + timeout
    with (ref.parent / '.run.lock').open('a') as lock:
        while True:
            try:
                fcntl.flock(lock, fcntl.LOCK_SH | fcntl.LOCK_NB)
                break
            except BlockingIOError:
                if time.monotonic() >= deadline:
                    raise TimeoutError(f'reference still active: {ref}')
                time.sleep(2)
        data = json.loads(ref.read_text())
        if not data.get('chrome', {}).get('tests'):
            raise ValueError(f'no completed Chrome result: {ref}')


def run(revision, binary, lanes, refs, workers):
    commit = subprocess.check_output(['git', 'rev-parse', '--verify', '--end-of-options',
                                      revision + '^{commit}'], cwd=ROOT, text=True).strip()
    if commit not in subprocess.check_output(['git', 'rev-list', '--first-parent', 'origin/main'],
                                             cwd=ROOT, text=True).splitlines():
        raise ValueError('expected first-parent main revision')
    with binary.open('rb') as f:
        sha = hashlib.file_digest(f, 'sha256').hexdigest()
    dest = OUT / commit[:8]
    for lane in lanes:
        for name, limit, count in PLAN[lane]:
            base = dest / name
            paths = []
            for i in range(1, count+1):
                key = name if count == 1 else f'{name}-{i}'
                path = dest / key
                path.mkdir(exist_ok=True, parents=True)
                output = path / 'results.json'
                ref = refs / key / 'results.json'
                if name == 'puppeteer-native' and not ref.exists():
                    ref = refs / f'puppeteer-bidi-{i}' / 'results.json'
                args = [HERE/'run', name, '--timeout', str(limit), '--shard', f'{i}/{count}',
                        '--workers', str(workers)]
                if not ref.exists():
                    call(args + ['--browser', 'chrome', '--out', ref.parent], path/'reference.log', 12000)
                wait_reference(ref)
                old = json.loads(output.read_text()) if output.exists() else {}
                if 'areas' not in old:
                    flags = ['--resume'] if old else ['--reference', ref]
                    call(args + ['--out', path, '--browser', binary, '--revision', commit, *flags],
                         path/'run.log', 10800)
                if not output.exists():
                    raise ValueError(f'no candidate result; see {path}/run.log')
                result = json.loads(output.read_text())
                if (result['commit'] != commit or result['blood']['sha256'] != sha or
                        result['chrome'] != json.loads(ref.read_text())['chrome'] or
                        result['suite'] != name or result['shard'] != f'{i}/{count}' or
                        result['timeout'] != limit or result['grep']):
                    raise ValueError(f'wrong reference, selection or candidate in {path}')
                print(result['areas']['TOTAL'], flush=True)
                paths.append(output)
            if count > 1:
                base.mkdir(exist_ok=True)
                call([HERE/'run', name, '--out', base, '--report', *paths], base/'run.log', 60)


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('revision')
    p.add_argument('binary', type=Path)
    p.add_argument('lanes', nargs='+', choices=PLAN)
    p.add_argument('--refs', type=Path, default=OUT/'ref')
    p.add_argument('--workers', type=int, default=4)
    a = p.parse_args()
    run(a.revision, a.binary.resolve(strict=True), a.lanes, a.refs.resolve(), a.workers)
