#!/usr/bin/env python3
"""Pair a new executable with a completed Puppeteer or Playwright Chrome journal.

This is tests/suites/run's candidate phase, using its pinned checkout,
invocation, reporter, watchdog, and scoring. Keep the original result intact.
Run from the same runner checkout, with the same Chrome and comparison flags.
"""
import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path
import runpy
import shutil
import signal
import subprocess
import sys
from datetime import datetime, timezone
from functools import partial
from types import SimpleNamespace


def digest(path):
    with open(path, 'rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def pair(opts):
    repo = opts.runner.resolve()
    sys.path.insert(0, str(repo / 'tests/suites'))
    suite = runpy.run_path(str(repo / 'tests/suites/run'))
    signal.signal(signal.SIGTERM, suite['terminate'])
    before = opts.reference.resolve()
    data = json.loads((before / 'results.json').read_text())
    pw = data['suite'] in ('page', 'page-cdp', 'library', 'library-cdp')
    key = 'pw' if pw else 'pp'
    if (not pw and data['suite'] != 'puppeteer') or data['upstream'] != list(suite['PINS'][key]):
        raise ValueError('need a Puppeteer or Playwright reference at this pin')
    chrome = shutil.which(os.getenv('CHROME', 'google-chrome'))
    version = subprocess.check_output([chrome, '--version'], text=True, timeout=30).strip()
    if data['version'] != version or data['chrome']['sha256'] != digest(chrome):
        raise ValueError('Chrome control changed')
    ref = data['chrome']['tests']
    journal = before / 'chrome.jsonl'
    recorded = suite['read_journal'](journal, 'interrupted')
    for continuation in sorted(before.glob('chrome-[0-9]*.jsonl')):
        if continuation.stat().st_mtime_ns >= journal.stat().st_mtime_ns:
            suite['merge_continuation'](recorded, suite['read_journal'](continuation, 'interrupted'))
    if (not ref or data['chrome']['exit'] in (137, 143)
            or any(t['status'] in ('missing', 'running', 'interrupted') for t in ref.values())
            or recorded != ref):
        raise ValueError('incomplete or inconsistent Chrome journal')
    for field in ('blood', 'areas', 'bloodTiming'):
        data.pop(field, None)
    candidate = opts.browser.resolve(strict=True)
    data['commit'] = subprocess.check_output(
        ['git', 'rev-parse', '--verify', '--end-of-options', opts.revision + '^{commit}'],
        cwd=repo, text=True, timeout=10).strip()
    data['referenceDate'] = data['date']
    data['date'] = datetime.now(timezone.utc).isoformat()
    data['files']['blood'] = digest(candidate)
    out = opts.out.resolve()
    if out == before:
        raise ValueError('keep the Chrome reference intact')
    out.mkdir(parents=True, exist_ok=True)
    i, n = map(int, data['shard'].split('/'))
    a = SimpleNamespace(suite=data['suite'], key=key, workers=opts.workers, shard=data['shard'], out=out, i=i, n=n, media=None,
                        timeout=data['timeout'], grep=data['grep'], resume=False)
    with (out / '.run.lock').open('a') as lease:
        fcntl.flock(lease, fcntl.LOCK_EX | fcntl.LOCK_NB)
        root = suite['prepare'](key)
        if pw:
            suite['hook_pw'](root)
            if data.get('ffmpeg'):
                a.media = suite['media_tool'](key, root)
        watch = partial(suite['watch'], lease=lease)
        data['blood'] = (suite['run_side'] if pw else suite['execute'])(a, root, 'blood', candidate, watch)
        if data['files']['blood'] != digest(candidate):
            raise ValueError('binary changed during test')
        data['blood']['sha256'] = data['files']['blood']
        data['areas'] = suite['compare'](ref, data['blood']['tests'])
        suite['save'](out, data)
        suite['table'](data['areas'])
        total = data['areas']['TOTAL']
        return int(total['matched'] != total['reference'] or bool(data['blood']['exit']))


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--runner', type=Path, default=Path(__file__).resolve().parents[2])
    p.add_argument('--reference', type=Path, required=True)
    p.add_argument('--browser', type=Path, required=True)
    p.add_argument('--workers', type=int, default=4, choices=range(1, 65))
    p.add_argument('--revision', required=True)
    p.add_argument('--out', type=Path, required=True)
    sys.exit(pair(p.parse_args()))
