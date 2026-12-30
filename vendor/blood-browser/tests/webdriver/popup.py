"""One identity from window.open() through creation, navigation and close."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import sys
import threading
import websocket
from selenium import webdriver
from selenium.webdriver.chrome.service import Service


class Files(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header('Content-Type','text/html')
        self.end_headers()
        if self.path == '/':
            self.wfile.write(b"<title>Opener</title><iframe src='/old'></iframe>")
        else:
            self.wfile.write(b"<title>Second</title><p>loaded</p>")


def exercise(driver, url):
    driver.get(url + '/')
    tab = driver.current_window_handle
    ws = websocket.create_connection(driver.capabilities['webSocketUrl'], timeout=8, suppress_origin=True)
    records = []
    seq = 0

    def send(method, error=None, **params):
        nonlocal seq
        seq += 1
        ws.send(json.dumps(dict(id=seq, method=method, params=params)))
        while True:
            msg = json.loads(ws.recv())
            if msg['type'] == 'event':
                records.append(msg)
                continue
            assert msg['id'] == seq, msg
            if error is not None:
                assert msg['type'] == 'error' and msg['error'] == error, msg
                return
            assert msg['type'] == 'success', msg
            return msg['result']

    def event(method, target):
        while True:
            for msg in records:
                if msg['method'] == method and msg['params']['context'] == target:
                    return msg['params']
            records.append(json.loads(ws.recv()))

    def evaluate(context, expression):
        return send('script.evaluate', expression=expression, target=dict(context=context),
                    awaitPromise=True)['result']['value']

    try:
        send('session.subscribe',events=['browsingContext.contextCreated',
                                         'browsingContext.contextDestroyed','browsingContext.load'])
        frame = send('browsingContext.getTree',root=tab)['contexts'][0]['children'][0]['context']
        send('browsingContext.navigate',context=frame,url=url + '/changed',wait='complete')
        assert evaluate(frame,'location.pathname') == '/changed'
        send('session.subscribe',events=['browsingContext.historyUpdated'])
        evaluate(tab, "history.pushState(null,'','/pushed'); true")
        assert event('browsingContext.historyUpdated',tab)['url'] == url + '/pushed'
        records.clear()
        evaluate(tab, "history.replaceState({key:1},''); true")
        assert event('browsingContext.historyUpdated',tab)['url'] == url + '/pushed'
        child = evaluate(tab, "window.open('/second')")['context']
        created = event('browsingContext.contextCreated',child)
        assert created['originalOpener'] == tab, created
        event('browsingContext.load',child)
        assert evaluate(child,'document.title') == 'Second'
        assert evaluate(child,'window.opener')['context'] == tab
        assert child in driver.window_handles
        send('browsingContext.close',context=child)
        gone = event('browsingContext.contextDestroyed',child)
        assert gone['originalOpener'] == tab and gone['children'] == [], gone
        assert driver.title == 'Opener'
        opened = 'browsingContext.userPromptOpened'
        send('session.subscribe', events=[opened])
        evaluate(frame, "addEventListener('beforeunload', e => e.preventDefault()); true")
        send('input.performActions', context=frame, actions=[
            dict(type='key', id='activation', actions=[dict(type=t, value='a') for t in ('keyDown','keyUp')])])
        for context in (frame, tab):
            records.clear()
            send('browsingContext.navigate', context=context, url=url + '/cancel', wait='complete',
                 error='unknown error')
            assert event(opened, tab)['type'] == 'beforeunload'
            assert evaluate(frame, 'location.pathname') == '/changed'
        print('BiDi frame load and popup reference, opener, title, destruction: passed')
    finally:
        ws.close()


opts = webdriver.ChromeOptions()
opts.add_argument('--headless')
opts.add_argument('--no-sandbox')
opts.enable_bidi = True
opts.set_capability('unhandledPromptBehavior', {'beforeUnload':'dismiss'})
with ThreadingHTTPServer(('127.0.0.1',0), Files) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        with webdriver.Chrome(service=Service(str(Path(sys.argv[1]).resolve())), options=opts) as driver:
            exercise(driver, f'http://127.0.0.1:{server.server_port}')
    finally:
        server.shutdown()
