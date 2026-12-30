"""Loopback tests for the authenticated front. Use a throwaway token per run."""
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import urllib.error
import urllib.request

import websocket

browser = str(Path(sys.argv[1]).resolve())
token = secrets.token_hex(20)
proc = subprocess.Popen([browser, "serve", "--webdriver", "--cdp", "--port", "0", "--max-clients", "1"],
                        stderr=subprocess.PIPE, text=True,
                        env=dict(os.environ, BLOOD_BROWSER_TOKEN=token))
try:
    for line in proc.stderr:
        match = re.search("WebDriver listening on http://127.0.0.1:([0-9]+)", line)
        if match:
            break
    assert match
    host = '127.0.0.1:' + match[1]
    auth = {'Authorization': 'Bearer ' + token}

    def request(method, path, headers, body=None, expected=200):
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request('http://' + host + path, data=data, method=method, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=4) as response:
                assert response.status == expected
                return json.load(response)["value"]
        except urllib.error.HTTPError as e:
            assert e.code == expected, e.code

    request('GET', '/status', {}, expected=401)
    request('GET', '/status', {'Authorization': 'Bearer wrong'}, expected=401)
    assert request('GET', '/status?token=' + token, {})['ready']
    caps = {"capabilities": {"alwaysMatch": {"webSocketUrl": True}}}
    session = request('POST', '/session', auth, caps)
    endpoint = session['capabilities']['webSocketUrl']
    assert token not in endpoint
    try:
        websocket.create_connection(endpoint, suppress_origin=True, timeout=3)
        raise AssertionError('unauthorized socket')
    except websocket.WebSocketBadStatusException as e:
        assert e.status_code == 401
    with_token = websocket.create_connection(endpoint, header=auth, suppress_origin=True, timeout=3)
    try:
        with_token.send(json.dumps(dict(id=1, method='session.status', params={})))
        assert json.loads(with_token.recv())['type'] == 'success'
        try:
            websocket.create_connection(endpoint + '?token=' + token, suppress_origin=True, timeout=3)
            raise AssertionError('connection cap bypassed')
        except websocket.WebSocketBadStatusException as e:
            assert e.status_code == 503
    finally:
        with_token.close()
    request('DELETE', '/session/' + session['sessionId'], auth)
    print("WebDriver access policy: passed")
finally:
    proc.terminate()
    proc.wait(5)
