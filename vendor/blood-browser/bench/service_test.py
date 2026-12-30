"""Regression for frame splitting and the service response transport, no fixtures."""
import http.client
import json
import socket
import subprocess
import sys
import time

with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
proc = subprocess.Popen([sys.argv[1], "serve", "--workers", "1", "--port", str(port)])
try:
    c = http.client.HTTPConnection("127.0.0.1", port, timeout=8)
    for _ in range(100):
        try:
            c.connect()
            break
        except ConnectionRefusedError:
            time.sleep(.05)
    for size in (1, 16_384, 280_000, 2):
        data = "a%db" % size + "x" * size
        c.request("POST", "/v1/text", json.dumps({"html": "<p>" + data + "</p>"}),
                  {"Content-Type": "application/json"})
        response = c.getresponse()
        assert response.status == 200 and response.read().decode().strip() == data
    c.close()
finally:
    proc.terminate()
    try:
        proc.wait(timeout=5)
    except subprocess.TimeoutExpired:
        proc.kill()
        proc.wait()
