"""Private, disposable checkout/build cache. No test sources in this tree."""
from contextlib import contextmanager
import fcntl
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

HERE = Path(__file__).resolve().parent
CACHE = Path(os.getenv('CONTROL_CACHE', '~/.cache/control')).expanduser().resolve()
PINS = {key: (repo, rev) for key, repo, rev in
        (line.split() for line in (HERE / 'pins').read_text().splitlines())}


def command(root, *args, timeout=600):
    subprocess.run(args, cwd=root, check=True, timeout=timeout,
                   env=dict(os.environ, PUPPETEER_SKIP_DOWNLOAD='true'))


def download(url, dest):
    command(dest.parent, 'curl', '--retry', '2', '-fsSL', url, '-o', dest)


def prepare(key):
    repo, rev = PINS[key]
    root = CACHE / f'{key}-{rev[:8]}'
    CACHE.mkdir(parents=True, exist_ok=True)
    with (CACHE / f'{key}.lock').open('w') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        ready = root / '.built'
        if ready.exists() and ready.read_text() == rev:
            return root
        with tempfile.TemporaryDirectory(dir=CACHE) as tmp:
            archive = Path(tmp) / 'source.tar.gz'
            download(f'https://codeload.github.com/{repo}/tar.gz/{rev}', archive)
            if root.exists():
                shutil.rmtree(root)
            root.mkdir()
            command(root, 'tar', 'xzf', archive, '--strip-components=1')
        build(key, root)
        ready.write_text(rev)
    return root


def build(key, root):
    def run(*args):
        command(root, *args)

    if key == 'go':
        run('go', 'test', '-c', '-o', 'tests')
    if key in ('py', 'se', 'wpt'):
        run('uv', 'venv', '--python', '3.12')
        install = ('uv', 'pip', 'install', '--python', '.venv/bin/python')
        if key == 'py':
            run(*install, 'playwright==1.66.0', '-r', 'local-requirements.txt')
        elif key == 'se':
            run(*install, 'selenium==4.36.0', 'pytest-timeout==2.4.0', 'pytest==8.4.2',
                'pytest-mock==3.15.0', 'pytest-trio==0.8.0', 'pytest-instafail==0.5.0',
                'filetype==1.2.0', 'requests==2.32.5')
            download('https://storage.googleapis.com/chrome-for-testing-public/'
                     '151.0.7922.108/linux64/chromedriver-linux64.zip', root / 'driver.zip')
            run('unzip', '-q', 'driver.zip')
        else:
            run(*install, '-r', 'tools/serve/requirements.txt', 'pytest-timeout==2.4.0',
                'requests==2.32.5', 'pyopenssl==26.5.1')
    if key in ('pw', 'pp'):
        run('npm', 'ci', '--ignore-scripts', '--no-fund', '--no-audit')
        if key == 'pw':
            run('npm', 'run', 'build')
        else:
            run('npm', 'run', 'build', '--workspace=@puppeteer/eslint')
            run('npm', 'run', 'build', '--workspace=@puppeteer-test/test')


def hook_pw(root):
    # The upstream project reads CRPATH for launches. Extend just its fixture
    # table (not the specs) to also exercise an external browser per worker.
    path = root / 'tests/config/testModeFixtures.ts'
    source = path.read_text()
    if 'CONTROL_CONNECT' not in source:
        anchor = "  mode: ['default',"
        assert source.count(anchor) == 1
        path.write_text(source.replace(anchor,
            "  ...(process.env.CONTROL_CONNECT ? {browser: require(process.env.CONTROL_CONNECT)} : {}),\n" + anchor))
    # Its BiDi mode for Chromium, against a WebDriver server instead of a CDP mapper.
    path = root / 'packages/playwright-core/lib/coreBundle.js'
    source = path.read_text()
    if 'CONTROL_BIDI' not in source:
        at = source.index('BidiChromium = class extends BrowserType {')
        body = source[at:]
        for anchor, line in (
                ('async connectToTransport(transport, options, browserLogsCollector) {',
                 'connect(BidiBrowser, this, transport, options, { proxyAuthentication: "credentials", shouldProxyLoopback })'),
                ('async defaultArgs(options, isPersistent, userDataDir) {', 'args(this, options)'),
                ('async waitForReadyState(options, browserLogsCollector) {', 'ready(browserLogsCollector)')):
            body = body.replace(anchor, f'{anchor}\n        if (process.env.CONTROL_BIDI) return require(process.env.CONTROL_BIDI).{line};', 1)
        assert body.count('CONTROL_BIDI') == 6
        path.write_text(source[:at] + body)
    # Upstream derives four ports from workerIndex, which collides with
    # the desktop at 8911 and between shards. Limit growth across restarts
    # by using parallelIndex (workers with the same slot don't overlap).
    path = root / 'tests/config/serverFixtures.ts'
    source = path.read_text()
    if 'CONTROL_PORT' not in source:
        original = '8907 + workerInfo.workerIndex * 4'
        previous = '16007 + workerInfo.workerIndex * 4'
        anchor = original if original in source else previous
        assert source.count(anchor) == 1
        path.write_text(source.replace(anchor,
            'process.env.CONTROL_PORT ? Number(process.env.CONTROL_PORT) + '
            'workerInfo.parallelIndex * 4 : 16007 + workerInfo.workerIndex * 4'))


@contextmanager
def fixture_ports():
    # Keep one disjoint range per live Playwright invocation. Never share
    # ports, even across launch/connect runs on different shards.
    for base in range(12000, 30000, 256):
        with (CACHE / f'ports-{base}').open('w') as lock:
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                continue
            yield base, lock
            return
    raise RuntimeError('No free Playwright fixture range')


def media_tool(key, root):
    """Fetch only the video helper specified in the pinned Playwright release."""
    target = root / 'control-tools'
    with (CACHE / f'{key}.lock').open('w') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if not (target / 'ffmpeg-1013/ffmpeg-linux').is_file():
            cli = (['node', 'packages/playwright/cli.js'] if key == 'pw' else
                   [root / '.venv/bin/python', '-I', '-m', 'playwright'])
            subprocess.run([*cli, 'install', 'ffmpeg'], cwd=root, check=True, timeout=180,
                           env=dict(os.environ, PLAYWRIGHT_BROWSERS_PATH=str(target)))
    return target
