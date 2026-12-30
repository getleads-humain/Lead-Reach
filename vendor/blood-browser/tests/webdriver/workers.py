"""Dedicated worker realms are not frames. Test with both ChromeDriver and Blood."""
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
        source = b'<title>owner</title>'
        mime = 'text/html'
        if self.path == '/worker.js':
            mime = 'text/javascript'
            source = b"self.marker = 37; postMessage('ready');"
        self.send_response(200)
        self.send_header('Content-Type', mime)
        self.end_headers()
        self.wfile.write(source)


def exercise(driver, origin):
    driver.get(origin + '/')
    tab = driver.current_window_handle
    ws = websocket.create_connection(driver.capabilities['webSocketUrl'], timeout=6, suppress_origin=True)
    records = []

    def send(i, method, **params):
        ws.send(json.dumps(dict(id=i, method=method, params=params)))
        while True:
            msg = json.loads(ws.recv())
            if msg['type'] == 'event':
                records.append(msg)
                continue
            assert msg['id'] == i and msg['type'] == 'success', msg
            return msg['result']

    try:
        send(1, 'session.subscribe', events=['script.realmCreated', 'script.realmDestroyed'])
        parent = send(2, 'script.getRealms', context=tab, type='window')['realms'][0]['realm']
        driver.set_script_timeout(4)
        driver.execute_async_script("""
            const done = arguments[0];
            window.task = new Worker('/worker.js');
            task.onmessage = () => done(true);
            task.onerror = () => done(false);
        """)
        realms = send(3, 'script.getRealms', type='dedicated-worker', context=tab)['realms']
        assert len(realms) == 1, (realms, records)
        worker = realms[0]
        assert worker['owners'] == [parent], worker
        assert any(rec['params']['realm'] == worker['realm'] for rec in records), records
        assert not send(4, 'browsingContext.getTree', root=tab)['contexts'][0]['children']
        target = dict(realm=worker['realm'])
        result = send(5, 'script.evaluate', target=target, expression='({answer:self.marker+5})',
                      awaitPromise=True, resultOwnership='root')
        handle = result['result']['handle']
        result = send(6, 'script.callFunction', target=target,
                      functionDeclaration='async obj => obj.answer', arguments=[dict(handle=handle)],
                      awaitPromise=True)
        assert result['result']['value'] == 42, result
        send(7, 'script.disown', target=target, handles=[handle])
        driver.execute_script('task.terminate()')
        while not any(r['method'] == 'script.realmDestroyed' and r['params']['realm'] == worker['realm'] for r in records):
            records.append(json.loads(ws.recv()))
        assert not send(8, 'script.getRealms', type='dedicated-worker')['realms']
        print('BiDi worker create, evaluate, await, handle, disown and terminate: passed')
    finally:
        ws.close()


opts = webdriver.ChromeOptions()
opts.add_argument('--headless')
opts.add_argument('--no-sandbox')
opts.enable_bidi = True
with ThreadingHTTPServer(('127.0.0.1', 0), Files) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        with webdriver.Chrome(service=Service(str(Path(sys.argv[1]).resolve())), options=opts) as driver:
            exercise(driver, f'http://127.0.0.1:{server.server_port}')
    finally:
        server.shutdown()
