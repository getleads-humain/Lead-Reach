"""Small clients for the control protocols: a WebSocket, DevTools, WebDriver Classic and BiDi.
Raw enough to send nonsense, and no packages needed."""
import http.client
import json
import os
import re
import select
import socket
import struct
import subprocess
import tempfile
from time import monotonic, sleep

HOST = '127.0.0.1'
ELEMENT = 'element-6066-11e4-a52e-4f735466cecf'
SHADOW = 'shadow-6066-11e4-a52e-4f735466cecf'
# Page processes have no stderr of their own; the front process says when one is lost.
BAD = re.compile(r'blood (?:trap|crash|failure): [^\n]*|a page process ended unexpectedly, [^:\n]*')


class Control:
    """`serve` with both control protocols on one port."""
    def __init__(self, binary, *args):
        self.err = tempfile.TemporaryFile()
        env = {k: v for k, v in os.environ.items() if k != 'BLOOD_BROWSER_TOKEN'}
        self.proc = subprocess.Popen([binary, 'serve', '--webdriver', '--cdp', '--port', '0', *args], env=env,
                                     stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=self.err)
        until = monotonic() + 10
        while monotonic() < until:
            m = re.search(r'listening on (?:http|ws)://127\.0\.0\.1:(\d+)', self.errors())
            if m:
                self.port = int(m[1])
                self.browser = json.loads(self.get('/json/version'))['webSocketDebuggerUrl'].split('/', 3)[3]
                return
            if self.proc.poll() is not None:
                break
            sleep(.01)
        raise RuntimeError('not up: ' + self.errors())

    def get(self, path):
        c = http.client.HTTPConnection(HOST, self.port, timeout=3)
        try:
            c.request('GET', path)
            return c.getresponse().read()
        finally:
            c.close()

    def errors(self, start=0):
        return os.pread(self.err.fileno(), 1 << 22, start).decode(errors='replace')

    def trace(self):
        """Watch what page processes write to /dev/null, their stderr: the text of a trap. Linux, sudo and strace."""
        # Root may not write to a file of ours in /tmp itself.
        self.dir = tempfile.TemporaryDirectory()
        self.seen = os.path.join(self.dir.name, 'writes')
        self.strace = subprocess.Popen(['sudo', '-n', 'strace', '-f', '-p', str(self.proc.pid), '-e', 'trace=write',
                                        '-s', '4000', '-o', self.seen], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        sleep(.4)
        if self.strace.poll() is not None:
            self.strace = None

    def trap(self):
        """The first trap that `trace` saw, with the functions it was in, or None."""
        if not getattr(self, 'strace', None):
            return None
        parts = re.findall(r'write\(2, "((?:[^"\\]|\\.)*)"', subprocess.run(['sudo', '-n', 'cat', self.seen], capture_output=True).stdout.decode(errors='replace'))
        text = ''.join(parts).encode().decode('unicode_escape', errors='replace')
        m = re.search(r'blood (?:trap|crash)[^\n]*', text)
        if not m:
            return None
        inside = re.findall(r'#\d+ (\S+)', text[m.end():])[:14]
        return m[0] + ' <- ' + ' '.join(f for f in inside if not f.startswith('__blood'))[:600]

    def close(self):
        self.proc.kill()
        self.proc.wait()
        self.err.close()
        if getattr(self, 'strace', None):
            self.strace.wait(timeout=10)
            subprocess.run(['sudo', '-n', 'rm', '-f', self.seen])
            self.dir.cleanup()


class Socket:
    def __init__(self, port, path):
        self.sock = socket.create_connection((HOST, port), 3)
        self.sock.settimeout(3)
        self.buf = bytearray()
        self.closed = False
        self.sock.sendall(f'GET /{path.lstrip("/")} HTTP/1.1\r\nHost: {HOST}:{port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n'
                          'Sec-WebSocket-Key: AAAAAAAAAAAAAAAAAAAAAA==\r\nSec-WebSocket-Version: 13\r\n\r\n'.encode())
        until = monotonic() + 3
        while b'\r\n\r\n' not in self.buf and monotonic() < until and self.fill(.5):
            pass
        head, gap, rest = bytes(self.buf).partition(b'\r\n\r\n')
        if b' 101 ' not in head:
            raise ConnectionError(head[:200])
        self.buf = bytearray(rest)

    def fill(self, seconds):
        if self.closed or not select.select([self.sock], [], [], max(0, seconds))[0]:
            return False
        try:
            part = self.sock.recv(1 << 18)
        except OSError:
            part = b''
        if not part:
            self.closed = True
            return False
        self.buf += part
        return True

    def send(self, text):
        self.raw(self.frame(text if isinstance(text, bytes) else text.encode(errors='surrogatepass')))

    def raw(self, data):
        self.sock.sendall(data)

    @staticmethod
    def frame(data, op=1, fin=True, mask=True, size=None):
        size = len(data) if size is None else size
        head = bytes([(128 if fin else 0) | op])
        m = 128 if mask else 0
        head += bytes([m | size]) if size < 126 else bytes([m | 126]) + struct.pack('>H', size) if size < 65536 else bytes([m | 127]) + struct.pack('>Q', size)
        return head + (bytes(4) if mask else b'') + data

    def one(self):
        """A complete text message that is here already, or None."""
        while len(self.buf) >= 2:
            n, at = self.buf[1] & 127, 2
            if n == 126:
                n, at = int.from_bytes(self.buf[2:4], 'big'), 4
            elif n == 127:
                n, at = int.from_bytes(self.buf[2:10], 'big'), 10
            if len(self.buf) < at + n:
                return None
            op, data = self.buf[0] & 15, bytes(self.buf[at:at+n])
            del self.buf[:at+n]
            if op == 8:
                self.closed = True
                return None
            if op == 1:
                return data
        return None

    def messages(self, seconds):
        """Everything that comes until nobody asks for more or the time is up."""
        until = monotonic() + seconds
        while True:
            while (m := self.one()) is not None:
                yield m
            if self.closed or monotonic() >= until or not self.fill(until - monotonic()):
                if (m := self.one()) is None:
                    return
                yield m

    def call(self, method, seconds=10, session=None, **params):
        self.n = getattr(self, 'n', 0) + 1
        msg = dict(id=self.n, method=method, params=params)
        if session:
            msg['sessionId'] = session
        self.send(json.dumps(msg))
        for m in self.messages(seconds):
            m = json.loads(m)
            if m.get('id') == self.n:
                if 'error' in m:
                    raise CommandError(method, m['error'], m.get('message', ''))
                return m['result']
            self.events = (getattr(self, 'events', []) + [m])[-200:]
        raise (ConnectionError if self.closed else TimeoutError)(method)

    def close(self):
        self.sock.close()


class CommandError(Exception):
    pass


class Classic:
    """W3C WebDriver over one kept connection."""
    def __init__(self, port, seconds=35):
        self.port, self.seconds, self.id = port, seconds, None
        self.conn = http.client.HTTPConnection(HOST, port, timeout=seconds)

    def ask(self, method, path, body=None):
        data = body if isinstance(body, (bytes, type(None))) else json.dumps(body).encode()
        try:
            self.conn.request(method, path, data, {'Content-Type': 'application/json; charset=utf-8'})
            r = self.conn.getresponse()
            return r.status, r.read()
        except Exception:
            self.conn.close()
            raise

    def do(self, method, path='', **body):
        status, data = self.ask(method, f'/session/{self.id}{path}', body if method == 'POST' else None)
        value = json.loads(data)['value']
        if status != 200:
            raise CommandError(method + ' ' + path, value.get('error'), str(value.get('message'))[:200])
        return value

    def open(self, **capabilities):
        status, data = self.ask('POST', '/session', {'capabilities': {'alwaysMatch': capabilities}})
        value = json.loads(data)['value']
        if status != 200:
            raise CommandError('new session', value)
        self.id = value['sessionId']
        return value

    def find(self, css):
        return self.do('POST', '/element', using='css selector', value=css)[ELEMENT]

    def close(self):
        try:
            if self.id:
                self.do('DELETE')
        finally:
            self.id = None
            self.conn.close()
