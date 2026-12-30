"""Response-stage interception over the native WebDriver BiDi session."""
import base64
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys
import threading
import websocket
from selenium import webdriver
from selenium.webdriver.chrome.service import Service


class Local(BaseHTTPRequestHandler):
    def do_POST(self):
        self.send_response(200)
        self.send_header('Content-Type', 'text/html')
        self.end_headers()
        self.wfile.write(b'<title>posted</title>')

    def do_GET(self):
        self.send_response(200)
        self.send_header('Content-Type', 'text/html')
        self.end_headers()
        self.wfile.write(b'<title>original</title>')


def exercise(d, url):
    ws = websocket.create_connection(d.capabilities['webSocketUrl'], suppress_origin=True, timeout=8)
    replies = {}
    events = []

    def send(i, command, **params):
        ws.send(json.dumps(dict(id=i, method=command, params=params)))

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
        send(1, 'session.subscribe', events=['network'])
        wait(1)
        send(2, 'network.addIntercept', phases=['responseStarted'], urlPatterns=[dict(type='string', pattern=url)])
        intercept = wait(2)['intercept']
        tab = d.current_window_handle
        for n in (10, 20):
            events.clear()
            send(n, 'browsingContext.navigate', context=tab, url=url, wait='complete')
            while not any(e['params'].get('isBlocked') for e in events):
                read()
            start = next(e for e in events if e['params'].get('isBlocked'))
            assert start['method'] == 'network.responseStarted', start
            p = start['params']
            assert intercept in p['intercepts'] and p['response']['status'] == 200
            rid = p['request']['request']
            if n == 10:
                send(n+1, 'network.provideResponse', request=rid, statusCode=201,
                     headers=[dict(name='content-type', value=dict(type='string', value='text/html'))],
                     body=dict(type='base64', value=base64.b64encode(b'<title>modified</title>').decode()))
            else:
                send(n+1, 'network.continueResponse', request=rid, statusCode=202, reasonPhrase='Accepted',
                     headers=[dict(name='content-type', value=dict(type='string', value='text/html'))])
            wait(n+1)
            wait(n)
            assert d.title == ('modified' if n == 10 else 'original'), d.title
            assert len([e for e in events if e['method'] == 'network.responseStarted' and e['params']['request']['request'] == rid]) == 1
        send(30, 'network.removeIntercept', intercept=intercept)
        wait(30)
        send(31, 'network.addIntercept', phases=['beforeRequestSent'], urlPatterns=[dict(type='string',pattern=url)])
        wait(31)
        events.clear()
        send(32, 'browsingContext.navigate', context=tab, url=url, wait='complete')
        while not any(e['params'].get('isBlocked') for e in events):
            read()
        blocked = next(e['params']['request'] for e in events if e['params'].get('isBlocked'))
        assert blocked['method'] == 'GET'
        send(33, 'network.continueRequest', request=blocked['request'], method='POST')
        wait(33)
        wait(32)
        assert d.title == 'posted'
        final = next(e['params']['request'] for e in events if e['method'] == 'network.responseCompleted'
                     and e['params']['request']['request'] == blocked['request'])
        assert final['method'] == 'POST', final
        print('BiDi response holds and request method override: passed')
    finally:
        ws.close()


opts = webdriver.ChromeOptions()
opts.add_argument('--headless')
opts.add_argument('--no-sandbox')
opts.enable_bidi = True
with ThreadingHTTPServer(('127.0.0.1', 0), Local) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        with webdriver.Chrome(service=Service(str(Path(sys.argv[1]).resolve())), options=opts) as driver:
            exercise(driver, f'http://127.0.0.1:{server.server_port}/')
    finally:
        server.shutdown()
