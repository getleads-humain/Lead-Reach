"""Collector ownership is specific to both collector and data type. Test with both ChromeDriver and Blood."""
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
        self.send_header('Content-Type', 'text/html')
        self.end_headers()
        self.wfile.write(b'<title>collector</title>')

    def do_POST(self):
        assert self.rfile.read(int(self.headers['content-length'])) == b'post data'
        self.send_response(200)
        self.send_header('Content-Type', 'application/octet-stream')
        self.end_headers()
        self.wfile.write(bytes([255, 0, 97]))


def exercise(driver, origin):
    driver.get(origin + '/')
    tab = driver.current_window_handle
    ws = websocket.create_connection(driver.capabilities['webSocketUrl'], timeout=6, suppress_origin=True)
    records = []

    def send(i, method, error=None, **params):
        ws.send(json.dumps(dict(id=i, method=method, params=params)))
        while True:
            msg = json.loads(ws.recv())
            if msg['type'] == 'event':
                records.append(msg)
                continue
            if error:
                assert msg['type'] == 'error' and msg['error'] == error, msg
                return
            assert msg['id'] == i and msg['type'] == 'success', msg
            return msg['result']

    try:
        send(1, 'session.subscribe', events=['network.responseCompleted'])
        a = send(2, 'network.addDataCollector', dataTypes=['request','response'],
                 userContexts=['default'], maxEncodedDataSize=1024)['collector']
        b = send(3, 'network.addDataCollector', dataTypes=['response'],
                 contexts=[tab], maxEncodedDataSize=1024)['collector']
        send(4, 'network.setCacheBehavior', cacheBehavior='bypass', contexts=[tab])
        hints = 'userAgentClientHints.setClientHintsOverride'
        prior = driver.execute_script('return navigator.userAgentData.platform')
        send(100,hints,contexts=[tab],clientHints=dict(mobile=True, platform='TestOS', architecture='TestCPU',
             brands=[dict(brand='Test browser', version='1')]))
        assert driver.execute_script('return navigator.userAgentData.mobile') is True
        assert driver.execute_script("return navigator.userAgentData.getHighEntropyValues(['architecture']).then(d=>d.architecture)") == 'TestCPU'
        driver.execute_script("document.cookie='fixture=present; Path=/'")
        driver.set_script_timeout(4)
        assert driver.execute_async_script('''
            const done = arguments[0];
            fetch('/post', {method:'POST', body:'post data'})
                .then(r=>r.text()).then(()=>done(true),()=>done(false));
        ''')
        send(5, 'network.setCacheBehavior', cacheBehavior='default', contexts=[tab])
        rid = next(e['params']['request']['request'] for e in records
                   if e['params']['request']['url'] == origin + '/post')
        request = next(e['params']['request'] for e in records if e['params']['request']['request'] == rid)
        headers = {h['name'].lower():h['value']['value'] for h in request['headers']}
        assert headers.get('cookie') == 'fixture=present', headers
        assert headers.get('sec-ch-ua-platform') == '"TestOS"', headers
        assert headers.get('sec-ch-ua-mobile') == '?1', headers
        assert headers.get('sec-ch-ua') == '"Test browser";v="1"', headers
        send(101,hints,contexts=[tab],clientHints=None)
        assert driver.execute_script('return navigator.userAgentData.platform') == prior
        assert request['timings']['responseEnd'] >= request['timings']['responseStart'] > 0
        req = dict(request=rid, collector=a, dataType='request')
        res = dict(request=rid, collector=a, dataType='response')
        assert send(6, 'network.getData', **req, disown=True)['bytes'] == dict(type='string', value='post data')
        send(7, 'network.getData', **req, error='no such network data')
        send(8, 'network.disownData', **res)
        send(9, 'network.getData', **res, error='no such network data')
        res['collector'] = b
        assert send(10, 'network.getData', **res)['bytes'] == dict(type='base64', value='/wBh')
        send(11, 'network.removeDataCollector', collector=b)
        send(12, 'network.getData', **res, error='no such network collector')
        print('BiDi request/response collector ownership, binary data and cache control: passed')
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
