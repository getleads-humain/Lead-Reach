"""BiDi controls and observes the same download path the classic page uses."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import sys
import tempfile
import threading
import websocket
from selenium import webdriver
from selenium.webdriver.chrome.service import Service


class Files(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        if self.path == "/download":
            self.send_header("Content-Disposition", 'attachment; filename="answer.txt"')
            self.send_header("Content-Type", "application/octet-stream")
            self.end_headers()
            self.wfile.write(b"42")
        else:
            self.send_header("Content-Type", "text/html")
            self.end_headers()
            self.wfile.write(b'<a href="/download">Fetch</a>')


options = webdriver.ChromeOptions()
options.enable_bidi = True
options.add_argument("--headless")
options.add_argument("--no-sandbox")
with ThreadingHTTPServer(("127.0.0.1", 0), Files) as server, tempfile.TemporaryDirectory() as folder:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        with webdriver.Chrome(service=Service(str(Path(sys.argv[1]).resolve())), options=options) as d:
            ws = websocket.create_connection(d.capabilities["webSocketUrl"], suppress_origin=True, timeout=6)
            try:
                for i, method, params in [
                    (1, "browser.setDownloadBehavior", {"downloadBehavior": {
                        "type": "allowed", "destinationFolder": folder}}),
                    (2, "session.subscribe", {"events": [
                        "browsingContext.downloadWillBegin", "browsingContext.downloadEnd"]}),
                ]:
                    ws.send(json.dumps(dict(id=i, method=method, params=params)))
                    reply = json.loads(ws.recv())
                    assert reply['type'] == 'success', reply
                d.get(f"http://127.0.0.1:{server.server_port}/")
                d.find_element("tag name", "a").click()
                begin, end = [json.loads(ws.recv()) for _ in range(2)]
                assert begin['method'] == "browsingContext.downloadWillBegin", begin
                assert end['method'] == "browsingContext.downloadEnd", end
                assert begin['params']['navigation'] == end['params']['navigation']
                assert begin['params']['url'] == end['params']['url']
                assert begin['params']['suggestedFilename'] == 'answer.txt'
                # Chrome 151 does not yet include the BiDi download identifier.
                if 'download' in begin['params'] or 'download' in end['params']:
                    assert begin['params']['download'] == end['params']['download']
                assert end['params']['status'] == "complete", end
                assert (Path(folder) / "answer.txt").read_bytes() == b"42"
                print("BiDi downloads: passed")
            finally:
                ws.close()
    finally:
        server.shutdown()
