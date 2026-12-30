"""Issue a blocking navigation, fulfill it over the same BiDi connection, read the body."""
import base64
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import threading
from pathlib import Path
import sys
import websocket
from selenium import webdriver
from selenium.webdriver.chrome.service import Service


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        if self.path == '/echo':
            self.server.sent = self.headers.get('Cookie')
        self.send_response(200)
        self.send_header('Content-Type', 'text/html')
        self.end_headers()
        self.wfile.write(b'<title>ok</title>')


opts = webdriver.ChromeOptions()
opts.add_argument('--headless')
opts.add_argument('--no-sandbox')
opts.enable_bidi = True
with webdriver.Chrome(service=Service(str(Path(sys.argv[1]).resolve())), options=opts) as d:
    tab = d.current_window_handle
    ws = websocket.create_connection(d.capabilities["webSocketUrl"], suppress_origin=True, timeout=6)
    events = []
    replies = {}

    def send(i, method, **params):
        ws.send(json.dumps(dict(id=i, method=method, params=params)))

    def read():
        obj = json.loads(ws.recv())
        if obj["type"] == "event":
            events.append(obj)
        else:
            assert obj["type"] == "success", obj
            replies[obj["id"]] = obj["result"]

    def wait(i):
        while i not in replies:
            read()
        return replies[i]

    try:
        send(1, 'session.subscribe', events=['network', 'log.entryAdded'])
        wait(1)
        send(2, 'network.addDataCollector', dataTypes=['response'], maxEncodedDataSize=100000)
        collector = wait(2)['collector']
        url = 'http://127.0.0.1:9097/nav'
        send(3, 'network.addIntercept', phases=['beforeRequestSent'], urlPatterns=[dict(type='string', pattern=url)])
        intercept = wait(3)['intercept']
        send(4, 'browsingContext.navigate', context=tab, url=url, wait='complete')
        while not any(e["params"].get("isBlocked") for e in events):
            read()
        params = next(e["params"] for e in events if e["params"].get("isBlocked"))
        assert intercept in params['intercepts']
        rid = params['request']['request']
        html = '<title>Fulfilled</title><script>console.log("hello")</script>'
        send(5, 'network.provideResponse', request=rid, statusCode=200,
             headers=[dict(name='Content-Type', value=dict(type='string', value='text/html'))],
             body=dict(type='string', value=html))
        wait(5)
        wait(4)
        assert d.title == 'Fulfilled', d.title
        send(6, 'network.getData', request=rid, dataType='response', collector=collector)
        body = wait(6)["bytes"]
        assert (base64.b64decode(body['value']).decode() if body['type'] == 'base64' else body['value']) == html
        assert any(e['method'] == 'log.entryAdded' and e['params']['text'] == 'hello' for e in events)
        assert any(e['method'] == 'network.responseCompleted' for e in events)
        send(7, 'network.removeIntercept', intercept=intercept)
        wait(7)
        # Request headers describe the wire; the cookie list describes the matching store entries.
        with ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server:
            threading.Thread(target=server.serve_forever, daemon=True).start()
            try:
                origin = f'http://127.0.0.1:{server.server_port}'
                d.get(origin + '/')
                d.execute_script("document.cookie='kept=stored'; document.cookie='removed=old'")
                echo = origin + '/echo'
                send(8, 'network.addIntercept', phases=['beforeRequestSent'], urlPatterns=[dict(type='string', pattern=echo)])
                rule = wait(8)['intercept']
                send(9, 'browsingContext.navigate', context=tab, url=echo, wait='complete')
                while not any(rule in e['params'].get('intercepts', []) for e in events):
                    read()
                paused = next(e['params'] for e in events if rule in e['params'].get('intercepts', []))
                key = paused['request']['request']
                send(10, 'network.continueRequest', request=key, cookies=[
                    dict(name=name, value=dict(type='string', value='wire')) for name in ['new', 'kept']])
                wait(10)
                wait(9)
                assert {pair.strip() for pair in server.sent.split(';')} == {'new=wire', 'kept=wire'}, server.sent
                completed = next(e['params']['request'] for e in events
                                 if e['method'] == 'network.responseCompleted' and e['params']['request']['request'] == key)
                assert [(c['name'], c['value']['value']) for c in completed['cookies']] == [('kept', 'stored')], completed
                assert {pair.strip() for pair in d.execute_script('return document.cookie').split(';')} == {'kept=stored', 'removed=old'}
            finally:
                server.shutdown()
        print('BiDi network: passed')
    finally:
        ws.close()
