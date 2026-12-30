"""Portable worker: python3 tests/webdriver/native.py /path/to/blood-browser

No browser installer, /proc, pip, package manager or external network needed.
Run this on the native arm64 and Linux artifacts, under a 60-second timeout.
"""
from http.client import HTTPConnection
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import platform
import signal
import subprocess
import sys
import threading

exe = str(Path(sys.argv[1]).resolve())
expected = {'Darwin': 'mac', 'Linux': 'linux'}[platform.system()]
print('Native WebDriver:', platform.system(), platform.machine(), flush=True)


def deadline(signum, frame):
    raise TimeoutError('standalone WebDriver smoke deadline')


signal.signal(signal.SIGALRM, deadline)
signal.alarm(55)
service = subprocess.Popen([exe, '--verbose', '--port=0', '--url-base=/wd/hub'],
                           stderr=subprocess.PIPE, text=True)
barrier = threading.Barrier(6, timeout=8)


def command(verb, url, data=None):
    http = HTTPConnection('127.0.0.1', port, timeout=5)
    try:
        body = json.dumps(data).encode() if data is not None else None
        http.request(verb, '/wd/hub' + url, body, {'Content-Type': 'application/json'})
        reply = http.getresponse()
        result = json.loads(reply.read())['value']
        assert reply.status == 200, (verb, url, reply.status, result)
        return result
    finally:
        http.close()


def session(i):
    url = None
    try:
        info = command('POST', '/session', dict(capabilities=dict(alwaysMatch={
            'browserName': 'chrome', 'webSocketUrl': True,
            'goog:chromeOptions': {'args': ['--headless']}})))
        url = '/session/' + info['sessionId']
        caps = info['capabilities']
        assert caps['platformName'] == expected, caps['platformName']
        assert caps['webSocketUrl'].endswith('/wd/hub' + url)
        title = 'native-' + str(i)
        command('POST', url + '/url', dict(url='data:text/html,<title>' + title + '</title><p>ok</p>'))
        barrier.wait()
        assert command('GET', url + '/title') == title
        assert command('GET', url + '/screenshot').startswith('iVBORw0KGgo')
        return info['sessionId']
    except BaseException:
        barrier.abort()
        raise
    finally:
        if url:
            command('DELETE', url)


try:
    # With --verbose, the browser may announce its BiDi endpoint before the
    # HTTP WebDriver endpoint. Read stderr asynchronously so a broken startup
    # cannot block forever, and retain every unexpected line for diagnostics.
    startup_lines = []
    startup_done = threading.Event()

    def read_startup():
        for line in service.stderr:
            startup_lines.append(line.rstrip())
            if 'WebDriver listening on ' in line:
                startup_done.set()
                return
        startup_done.set()

    threading.Thread(target=read_startup, daemon=True).start()
    assert startup_done.wait(8), 'timed out waiting for HTTP WebDriver endpoint; stderr: ' + repr(startup_lines)
    line = next((line for line in startup_lines if 'WebDriver listening on ' in line), '')
    assert line, 'WebDriver service exited before announcing HTTP endpoint; stderr: ' + repr(startup_lines)
    port = int(line.rsplit(':', 1)[-1])
    assert command('GET', '/status')['ready']
    with ThreadPoolExecutor(max_workers=6) as pool:
        assert len(set(pool.map(session, range(6)))) == 6
    assert command('GET', '/status')['ready']
    command('GET', '/shutdown')
    assert service.wait(timeout=6) == 0
    print('Native WebDriver: 6 isolated sessions, screenshots, service shutdown passed')
finally:
    if service.poll() is None:
        service.kill()
        service.wait(timeout=3)
    signal.alarm(0)
