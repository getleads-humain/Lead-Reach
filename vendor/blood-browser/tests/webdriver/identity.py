"""Loopback-only FedCM test provider: no real identity or ambient credentials."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import sys
import threading
from urllib.parse import parse_qs

from selenium import webdriver
from selenium.common.exceptions import NoAlertPresentException
from selenium.webdriver.chrome.service import Service


class Provider(BaseHTTPRequestHandler):
    def reply(self, body):
        self.send_response(200)
        self.send_header('Content-Type','application/json')
        self.end_headers()
        self.wfile.write(json.dumps(body).encode())

    def do_GET(self):
        if self.path == '/':
            self.send_response(200)
            self.send_header('Content-Type','text/html')
            self.send_header('Set-Cookie','unrelated=cookie; Path=/')
            self.end_headers()
            self.wfile.write(b'<title>Local provider</title>')
        elif self.path == '/config':
            assert not self.headers.get('Cookie')
            self.reply(dict(accounts_endpoint='accounts',id_assertion_endpoint='/assert'))
        elif self.path == '/accounts':
            assert not self.headers.get('Cookie')
            self.reply(dict(accounts=[dict(name='Test User',id='local',email='test@example.invalid')]))
        else:
            self.send_error(404)

    def do_POST(self):
        assert self.path == '/assert' and not self.headers.get('Cookie')
        fields = parse_qs(self.rfile.read(int(self.headers['Content-Length'])).decode())
        assert fields['client_id'] == ['local&test'] and fields['account_id'] == ['local']
        self.server.submitted += 1
        self.reply(dict(token='local-test-result'))


def exercise(driver, provider):
    driver.get(f'http://localhost:{provider.server_port}/')
    driver.set_script_timeout(6)
    driver.fedcm.disable_delay()
    start = """
      window.result = navigator.credentials.get({identity:{providers:[
        {configURL: arguments[0], clientId:'local&test'}
      ]}}).then(c=>c.token, e=>e.name)
    """
    driver.execute_script(start, '/config')
    dialog = driver.fedcm_dialog(timeout=6)
    assert dialog.type == 'AccountChooser' and dialog.get_accounts()[0].name == 'Test User'
    dialog.select_account(0)
    assert provider.submitted == 0
    dialog.dismiss()
    assert driver.execute_script('return result') == 'NotAllowedError'
    assert provider.submitted == 0
    driver.fedcm.reset_cooldown()
    driver.execute_script(start, '/config')
    dialog = driver.fedcm_dialog(timeout=6)
    dialog.select_account(0)
    dialog.accept()
    assert driver.execute_script('return result') == 'local-test-result'
    assert provider.submitted == 1
    driver.execute_script(start, f'http://127.0.0.1:{provider.server_port}/config')
    assert driver.execute_script('return result') == 'SecurityError'
    try:
        _ = driver.dialog.title
        raise AssertionError('unexpected dialog')
    except NoAlertPresentException:
        pass
    print('Local identity provider, cancellation, confirmation and origin guard: passed')


opts = webdriver.ChromeOptions()
opts.add_argument('--headless')
with ThreadingHTTPServer(('127.0.0.1',0), Provider) as server:
    server.submitted = 0
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        with webdriver.Chrome(service=Service(str(Path(sys.argv[1]).resolve())), options=opts) as client:
            exercise(client,server)
    finally:
        server.shutdown()
