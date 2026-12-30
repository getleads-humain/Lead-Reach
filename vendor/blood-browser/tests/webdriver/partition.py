"""One name, domain and path across two top-level sites plus the ordinary jar."""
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
        cookies = self.headers.get('Cookie', '')
        self.send_response(200)
        self.send_header('Content-Type','text/html')
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        if self.path == '/embed':
            self.wfile.write(f'<iframe src="http://127.0.0.1:{self.server.server_port}/child"></iframe>'.encode())
        else:
            self.wfile.write(f'<title>{cookies}</title><p>ok</p>'.encode())


def exercise(driver, url):
    ws = websocket.create_connection(driver.capabilities['webSocketUrl'], timeout=6, suppress_origin=True)
    seq = 0

    def send(command, **params):
        nonlocal seq
        seq += 1
        ws.send(json.dumps(dict(id=seq, method=command, params=params)))
        answer = json.loads(ws.recv())
        assert answer['id'] == seq and answer['type'] == 'success', answer
        return answer['result']

    a = dict(type='storageKey',sourceOrigin='http://127.0.0.1')
    b = dict(type='storageKey',sourceOrigin='https://other.example')
    match = dict(name='scope')

    def values(**scope):
        return sorted(c['value']['value'] for c in send('storage.getCookies', filter=match, **scope)['cookies'])

    try:
        for site, value in [(None,'regular'),(a,'first'),(b,'other')]:
            scope = dict(partition=site) if site else {}
            cookie = dict(name='scope', value=dict(type='string', value=value),
                          domain='127.0.0.1', secure=True, sameSite='none', path='/')
            send('storage.setCookie', cookie=cookie, **scope)
        assert values() == ['first','other','regular'], values()
        assert values(partition=a) == ['first']
        assert values(partition=b) == ['other']
        driver.get(url)
        assert sorted(driver.title.split('; ')) == ['scope=first','scope=regular'], driver.title
        visible = driver.execute_script('return document.cookie')
        assert sorted(visible.split('; ')) == ['scope=first','scope=regular'], visible
        driver.execute_script("document.cookie='scope=changed; Secure; SameSite=None; Partitioned; Path=/'")
        driver.get(url + '/check')
        assert sorted(driver.title.split('; ')) == ['scope=changed','scope=regular'], driver.title
        assert values() == ['changed','other','regular'], values()
        third = dict(type='storageKey',sourceOrigin='http://localhost')
        cookie['value']['value'] = 'not-embedded'
        send('storage.setCookie', cookie=cookie, partition=third)
        driver.get(url.replace('127.0.0.1','localhost') + '/embed')
        driver.switch_to.frame(0)
        # The BiDi storageKey above has no cross-site ancestor. A
        # cross-site child gets a distinct partition even on this top site.
        for expr in ('document.title','document.cookie'):
            assert 'scope=not-embedded' not in driver.execute_script('return ' + expr)
        driver.execute_script("document.cookie='scope=embedded; Secure; SameSite=None; Partitioned; Path=/'")
        driver.switch_to.default_content()
        driver.get(url.replace('127.0.0.1','localhost') + '/embed')
        driver.switch_to.frame(0)
        # Both the HTTP request and the document select the same jar.
        for expr in ('document.title','document.cookie'):
            pairs = driver.execute_script('return ' + expr).split('; ')
            assert 'scope=embedded' in pairs and 'scope=changed' not in pairs and 'scope=other' not in pairs and 'scope=not-embedded' not in pairs, pairs
        driver.switch_to.default_content()
        send('storage.deleteCookies', partition=third, filter=match)
        send('storage.deleteCookies', partition=a, filter=match)
        assert values() == ['other','regular'], values()
        driver.get(url + '/after')
        assert driver.title == 'scope=regular', driver.title
        print('BiDi partition keys, HTTP, document.cookie, replacement and deletion: passed')
    finally:
        ws.close()


opts = webdriver.ChromeOptions()
opts.add_argument('--headless')
opts.add_argument('--no-sandbox')
opts.enable_bidi = True
with ThreadingHTTPServer(('127.0.0.1',0), Files) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        with webdriver.Chrome(service=Service(str(Path(sys.argv[1]).resolve())), options=opts) as driver:
            exercise(driver, f'http://127.0.0.1:{server.server_port}')
    finally:
        server.shutdown()
