"""Run upstream pytest with a journal, exact node ID selection and driver paths."""
import json
import os
from pathlib import Path
import re
import sys
import time

env = os.environ
root = Path.cwd()
suite = env['SUITE']
if suite.startswith('wpt'):
    sys.path.insert(0, str(root / 'tools'))
    import localpaths  # WPT's pinned webdriver client, pytest and plugins
    sys.path.insert(0, str(root / 'webdriver'))
elif suite.startswith('selenium'):
    # Bazel package path used by the webextension fixture.
    import types
    class Runfiles:
        @classmethod
        def Create(cls):
            return cls()

        def Rlocation(self, path):
            # In Bazel the shared data tree is rooted under py/test.
            if path == "selenium/py/test/extensions":
                return str(root / 'common/extensions')
            return str(root / path.removeprefix("selenium/"))

    sys.modules["python.runfiles"] = types.SimpleNamespace(Runfiles=Runfiles)
    import selenium  # installed wheel contains generated protocol modules
    sys.path.insert(0, str(root / 'py'))

import pytest

journal = Path(env['JOURNAL'])
start = {}


def record(node, status, error=''):
    ms = round(1000 * (time.monotonic() - start[node])) if node in start else 0
    with journal.open('a') as f:
        print(json.dumps(dict(id=node, status=status, error=error[-3000:], ms=ms)), file=f)


@pytest.hookimpl(trylast=True)
def pytest_collection_modifyitems(config, items):
    i, n = map(int, env['SHARD'].split('/'))
    pattern = re.compile(env['FILTER'])
    selected = [item for item in items if pattern.search(item.nodeid)][i-1::n]
    if env.get('RESUME_IDS'):
        remaining = set(json.loads(Path(env['RESUME_IDS']).read_text()))
        selected = [item for item in selected if item.nodeid in remaining]
    rejected = set(items) - set(selected)
    config.hook.pytest_deselected(items=list(rejected))
    items[:] = selected
    for item in items:
        record(item.nodeid, 'missing')


def pytest_runtest_logstart(nodeid, location):
    start[nodeid] = time.monotonic()
    record(nodeid, 'running')


def pytest_runtest_logreport(report):
    if report.failed or report.skipped or report.when == 'call':
        status = report.outcome
        if report.failed and 'Timeout' in report.longreprtext:
            status = 'timedOut'
        record(report.nodeid, status, report.longreprtext)


# Python Chromium resolution is per-process in clients.python_browsers.
# Do not inject a launch kwarg: upstream tests can explicitly pass it.


def main():
    args = ['-q', '-o', 'addopts=', '--timeout=' + env['LIMIT'], '--tb=short',
            '--import-mode=importlib', '-o', 'log_cli=false']
    if suite.startswith('python'):
        args += ['tests/' + suite.split('-')[1], '--browser', 'chromium']
    elif suite.startswith('selenium'):
        args += ['py/test', '--driver', 'chrome', '--headless', '--driver-binary', env['DRIVER'],
                 '--browser-binary', env['BINARY']]
        if suite.endswith('-bidi'):
            args.append('--bidi')
    else:
        args += ['webdriver/tests/' + suite.split('-')[1], '-o', 'python_files=*.py']
    return pytest.main(args, plugins=[sys.modules[__name__]])


if __name__ == '__main__':
    if suite.startswith('wpt'):
        from wpt_server import serve_tests
        sys.exit(serve_tests(main))
    sys.exit(main())
