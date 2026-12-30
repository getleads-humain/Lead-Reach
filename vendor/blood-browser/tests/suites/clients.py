from contextlib import contextmanager
import json
import re
import subprocess
from results import read_journal
import time

from pathlib import Path
import os
import tempfile
from setup import HERE, prepare


def python(a, root, env, label):
    env.update(SUITE=a.suite, SHARD=a.shard, FILTER=a.grep, LIMIT=str(a.timeout))
    if a.key in ('wpt', 'se'):
        env['DRIVER'] = (str(prepare('se') / 'chromedriver-linux64/chromedriver')
                         if label == 'chrome' else env['BINARY'])
        env.update(SE_OFFLINE='true', SE_AVOID_STATS='true')
    return [root / '.venv/bin/python', HERE / 'pytest_runner.py']


@contextmanager
def python_browsers(env):
    # The remote launchServer and run-server helper processes can discard
    # launch_arguments.executable_path. Their SDK install paths must still
    # point to this side, never a bundled browser or another live worker.
    with tempfile.TemporaryDirectory() as tmp:
        base = Path(tmp)
        for rel in ('chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell',
                    'chromium-1259/chrome-linux64/chrome'):
            target = base / rel
            target.parent.mkdir(parents=True)
            target.symlink_to(env['BINARY'])
        (base / 'ffmpeg-1013').symlink_to(Path(env['PLAYWRIGHT_BROWSERS_PATH']) / 'ffmpeg-1013')
        yield dict(env, PLAYWRIGHT_BROWSERS_PATH=tmp)


def pytest_run(a, root, env, label, log, journal, watch):
    if getattr(a, 'key', None) == 'py':
        with python_browsers(env) as private:
            return pytest_processes(a, root, private, label, log, journal, watch)
    return pytest_processes(a, root, env, label, log, journal, watch)


def pytest_processes(a, root, env, label, log, journal, watch):
    # A thread-method pytest-timeout (notably playwright-python) kills pytest,
    # including its session fixtures. Start a fresh process for *unstarted*
    # IDs only. Never retry a failed or hung test or silently lose the tail.
    cmd = python(a, root, env, label)
    previous = None
    while True:
        rc = watch(cmd, root, env, log, journal, max(90, a.timeout * 4))
        tests = read_journal(journal, 'running')
        missing = [k for k, v in tests.items() if v['status'] == 'missing']
        active = [k for k, v in tests.items() if v['status'] == 'running']
        # A fixture teardown can hang *after* pytest reported a failure,
        # when there is no longer an active ID. Don't lose every later case.
        if not active and not (rc and missing and len(missing) < len(tests)):
            return rc or int(previous is not None)
        with log.open('rb') as f:
            f.seek(max(0, log.stat().st_size - 32768))
            tail = f.read().lower()
        timed = rc == 124 or b'timeout' in tail or b'timed out' in tail
        with journal.open('a') as f:
            for name in active:
                print(json.dumps(dict(id=name, status='timedOut' if timed else 'interrupted',
                                      error=f'pytest exited {rc} during test; see log')), file=f)
        if not missing or (previous is not None and len(missing) >= previous):
            return rc or 1
        previous = len(missing)
        path = journal.with_suffix('.remaining')
        path.write_text(json.dumps(missing))
        env['RESUME_IDS'] = str(path)


def chromedp(a, root, env, log, journal, watch):
    # Some upstream tests and external-package Examples intentionally call
    # NewContext without allocOpts. Cover findExecPath as well as TestMain.
    with tempfile.TemporaryDirectory() as tmp:
        (Path(tmp) / 'headless_shell').symlink_to(env['BINARY'])
        env['PATH'] = tmp + os.pathsep + env['PATH']
        return go_tests(a, root, env, log, journal, watch)


def go_tests(a, root, env, log, journal, watch):
    env['CHROMEDP_TEST_RUNNER'] = env['BINARY']
    # Go's timeout is process-wide. Isolate each top-level test and include
    # subtest failures in the enclosing verdict, as go test does.
    exe = root / 'tests'
    names = subprocess.check_output([exe, '-test.list', '^(Test|Example)'], cwd=root,
                                    text=True, timeout=30, env=env).splitlines()
    files = {name: p.name for p in root.glob('*_test.go')
             for name in re.findall(r'^func (\w+)\(', p.read_text(), re.M)}
    selected = [n for n in names if re.search(a.grep, n)][a.i-1::a.n]
    failed = False
    for name in selected:
        start = time.monotonic()
        offset = log.stat().st_size
        cmd = [exe, '-test.v', '-test.run', '^' + name + '$', f'-test.timeout={a.timeout}s']
        rc = watch(cmd, root, env, log, journal, a.timeout + 3)
        with log.open('rb') as f:
            f.seek(offset)
            output = f.read().decode(errors='replace')
        if rc == 124 or 'panic: test timed out' in output:
            status = 'timedOut'
        elif rc:
            status = 'failed'
        elif '--- SKIP: ' + name + ' ' in output:
            status = 'skipped'
        else:
            status = 'passed'
        failed |= bool(rc)
        with journal.open('a') as f:
            print(json.dumps(dict(id=files.get(name, 'chromedp') + '::' + name, status=status,
                                  error=output[:2500] if rc else '', ms=round(1000*(time.monotonic()-start)))), file=f)
    return int(failed)


