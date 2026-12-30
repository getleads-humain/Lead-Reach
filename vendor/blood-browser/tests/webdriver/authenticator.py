"""Ephemeral loopback test device. Verify actual WebAuthn bytes using the public key only."""
from hashlib import sha256
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import sys
import threading
import cbor2
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from selenium import webdriver
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.common.virtual_authenticator import VirtualAuthenticatorOptions


class Local(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header('Content-Type','text/html')
        self.end_headers()
        self.wfile.write(b'<title>Local test origin</title>')


def exercise(driver, url):
    driver.set_script_timeout(6)
    driver.add_virtual_authenticator(VirtualAuthenticatorOptions(
        has_resident_key=True, has_user_verification=True, is_user_verified=True))
    driver.get(url)
    registration = driver.execute_script('''
        return navigator.credentials.create({publicKey:{
          rp:{id:"localhost", name:"Local test"}, user:{name:"test",displayName:"Test",id:new Uint8Array([19])},
          challenge:new Uint8Array([1,2,3]),pubKeyCredParams:[{type:"public-key",alg:-7}],
          authenticatorSelection:{requireResidentKey:true,userVerification:"required"}
        }}).then(c => [Array.from(new Uint8Array(c.rawId)),
          Array.from(new Uint8Array(c.response.attestationObject)), c.response.getTransports()]);
    ''')
    raw_id = bytes(registration[0])
    data = cbor2.loads(bytes(registration[1]))['authData']
    assert data[:32] == sha256(b'localhost').digest()
    assert data[32] & 0x45 == 0x45
    length = int.from_bytes(data[53:55],'big')
    assert data[55:55+length] == raw_id
    pub = cbor2.loads(data[55+length:])
    assert (pub[1],pub[3],pub[-1]) == (2,-7,1)
    point = b'\x04' + pub[-2] + pub[-3]
    key = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(),point)
    assert 'usb' in registration[2]
    assert len(driver.get_credentials()) == 1
    driver.refresh()
    assertion = driver.execute_script('''
        return navigator.credentials.get({publicKey:{
          rpId:'localhost',challenge:new Uint8Array([4,5,6]),userVerification:'required'
        }}).then(c => [c.rawId,c.response.authenticatorData,c.response.clientDataJSON,
                       c.response.signature,c.response.userHandle].map(x => Array.from(new Uint8Array(x))));
    ''')
    identifier, auth, client, signature, user = map(bytes,assertion)
    assert identifier == raw_id and user == bytes([19])
    assert auth[:32] == data[:32] and auth[32] & 5 == 5
    assert int.from_bytes(auth[33:37],'big') > int.from_bytes(data[33:37],'big')
    assert json.loads(client)['origin'] == url and json.loads(client)['challenge'] == 'BAUG'
    key.verify(signature,auth+sha256(client).digest(),ec.ECDSA(hashes.SHA256()))
    driver.remove_all_credentials()
    assert not driver.get_credentials()
    driver.remove_virtual_authenticator()
    print('Local virtual authenticator registration, assertion, verification and cleanup: passed')


opts = webdriver.ChromeOptions()
opts.add_argument('--headless')
opts.add_argument('--no-sandbox')
with ThreadingHTTPServer(('127.0.0.1',0), Local) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        with webdriver.Chrome(service=Service(str(Path(sys.argv[1]).resolve())), options=opts) as driver:
            exercise(driver, f'http://localhost:{server.server_port}')
    finally:
        server.shutdown()
