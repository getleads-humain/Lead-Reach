"""Portable Selenium service stress, isolation, page crash and watchdog checks.

    timeout 110 python3 tests/webdriver/grid.py /absolute/path/to/blood-browser 24

No /proc, shell or platform-specific driver installer. The only process
signalled in the failure probes is a new direct child of our own service.
"""
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager, ExitStack
from pathlib import Path
import os
import platform
import signal
import subprocess
import sys
import threading
import tempfile
import time
from urllib.parse import quote

from selenium import webdriver
from selenium.common.exceptions import SessionNotCreatedException, TimeoutException, WebDriverException
from selenium.webdriver.chrome.service import Service

exe = str(Path(sys.argv[1]).resolve())
size = int(sys.argv[2]) if len(sys.argv) > 2 else 24
assert 3 <= size <= 128


def options():
    opt = webdriver.ChromeOptions()
    opt.add_argument('--headless')
    return opt


def children(parent):
    rows = subprocess.check_output(['ps', '-A', '-o', 'pid=,ppid='], text=True, timeout=4)
    return {int(pid) for pid, ppid in (row.split() for row in rows.splitlines()) if int(ppid) == parent}


def eventually(predicate, timeout=8):
    stop = time.monotonic() + timeout
    while time.monotonic() < stop:
        if predicate():
            return
        time.sleep(0.03)
    raise AssertionError("deadline waiting for service cleanup")


@contextmanager
def grid():
    p = subprocess.Popen([exe, '--verbose', '--port=0', '--url-base=/wd/hub',
                          f'--max-sessions={size}'], stderr=subprocess.PIPE, text=True)
    try:
        for line in p.stderr:
            if 'WebDriver listening on ' in line:
                url = line.strip().rsplit(' ', 1)[-1]
                yield p, url + '/wd/hub'
                return
        raise AssertionError('service did not start')
    finally:
        p.terminate()
        try:
            p.wait(timeout=5)
        except subprocess.TimeoutExpired:
            p.kill()
            p.wait(timeout=3)
            raise


def client(url):
    return webdriver.Remote(command_executor=url, options=options())


def concurrent(p, url):
    ready = threading.Barrier(size, timeout=30)
    done = threading.Barrier(size, timeout=30)
    ids = set()
    lock = threading.Lock()

    def run(i):
        try:
            with client(url) as d:
                with lock:
                    ids.add(d.session_id)
                assert d.capabilities['platformName'] == ('mac' if sys.platform == 'darwin' else 'linux')
                d.get('data:text/html,' + quote(f'<title>grid-{i}</title><input>'))
                d.find_element('tag name', 'input').send_keys(str(i))
                ready.wait()
                if i == 0:
                    assert len(children(p.pid)) == size
                    try:
                        with client(url):
                            raise AssertionError("session limit not enforced")
                    except SessionNotCreatedException:
                        pass
                assert d.title == f'grid-{i}'
                assert d.execute_script("return document.querySelector('input').value") == str(i)
                d.set_script_timeout(0.15)
                try:
                    d.execute_async_script('void 0')
                    raise AssertionError("unresolved callback should time out")
                except TimeoutException:
                    pass
                assert d.execute_script("return 2+3") == 5
                done.wait()
        except BaseException:
            ready.abort()
            done.abort()
            raise

    start = time.monotonic()
    with ThreadPoolExecutor(max_workers=size) as pool:
        list(pool.map(run, range(size)))
    assert len(ids) == size
    eventually(lambda: not children(p.pid))
    print(f'{size} simultaneous clients: {time.monotonic()-start:.3f}s')


def fault(p, url, stop):
    with ExitStack() as stack:
        survivor = stack.enter_context(client(url))
        survivor.get('data:text/html,<title>Alive</title>')
        before = children(p.pid)
        victim = stack.enter_context(client(url))
        worker, = children(p.pid) - before
        victim.set_script_timeout(0.4 if stop else 5)
        if stop:
            os.kill(worker, signal.SIGSTOP)
        start = time.monotonic()
        with ThreadPoolExecutor(max_workers=1) as pool:
            result = pool.submit(victim.execute_async_script, 'void 0')
            time.sleep(0.08)
            if not stop:
                assert worker in children(p.pid)
                os.kill(worker, signal.SIGKILL)
            assert survivor.title == "Alive"
            try:
                result.result(4)
                raise AssertionError("lost page should fail the command")
            except WebDriverException as e:
                if stop:
                    assert isinstance(e, TimeoutException), e
            assert not victim.window_handles
        eventually(lambda: children(p.pid) == before)
        with client(url) as replacement:
            assert replacement.execute_script('return location.href') == 'about:blank'
        print(f'{"watchdog" if stop else "crash"} and replacement: {time.monotonic()-start:.3f}s')
    eventually(lambda: not children(p.pid))


print(platform.system(), platform.machine())
with webdriver.Chrome(service=Service(exe, service_args=['--verbose']), options=options()) as browser:
    assert browser.title == ''
with tempfile.TemporaryDirectory() as td:
    path = Path(td) / "service.log"
    for i in range(2):
        service = Service(exe, service_args=['--append-log'], log_output=str(path))
        with webdriver.Chrome(service=service, options=options()):
            lines = path.read_text().splitlines()
            assert len(lines) == i+1 and str(service.port) in lines[-1], lines
            assert 'blood-browser' in lines[-1]
with grid() as (service, address):
    concurrent(service, address)
    fault(service, address, False)
    fault(service, address, True)
