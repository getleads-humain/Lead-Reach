"""Harness invariants; no browsers or network required."""
from contextlib import redirect_stdout
import io
import fcntl
import subprocess
import json
import os
from pathlib import Path
import runpy
import sys
import tempfile
import time
import unittest

import clients
import history
import matrix
import regressions
from unittest.mock import patch
import setup
from results import read_journal, combine, compare, table

runner = runpy.run_path(str(Path(__file__).with_name('run')))


class RunnerTests(unittest.TestCase):
    def setUp(self):
        cache = tempfile.TemporaryDirectory()
        self.addCleanup(cache.cleanup)
        self.root = Path(cache.name)

    def test_concurrent_writer_cannot_resume(self):
        with (self.root / '.run.lock').open('a') as lease:
            fcntl.flock(lease, fcntl.LOCK_EX)
            proc = subprocess.run([Path(__file__).with_name('run'), 'page', '--resume',
                                   '--out', self.root], timeout=10, capture_output=True)
            self.assertEqual(proc.returncode, 2)
            self.assertIn(b'already active', proc.stderr)
            # The child keeps a lease even if the Python launcher is killed.
            check = 'import os; os.fstat(' + str(lease.fileno()) + ')'
            journal = self.root / 'tests'
            journal.touch()
            rc = runner['watch']([sys.executable, '-c', check], self.root, os.environ,
                                 self.root / 'log', journal, 5, lease=lease)
            self.assertEqual(rc, 0)

    @unittest.skipUnless(sys.platform == 'linux' and hasattr(os, 'pidfd_open'), 'requires Linux pidfd')
    def test_detached_helper(self):
        # A detached CLI survives a process-group kill unless the harness
        # finds the orphan. Only a child with the correct marker is ours.
        code = """import os,time
if not os.fork():
    os.setsid()
    open('helper', 'w').write(str(os.getpid()))
    time.sleep(10)
"""
        subprocess.run([sys.executable, '-c', code], cwd=self.root, timeout=5,
                       env=dict(os.environ, CONTROL_PROCESS='harness-check'),
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)
        for _ in range(50):
            if (self.root / 'helper').exists():
                break
            time.sleep(.02)
        pid = int((self.root / 'helper').read_text())
        info = Path(f'/proc/{pid}/stat')
        if info.read_text().split()[3] != '1':
            os.kill(pid, 9)
            self.skipTest('a process supervisor adopted the helper')
        runner['orphaned_helpers'](self.root, 'different')
        self.assertTrue(info.exists())
        runner['orphaned_helpers'](self.root, 'harness-check')
        for _ in range(50):
            if not info.exists():
                break
            time.sleep(.02)
        self.assertFalse(info.exists())

    def test_webdriver_recheck_entry_point(self):
        from types import SimpleNamespace
        opt = SimpleNamespace(suite='wpt-interop', key='wpt', i=1, n=1, shard='1/1',
                              grep='', timeout=7, workers=4, out=self.root, resume=False)

        def fake(a, root, env, label, log, journal, watch):
            journal.write_text('{"id":"test","status":"passed"}\n')
            return 0

        with patch.object(clients, 'pytest_run', fake), redirect_stdout(io.StringIO()):
            data = runner['execute'](opt, self.root, 'blood', sys.executable)
        self.assertEqual(data['tests']['test']['status'], 'passed')

    def test_denominator(self):
        ref = {'a::1': 'passed', 'a::2': 'passed', 'b::x': 'failed', 'b::y': 'skipped',
               'a::3': 'passed', 'a::4': 'passed'}
        other = {'a::1': 'passed', 'a::2': 'skipped', 'a::3': 'timedOut', 'b::x': 'passed'}
        ref = {k: {'status': v} for k, v in ref.items()}
        other = {k: {'status': v} for k, v in other.items()}
        areas = compare(ref, other)
        self.assertEqual(areas['TOTAL']['percent'], 25)
        self.assertEqual(areas['a']['blood_missing'], 1)
        self.assertEqual(areas['b']['chrome_failed'], 1)
        self.assertIsNone(areas['b']['percent'])
        out = io.StringIO()
        with redirect_stdout(out):
            table(areas)
        self.assertIn('1/4', out.getvalue())

    def test_hard_timeout(self):
        log = self.root / 'log'
        journal = self.root / 'tests'
        journal.write_bytes(b'{"id":"x","status":"running"}\n{"id":')
        rc = runner['watch']([sys.executable, '-c', 'import time; time.sleep(20)'],
                             self.root, os.environ, log, journal, 1)
        self.assertEqual(rc, 124)
        self.assertEqual(read_journal(journal, 'timedOut')['x']['status'], 'timedOut')

    def test_fallback_is_the_selected_browser(self):
        # NewContext without allocOpts uses findExecPath, not TestMain's override.
        def probe(a, root, env, log, journal, watch):
            import shutil
            return Path(shutil.which('headless_shell', path=env['PATH'])).resolve()

        with patch.object(clients, 'go_tests', probe):
            found = clients.chromedp(None, self.root, dict(os.environ, BINARY=sys.executable), None, None, None)
        self.assertEqual(found, Path(sys.executable).resolve())

    def test_port_ranges_are_exclusive_and_reusable(self):
        with patch.object(setup, 'CACHE', self.root):
            with setup.fixture_ports() as (a, lease), setup.fixture_ports() as (b, fixture):
                self.assertGreaterEqual(abs(a - b), 4 * 64)
                # A detached native runner must hold both locks if the
                # Python parent exits while its test server still listens.
                code = f'import os; os.fstat({lease.fileno()}); os.fstat({fixture.fileno()})'
                journal = self.root / 'tests'
                journal.touch()
                rc = runner['watch']([sys.executable, '-c', code], self.root, os.environ,
                                     self.root / 'log', journal, 5, lease=lease, fixture=fixture)
                self.assertEqual(rc, 0)
            with setup.fixture_ports() as (c, _):
                self.assertEqual(a, c)

    def test_resume_only_unstarted(self):
        journal = self.root / 'blood.jsonl'
        def event(i, status):
            return json.dumps(dict(id=f'page/a.spec.ts::group › item {i}', status=status)) + '\n'

        journal.write_text(''.join(event(i, 'missing') for i in range(4)) +
                           event(0, 'failed') + event(1, 'running'))
        (self.root / 'blood-123.jsonl').write_text(event(2, 'passed'))
        listing, previous = runner['remaining_tests'](journal)
        self.assertEqual(listing.read_text(), 'page/a.spec.ts › group › item 3\n')
        listing, _ = runner['remaining_tests'](journal, pytest=True)
        self.assertEqual(json.loads(listing.read_text()), ['page/a.spec.ts::group › item 3'])
        self.assertEqual(previous['page/a.spec.ts::group › item 1']['status'], 'interrupted')
        self.assertRaises(ValueError, runner['merge_continuation'], previous,
                          {'page/a.spec.ts::group › item 0': {'status': 'passed'}})

    def test_last_case_interrupted_never_relaunches(self):
        from types import SimpleNamespace
        a = SimpleNamespace(out=self.root, resume=True, key='pw', n=1)
        journal = self.root / 'blood.jsonl'
        journal.write_text('{"id":"a","status":"passed"}\n'
                           '{"id":"b","status":"running"}\n')
        result = runner['execute'](a, self.root, 'blood', sys.executable, self.fail)
        self.assertNotEqual(result['exit'], 0)
        self.assertEqual(result['tests']['a']['status'], 'passed')
        self.assertEqual(result['tests']['b']['status'], 'interrupted')
        self.assertEqual(result['seconds'], 0)
        journal.write_text('{"id":')
        self.assertRaises(ValueError, runner['remaining_tests'], journal)

    def test_resume_retains_whitespace_titles(self):
        journal = self.root / 'blood.jsonl'
        journal.write_text('{"id":"a::first","status":"failed"}\n'
                           '{"id":"a::last ","status":"missing"}\n')
        listing, _ = runner['remaining_tests'](journal, invert=True)
        self.assertEqual(listing.suffix, '.started')
        self.assertEqual(listing.read_text(), 'a › first\n')

    def test_teardown_timeout_does_not_skip_tail(self):
        journal = self.root / 'tests'
        log = self.root / 'log'
        log.touch()
        calls = []

        def fake(cmd, root, env, log, journal, timeout):
            if not calls:
                journal.write_text('{"id":"a","status":"failed"}\n'
                                   '{"id":"b","status":"missing"}\n')
                calls.append('a')
                return 124
            calls.extend(json.loads(Path(env['RESUME_IDS']).read_text()))
            with journal.open('a') as f:
                print('{"id":"b","status":"passed"}', file=f)
            return 0

        from types import SimpleNamespace
        with patch.object(clients, 'python', return_value=[]):
            rc = clients.pytest_run(SimpleNamespace(timeout=2), self.root, {}, 'chrome',
                                    log, journal, fake)
        self.assertNotEqual(rc, 0)
        self.assertEqual(calls, ['a', 'b'])

    def test_watchdog_restarts_only_unstarted_playwright_cases(self):
        from types import SimpleNamespace
        a = SimpleNamespace(key='pw', suite='page', timeout=1, out=self.root, workers=1,
                            resume=False, shard='1/1', n=1, grep='', media=None)
        calls = []

        def stalled(cmd, root, env, log, journal, timeout, fixture):
            calls.append(cmd)
            with journal.open('a') as f:
                if len(calls) == 1:
                    print('{"id":"a::one","status":"running"}', file=f)
                    print('{"id":"b::two","status":"missing"}', file=f)
                    # Killed in the middle of appending a result.
                    f.write('{"id":"a::one","status":')
                    return 124
                listing = cmd[cmd.index('--test-list') + 1]
                self.assertEqual(listing.read_text(), 'b › two\n')
                print('{"id":"b::two","status":"passed"}', file=f)
                return 0

        with patch.object(setup, 'CACHE', self.root), redirect_stdout(io.StringIO()):
            result = runner['run_side'](a, self.root, 'chrome', sys.executable, stalled)
        self.assertEqual(len(calls), 2)
        self.assertEqual(result['tests']['a::one']['status'], 'timedOut')
        self.assertEqual(result['tests']['b::two']['status'], 'passed')

    def test_frozen_denominator(self):
        data = dict(suite='puppeteer-native', grep='', timeout=7, version='151',
                    upstream=('repo', 'rev'), shard='1/4', files={'chrome': 'hash'})
        prior = dict(data, suite='puppeteer-bidi', date='original', upstream=['repo', 'rev'],
                     chrome={'sha256': 'hash', 'tests': {'case': {'status': 'passed'}}})
        for change in [dict(timeout=6), dict(grep='.*'), dict(shard='2/4'), dict(suite='puppeteer'),
                       dict(upstream=['repo', 'other']), dict(ffmpeg='1013'),
                       dict(chrome={'sha256': 'hash', 'tests': {'x': {'status': 'missing'}}}),
                       dict(chrome={'sha256': 'other'})]:
            self.assertRaises(ValueError, runner['baseline'], data, dict(prior, **change))
        runner['baseline'](data, prior)
        self.assertEqual(data['referenceDate'], 'original')
        self.assertEqual(data['chrome'], prior['chrome'])

    def test_history_compares_all_ids(self):
        ref = {'x': {'status': 'passed'}, 'y': {'status': 'failed'}}
        before = {k: {'status': 'passed'} for k in ref}
        after = {k: {'status': 'timedOut'} for k in ref}

        def report(candidate):
            timeout, count = history.SCHEDULE['page']
            return dict(suite='page', grep='', shard=f'all {count}', timeout=timeout, upstream=['repo', 'rev'],
                        version='151', chrome=dict(tests=ref, seconds=4, sha256='hash'),
                        blood=dict(tests=candidate, seconds=1), areas=compare(ref, candidate))

        stats, lost, misses = history.summarize('page', report(before))
        self.assertEqual((stats['matched'], lost, misses), (1, [], []))
        newer, lost, misses = history.summarize('page', report(after), stats)
        self.assertEqual((newer['matched'], lost, misses), (0, ['x', 'y'], ['x']))
        self.assertRaises(ValueError, history.summarize, 'page', report({}), stats)
        self.assertRaises(ValueError, history.summarize, 'page', dict(report(after), shard='1/6'), stats)
        self.assertRaises(ValueError, history.summarize, 'page', dict(report(after), timeout=9), stats)
        # A fresh Chrome denominator starts a new baseline, not a regression.
        ref['x']['status'] = 'failed'
        fresh, lost, misses = history.summarize('page', report(after), stats)
        self.assertTrue(fresh['newControl'])
        self.assertEqual((fresh['reference'], lost, misses), (0, [], []))

    def test_generated_sections_preserve_neighbors(self):
        path = self.root / 'doc'
        path.write_text('before\n## Title\nafter\n')
        history.replace(path, '## Title\n', ['old'])
        history.replace(path, '## Title\n', ['new'])
        text = path.read_text()
        self.assertEqual(text.count('new'), 1)
        self.assertNotIn('old', text)
        self.assertTrue(text.startswith('before\n## Title\n') and text.endswith('after\n'))

    def test_python_remote_server_never_uses_another_browser(self):
        env = dict(BINARY=sys.executable, PLAYWRIGHT_BROWSERS_PATH=str(self.root))
        other = dict(env, BINARY='/bin/false')
        with clients.python_browsers(env) as left, clients.python_browsers(other) as right:
            for side in (left, right):
                base = Path(side['PLAYWRIGHT_BROWSERS_PATH'])
                binaries = list(base.glob('chromium*/*/*'))
                self.assertEqual(len(binaries), 2)
                for binary in binaries:
                    self.assertEqual(binary.resolve(), Path(side['BINARY']).resolve())
        self.assertFalse(base.exists())

    def test_scenario_inventory(self):
        from demo.journeys import FLOWS
        self.assertEqual(len(set(map(tuple, FLOWS.values()))), 40)
        self.assertEqual(len(clients.JOURNEYS), 8)
        self.assertIn('journey-selenium-bidi', runner['SUITES'])

    def test_regression_needs_repeatable_adjacent_main_commits(self):
        self.assertEqual(regressions.verdict(['failed', 'passed']), 'mixed')
        self.assertEqual(regressions.verdict(['failed', 'missing']), '?')
        chain = ['aaa', 'bbb', 'ccc']
        self.assertEqual(regressions.boundary(chain, ['pass','?', 'fail']), 'unresolved interval')
        self.assertEqual(regressions.boundary(chain, ['pass','pass','fail']), 'first bad main ccc (fail)')
        self.assertEqual(regressions.boundary(chain, ['pass','fail','mixed']), 'unstable or incomplete')

    def test_unfinished_reference(self):
        ref = self.root / 'results.json'
        ref.write_text('{}')
        with (self.root / '.run.lock').open('a') as lease:
            fcntl.flock(lease, fcntl.LOCK_EX)
            self.assertRaises(TimeoutError, matrix.wait_reference, ref, 0)
        self.assertRaises(ValueError, matrix.wait_reference, ref)
        ref.write_text('{"chrome":{"tests":{"case":{"status":"passed"}}}}')
        matrix.wait_reference(ref)

    def test_combine(self):
        paths = []
        for i in [1, 2]:
            result = dict(exit=0, seconds=3, binary='x', tests={str(i): {'status': 'passed'}})
            data = dict(suite='demo', shard=f'{i}/2', grep='', timeout=1, upstream='p',
                        version='151', chrome=result, blood=result)
            path = self.root / str(i)
            path.write_text(json.dumps(data))
            paths.append(path)
        self.assertRaises(ValueError, combine, paths[:1])
        self.assertRaises(ValueError, combine, [paths[0], paths[0]])
        data = combine(paths)
        self.assertEqual(data['areas']['TOTAL']['matched'], 2)
        self.assertEqual(data['blood']['seconds'], 6)

        # A media-enabled shard is not comparable to a run without that tool.
        data = json.loads(paths[0].read_text())
        data['ffmpeg'] = '1013'
        paths[0].write_text(json.dumps(data))
        self.assertRaises(ValueError, combine, paths)
        other = json.loads(paths[1].read_text())
        other['ffmpeg'] = '1013'
        paths[1].write_text(json.dumps(other))
        self.assertEqual(combine(paths)['ffmpeg'], '1013')

        # Identical version strings do not establish identical reference builds.
        for i, path in enumerate(paths):
            shard = json.loads(path.read_text())
            shard['chrome'].update(binary=f'/host{i}/chrome', sha256='same')
            path.write_text(json.dumps(shard))
        self.assertEqual(combine(paths)['areas']['TOTAL']['matched'], 2)
        shard['chrome']['sha256'] = 'different'
        paths[-1].write_text(json.dumps(shard))
        self.assertRaises(ValueError, combine, paths)


if __name__ == '__main__':
    unittest.main()
