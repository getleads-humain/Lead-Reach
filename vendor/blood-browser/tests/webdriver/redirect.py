"""One completion per redirect hop; cookies added by a response interceptor."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import sys
import threading
import websocket
from selenium import webdriver
from selenium.webdriver.chrome.service import Service


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == '/start':
            self.send_response(302)
            self.send_header('Location', '/end')
        else:
            self.send_response(200)
        self.send_header('Content-Type', 'text/html')
        self.end_headers()
        self.wfile.write(b'<title>hi</title>')


def test(d, base):
    tab = d.current_window_handle
    ws = websocket.create_connection(d.capabilities['webSocketUrl'], timeout=6, suppress_origin=True)
    replies = {}
    events = []

    def send(i, method, **params):
        ws.send(json.dumps(dict(id=i, method=method, params=params)))

    def read():
        obj = json.loads(ws.recv())
        if obj['type'] == 'event':
            events.append(obj)
        else:
            assert obj['type'] == 'success', obj
            replies[obj['id']] = obj['result']

    def wait(i):
        while i not in replies:
            read()
        return replies[i]

    try:
        send(1, 'session.subscribe', events=['network.responseStarted', 'network.responseCompleted'])
        wait(1)
        send(2, 'network.addIntercept', phases=['responseStarted'],
             urlPatterns=[dict(type='string', pattern=base+'/end')])
        wait(2)
        send(3, 'browsingContext.navigate', context=tab, url=base+'/start', wait='complete')
        while not any(e['params'].get('isBlocked') for e in events):
            read()
        request = next(e['params']['request']['request'] for e in events if e['params'].get('isBlocked'))
        send(4, 'network.continueResponse', request=request,
             cookies=[dict(name='extra', value=dict(type='string', value='added'), path='/')])
        wait(4)
        wait(3)
        hops = [(e['params']['redirectCount'], e['params']['response']['status']) for e in events
                if e['method'] == 'network.responseCompleted' and
                e['params']['request']['url'] in [base+'/start', base+'/end']]
        assert hops == [(0, 302), (1, 200)], hops
        assert d.execute_script("return document.cookie") == 'extra=added', d.get_cookies()
        print('BiDi redirect and cookie checks passed')
    finally:
        ws.close()


opts = webdriver.ChromeOptions()
opts.add_argument('--headless')
opts.add_argument('--no-sandbox')
opts.enable_bidi = True
with ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        with webdriver.Chrome(service=Service(str(Path(sys.argv[1]).resolve())), options=opts) as driver:
            test(driver, f'http://127.0.0.1:{server.server_port}')
    finally:
        server.shutdown()
