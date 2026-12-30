"""Hold open real document responses, not timed sleeps in the renderer."""
import concurrent.futures
import http.client
import os
import sys
import threading
import time

from warm import Origin, Page, call, service, verify


class Gate(Page):
    def do_GET(self):
        if self.path == '/hold':
            self.server.release.wait(15)
        super().do_GET()


def metrics(port):
    c = http.client.HTTPConnection('127.0.0.1', port, timeout=3)
    try:
        c.request('GET', '/metrics')
        r = c.getresponse()
        assert r.status == 200
        return dict((key, float(value)) for key, value in
                    (line.split() for line in r.read().decode().splitlines() if line.startswith('blood_browser_')))
    finally:
        c.close()


def run(origin, workers, limit):
    def render():
        c = http.client.HTTPConnection('127.0.0.1', port, timeout=20)
        try:
            assert call(c, dict(url=origin.url+'/hold')).strip() == b'# Small page\n\nnone'
        finally:
            c.close()

    origin.release.clear()
    with service(sys.argv[1], workers) as (port, _), concurrent.futures.ThreadPoolExecutor(limit+1) as clients:
        tasks = [clients.submit(render) for _ in range(limit+1)]
        try:
            end = time.monotonic()+8
            while True:
                m = metrics(port)
                busy = m['blood_browser_workers{state="busy"}']
                queued = m['blood_browser_queue']
                assert busy <= limit
                if busy == limit and queued == 1:
                    break
                assert time.monotonic() < end, (busy, queued, limit)
                time.sleep(.025)
        finally:
            origin.release.set()
        for task in tasks:
            task.result()
        assert metrics(port)['blood_browser_worker_starts_total'] == limit
        print('blocked renders:', limit, 'queued:', int(queued))


with Origin(('127.0.0.1', 0), Gate) as origin:
    origin.url = 'http://127.0.0.1:'+str(origin.server_port)
    origin.release = threading.Event()
    threading.Thread(target=origin.serve_forever, daemon=True).start()
    try:
        for flags, expected in (([], 1), (['--cold-workers'], 10)):
            with service(sys.argv[1], 1, extra=flags) as (port, _):
                opened = verify(port, origin)
                assert opened == expected, (flags, opened)
        run(origin, 1, 1)
        if sys.platform == 'linux':
            run(origin, None, 3*min(8, len(os.sched_getaffinity(0))))
    finally:
        origin.shutdown()
