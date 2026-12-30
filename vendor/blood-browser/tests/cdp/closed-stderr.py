"""A launcher that stops reading diagnostics must not take down DevTools.

Run: python3 tests/cdp/closed-stderr.py BIN
"""
import http.client
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time


def check(binary, profile):
    # Close before spawning so the first diagnostic hits EPIPE deterministically,
    # rather than racing the two listening announcements like a real launcher.
    reader, writer = os.pipe()
    os.close(reader)
    with os.fdopen(writer, 'wb') as sink:
        child = subprocess.Popen([binary, '--remote-debugging-port=0',
                                  f'--user-data-dir={profile}', 'about:blank'], stderr=sink)
    try:
        deadline = time.monotonic() + 10
        active = profile / 'DevToolsActivePort'
        while not active.exists():
            if child.poll() is not None or time.monotonic() >= deadline:
                raise RuntimeError(f'no DevTools endpoint (exit: {child.poll()})')
            time.sleep(0.01)
        port, endpoint = active.read_text().splitlines()
        conn = http.client.HTTPConnection('127.0.0.1', int(port), timeout=5)
        try:
            conn.request('GET', '/json/version')
            response = conn.getresponse()
            assert response.status == 200
            assert json.load(response)['webSocketDebuggerUrl'].endswith(endpoint)
        finally:
            conn.close()
    finally:
        child.terminate()
        try:
            child.wait(timeout=5)
        except subprocess.TimeoutExpired:
            child.kill()
            child.wait()
            raise


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as directory:
        check(sys.argv[1], Path(directory))