DEMOS = {'playwright': 'pw', 'puppeteer': 'pp', 'puppeteer-bidi': 'pp', 'puppeteer-native': 'pp',
         'python-sync': 'py', 'python-async': 'py', 'selenium': 'se',
         'selenium-js': 'se', 'selenium-java': 'se', 'chromedp': 'go'}


JOURNEYS = {k: v for k,v in DEMOS.items() if k not in ('selenium-js', 'selenium-java', 'chromedp')}
JOURNEYS['selenium-bidi'] = 'se'


def demo_command(root, client, env, label, journey=False):
    from setup import command
    path = HERE / 'demo'
    if client.startswith('selenium'):
        env.update(SE_OFFLINE='true', SE_AVOID_STATS='true',
                   DRIVER=str(root / 'chromedriver-linux64/chromedriver') if label == 'chrome' else env['BINARY'])
    if client == 'selenium-java':
        cp = root / 'classpath'
        if not cp.exists():
            command(root, 'mvn', '-B', '-f', path / 'pom.xml',
                    'org.apache.maven.plugins:maven-dependency-plugin:3.6.1:build-classpath',
                    '-Dmdep.outputFile=' + str(cp))
        command(root, 'javac', '-cp', cp.read_text(), '-d', '.', path / 'Shop.java')
        return ['java', '-cp', '.:' + cp.read_text(), 'Shop']
    if client == 'chromedp':
        command(root, 'go', 'build', '-o', 'shop', path / 'shop.go')
        return [root / 'shop']
    if client.startswith(('python', 'selenium')) and client != 'selenium-js':
        return [root / '.venv/bin/python', path / ('journey.py' if journey else 'client.py')]
    modules = root / 'node_modules'
    if client == 'selenium-js':
        modules = root / 'smoke/node_modules'
        if not modules.exists():
            command(root, 'npm', 'install', '--ignore-scripts', '--no-fund', '--no-audit',
                    '--prefix', 'smoke', 'selenium-webdriver@4.36.0')
    env['NODE_PATH'] = str(modules)
    extra = ['--import', HERE / 'native.mjs'] if client.endswith('-native') and label == 'blood' else []
    return ['node', *extra, path / ('journey.cjs' if journey else 'client.cjs')]


def demo(a, root, env, label, log, journal, watch):
    from demo.shop import site

    from demo.journeys import FLOWS
    prefix, client = a.suite.split('-', 1)
    journey = prefix == 'journey'
    cmd = demo_command(root, client, env, label, journey)
    flows = list(FLOWS) if journey else ['checkout', 'scroll', 'history', 'files', 'frame', 'popup']
    failed = False
    with site() as url:
        for flow in [v for v in flows if re.search(a.grep, v)][a.i-1::a.n]:
            with tempfile.TemporaryDirectory() as tmp:
                order = Path(tmp) / 'order.txt'
                order.write_text('order:tea')
                env.update(CLIENT=client, FLOW=flow, SITE=url, FILE=str(order))
                if journey:
                    env['STEPS'] = json.dumps(FLOWS[flow])
                start = time.monotonic()
                offset = log.stat().st_size
                rc = watch(cmd, root, env, log, journal, a.timeout)
                status = 'timedOut' if rc == 124 else 'failed' if rc else 'passed'
                error = log.read_bytes()[offset:].decode(errors='replace')[-1500:] if rc else ''
                if not rc and flow in ('files', 'download'):
                    receipt = Path(tmp) / 'receipt.txt'
                    if not receipt.exists() or receipt.read_bytes() != b'Tea: $4':
                        status, error = 'failed', 'missing or incorrect download'
                failed |= status != 'passed'
                with journal.open('a') as f:
                    print(json.dumps(dict(id=flow, status=status, error=error,
                                          ms=round(1000*(time.monotonic()-start)))), file=f)
    return int(failed)
