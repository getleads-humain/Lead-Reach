"""Loopback-only permission overrides in one of two WebDriver sessions."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import sys
import websocket
import threading
from pathlib import Path

from selenium import webdriver
from selenium.webdriver.chrome.service import Service


class Empty(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/html")
        self.end_headers()
        self.wfile.write(b"<title>Permissions</title>")


def start():
    options = webdriver.ChromeOptions()
    options.add_argument("--headless")
    options.add_argument("--no-sandbox")
    options.enable_bidi = True
    return webdriver.Chrome(service=Service(str(Path(sys.argv[1]).resolve())), options=options)


def current(d):
    return d.execute_script("return navigator.permissions.query({name:'geolocation'}).then(x => x.state)")


with ThreadingHTTPServer(("127.0.0.1", 0), Empty) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        origin = f"http://127.0.0.1:{server.server_port}"
        with start() as d, start() as other:
            d.get(origin)
            other.get(origin)
            before = current(other)
            d.command_executor.add_command('permissions', 'POST', '/session/$sessionId/permissions')
            d.execute('permissions', {"descriptor": {"name": "geolocation"}, "state": "denied"})
            assert current(d) == "denied"
            d.permissions.set_permission("geolocation", "granted", origin)
            assert current(d) == "granted"
            assert current(other) == before
            d.execute_cdp_cmd('Emulation.setGeolocationOverride', dict(
                latitude=4, longitude=2, accuracy=1, altitude=7, altitudeAccuracy=3,
                heading=232, speed=4))
            position = d.execute_async_script("""
                const done = arguments[0];
                navigator.geolocation.getCurrentPosition(p => {
                    const c = p.coords;
                    done([c.latitude,c.longitude,c.accuracy,c.altitude,c.altitudeAccuracy,c.heading,c.speed]);
                }, () => done(null));
            """)
            assert position == [4,2,1,7,3,232,4], position
            ws = websocket.create_connection(d.capabilities['webSocketUrl'], timeout=5, suppress_origin=True)
            try:
                base = dict(context=d.current_window_handle)
                for i, state in enumerate(['powered-on', 'powered-off', 'absent', 'powered-on']):
                    ws.send(json.dumps(dict(id=i, method='bluetooth.simulateAdapter',
                                            params=dict(state=state, **base))))
                    reply = json.loads(ws.recv())
                    assert reply['type'] == 'success', reply
                    assert d.execute_script('return navigator.bluetooth.getAvailability()') == (state != 'absent')
                d.refresh()
                assert d.execute_script('return navigator.bluetooth.getAvailability()') is True
                assert other.execute_script('return typeof navigator.bluetooth') == 'undefined'
                ws.send(json.dumps(dict(id=9, method='bluetooth.disableSimulation', params=base)))
                assert json.loads(ws.recv())['type'] == 'success'
                assert d.execute_script('return navigator.bluetooth.getAvailability()') is False
            finally:
                ws.close()
            print("WebDriver permissions and isolated simulated adapter: passed")
    finally:
        server.shutdown()
