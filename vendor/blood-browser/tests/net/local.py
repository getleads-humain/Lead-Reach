"""Loopback-only proof. python3 tests/net/local.py /path/to/netprobe [--bench N]"""
import argparse
import base64
import contextlib
import datetime as dt
import gzip
import hashlib
import http.server
import ipaddress
import os
import pathlib
import select
import socket
import socketserver
import ssl
import subprocess
import tempfile
import threading
import time
import zlib

import brotli
import h2.config
import h2.connection
import h2.events
import zstandard
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization as ser
from cryptography.hazmat.primitives.asymmetric import ec

HELLO = b'Hello'
ENC = {'gzip': gzip.compress, 'deflate': zlib.compress, 'br': brotli.compress,
       'zstd': zstandard.ZstdCompressor().compress}
PORTS = set()


def cert(directory, name, issuer=None, hint=None):
    key = ec.generate_private_key(ec.SECP256R1())
    subject = x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME, name)])
    ca = name in ('ca', 'middle')
    signer, signing_key = issuer or (subject, key)
    now = dt.datetime.now(dt.timezone.utc)
    sans = [x509.DNSName('wrong.invalid')] if name == 'wrong' else [
        x509.DNSName('localhost'), x509.IPAddress(ipaddress.ip_address('127.0.0.1'))]
    leaf = (x509.CertificateBuilder().subject_name(subject).issuer_name(signer)
            .public_key(key.public_key()).serial_number(x509.random_serial_number())
            .not_valid_before(now - dt.timedelta(days=3))
            .not_valid_after(now + dt.timedelta(days=-1 if name == 'expired' else 5))
            .add_extension(x509.BasicConstraints(ca=ca, path_length=None), critical=True)
            .add_extension(x509.SubjectAlternativeName(sans), critical=False)
            .add_extension(x509.SubjectKeyIdentifier.from_public_key(key.public_key()), critical=False)
            .add_extension(x509.AuthorityKeyIdentifier.from_issuer_public_key(signing_key.public_key()), critical=False)
            )
    if hint:
        leaf = leaf.add_extension(x509.AuthorityInformationAccess([x509.AccessDescription(x509.AuthorityInformationAccessOID.CA_ISSUERS, x509.UniformResourceIdentifier(hint))]), critical=False)
    leaf = leaf.sign(signing_key, hashes.SHA256())
    path = directory / (name + '.pem')
    path.write_bytes(leaf.public_bytes(ser.Encoding.PEM))
    if ca:
        return subject, key
    path.write_bytes(path.read_bytes() + key.private_bytes(ser.Encoding.PEM, ser.PrivateFormat.PKCS8, ser.NoEncryption()))
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(path)
    ctx.set_alpn_protocols(['h2' if name == 'h2' else 'http/1.1'])
    if name == 'tls12':
        ctx.maximum_version = ssl.TLSVersion.TLSv1_2
    else:
        ctx.minimum_version = ssl.TLSVersion.TLSv1_3
    return ctx


class Server(socketserver.ThreadingTCPServer):
    daemon_threads = True
    allow_reuse_address = True
    request_queue_size = 128
    connects = 0

    def process_request_thread(self, request, addr):
        self.connects += 1
        request.settimeout(8)
        request.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        try:
            if self.ctx:
                request = self.ctx.wrap_socket(request, server_side=True)
            self.finish_request(request, addr)
        except (ConnectionError, ssl.SSLError, TimeoutError, EOFError):
            pass
        finally:
            request.close()


@contextlib.contextmanager
def serve(handler, ctx=None, auth=False):
    with Server(('127.0.0.1', 0), handler) as srv:
        srv.ctx, srv.auth = ctx, auth
        PORTS.add(srv.server_address[1])
        thread = threading.Thread(target=srv.serve_forever, args=(.03,))
        thread.start()
        try:
            yield srv
        finally:
            srv.shutdown()
            thread.join()


def exact(sock, n):
    b = bytearray()
    while len(b) < n:
        part = sock.recv(n - len(b))
        if not part:
            raise EOFError
        b.extend(part)
    return bytes(b)


class Handler(http.server.BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *args):
        pass

    def answer(self, data=HELLO, status=200, **headers):
        self.send_response(status)
        self.send_header('Content-Length', str(len(data)))
        for k, v in headers.items():
            name=k.replace('_', '-')
            if not name.replace('-', '').isalnum() or not isinstance(v, str) or '\r' in v or '\n' in v:
                raise ValueError('unsafe header')
            self.send_header(name, v)
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(data)

    def raw(self, data):
        self.wfile.write(data)
        self.close_connection = True

    def do_OPTIONS(self):
        if self.headers.get('Access-Control-Request-Headers') != 'x-test' or self.headers.get('Access-Control-Request-Method') != 'PUT':
            return self.answer(b'', 400)
        self.answer(b'', 204, Access_Control_Allow_Origin='https://example.com',
                    Access_Control_Allow_Credentials='true', Access_Control_Allow_Methods='PUT',
                    Access_Control_Allow_Headers='X-Test')

    def do_PUT(self):
        assert self.headers['Origin'] == 'https://example.com' and self.rfile.read(4) == b'body'
        self.answer(Access_Control_Allow_Origin='https://example.com' if self.path == '/cors' else '*',
                    Access_Control_Allow_Credentials='true')

    def do_POST(self):
        self.answer(self.rfile.read(int(self.headers['Content-Length'])) if self.headers.get('Expect') else b'missing')

    def do_HEAD(self):
        self.answer(Content_Encoding='gzip')

    def do_GET(self):
        path = self.path[1:]
        for coding, encoder in ENC.items():
            if path == coding:
                return self.answer(encoder(HELLO), Content_Encoding=coding)
            if path == 'bomb-' + coding:
                return self.answer(encoder(b'x' * 32768), Content_Encoding=coding)
        if path == 'bighead':
            return self.raw(b'HTTP/1.1 200 OK\r\nX-Large: ' + b'x' * 270000 + b'\r\n\r\n')
        if path == 'truncated':
            return self.raw(b'HTTP/1.1 200 OK\r\nContent-Length: 8\r\n\r\nabc')
        if path == 'bad':
            return self.raw(b'not a response\r\n\r\n')
        if path == 'badchunk':
            return self.raw(b'HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\nzz\r\n')
        if path == 'badlength':
            return self.raw(b'HTTP/1.1 200 OK\r\nContent-Length: 1\r\nContent-Length: 2\r\n\r\na')
        if path == 'chunk':
            return self.raw(b'HTTP/1.1 103 Early Hints\r\n\r\nHTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n2;x=y\r\nHe\r\n3\r\nllo\r\n0\r\nX-End: yes\r\n\r\n')
        if path == 'close':
            return self.raw(b'HTTP/1.0 200 OK\njunk line\n\nHello')
        if path == 'slow':
            time.sleep(.5)
        if path == 'stall':
            self.wfile.write(b'HTTP/1.1 200 OK\r\nContent-Length: 5\r\n\r\nH')
            time.sleep(.5)
            return self.raw(b'ello')
        if path == 'stream':
            self.wfile.write(b'HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nContent-Length: 5\r\n\r\nHe')
            time.sleep(.1)
            return self.raw(b'llo')
        if path in ('204', '304'):
            return self.answer(b'', int(path))
        if path == 'redirect':
            return self.answer(b'', 302, Location='/')
        if path == 'blocked':
            return self.answer(b'', 302, Location='http://localhost:9000/')
        if path == 'loop':
            return self.answer(b'', 301, Location='/loop')
        if path == 'set':
            return self.answer(b'', 302, Set_Cookie='secret=yes; HttpOnly; Path=/', Location='/cookie')
        if path == 'cookie':
            return self.answer(self.headers.get('Cookie', '').encode())
        if path == 'cache':
            return self.answer(self.headers['User-Agent'].encode(), Cache_Control='max-age=120', Vary='User-Agent')
        if path == 'revoke':
            if self.headers.get('If-None-Match') == '"one"':
                return self.answer(b'', 304, Cache_Control='no-store, max-age=120')
            return self.answer(ETag='"one"', Cache_Control='no-cache')
        if path == 'validate':
            if self.headers.get('If-None-Match') == '"one"':
                return self.answer(b'', 304, Cache_Control='max-age=60')
            return self.answer(ETag='"one"', Cache_Control='no-cache')
        if path == 'ws':
            return self.websocket()
        self.answer()

    def websocket(self):
        key = self.headers['Sec-WebSocket-Key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
        self.send_response(101)
        self.send_header('Upgrade', 'websocket')
        self.send_header('Connection', 'Upgrade')
        self.send_header('Sec-WebSocket-Accept', base64.b64encode(hashlib.sha1(key.encode()).digest()).decode())
        self.send_header('Sec-WebSocket-Protocol', 'test')
        self.end_headers()
        self.close_connection = True
        while True:
            op, length = self.rfile.read(2)
            assert length & 128
            mask = self.rfile.read(4)
            data = bytes(x ^ mask[i % 4] for i, x in enumerate(self.rfile.read(length & 127)))
            if op == 136:
                return self.raw(b'\x88\x02\x03\xe8')
            if op == 129:
                assert data == HELLO
                self.wfile.write(b'\x89\x01?\x01\x02He\x80\x03llo')


class Silent(socketserver.BaseRequestHandler):
    def handle(self):
        time.sleep(.5)


class H2(socketserver.BaseRequestHandler):
    def handle(self):
        conn = h2.connection.H2Connection(config=h2.config.H2Configuration(client_side=False))
        conn.initiate_connection()
        large = {}
        self.request.sendall(conn.data_to_send())
        while data := self.request.recv(65536):
            for event in conn.receive_data(data):
                if isinstance(event, h2.events.RequestReceived) and dict(event.headers)[b':path'] == b'/large':
                    large[event.stream_id] = 17000000
                if isinstance(event, h2.events.StreamReset):
                    large.pop(event.stream_id, None)
                if isinstance(event, h2.events.StreamEnded):
                    if event.stream_id in large:
                        conn.send_headers(event.stream_id, [(':status', '200')])
                        continue
                    conn.send_headers(event.stream_id, [(':status', '200'), ('content-length', '5')])
                    conn.send_data(event.stream_id, HELLO, end_stream=True)
            for stream in list(large):
                while large[stream] > 0 and conn.local_flow_control_window(stream) > 0:
                    n = min(large[stream], conn.local_flow_control_window(stream), 16384)
                    large[stream] -= n
                    conn.send_data(stream, b'x' * n, end_stream=not large[stream])
                if not large[stream]:
                    del large[stream]
            self.request.sendall(conn.data_to_send())


def relay(request, port, reply):
    assert port in PORTS
    with socket.create_connection(('127.0.0.1', port), 5) as target:
        request.sendall(reply)
        while True:
            ready = select.select([request, target], [], [], 5)[0]
            if not ready:
                return
            for source in ready:
                data = source.recv(65536)
                if not data:
                    return
                (target if source is request else request).sendall(data)


class Proxy(socketserver.BaseRequestHandler):
    def handle(self):
        r = self.request
        data = b''
        while not data.endswith(b'\r\n\r\n') and len(data) < 8192:
            data += exact(r, 1)
        if self.server.auth and b'Proxy-Authorization: Basic dTpw\r\n' not in data:
            return r.sendall(b'HTTP/1.1 407 Proxy Authentication Required\r\nContent-Length: 0\r\n\r\n')
        method, dest, _ = data.split(b' ', 2)
        if method == b'CONNECT':
            return relay(r, int(dest.rsplit(b':', 1)[1]), b'HTTP/1.1 200 Connection established\r\n\r\n')
        assert dest.startswith(b'http://')
        r.sendall(b'HTTP/1.1 200 OK\r\nContent-Length: 5\r\n\r\nproxy')


class Socks(socketserver.BaseRequestHandler):
    def handle(self):
        r = self.request
        version, n = exact(r, 2)
        methods = exact(r, n)
        assert version == 5
        if self.server.auth:
            if 2 not in methods:
                return r.sendall(b'\5\xff')
            r.sendall(b'\5\2')
            if exact(r, 5) != b'\1\1u\1p':
                return r.sendall(b'\1\1')
            r.sendall(b'\1\0')
        else:
            r.sendall(b'\5\0')
        assert exact(r, 3) == b'\5\1\0'
        atyp = exact(r, 1)[0]
        if atyp == 3:
            assert exact(r, exact(r, 1)[0]) == b'localhost'
        else:
            assert exact(r, 4) == b'\x7f\0\0\1'
        relay(r, int.from_bytes(exact(r, 2), 'big'), b'\5\0\0\1\x7f\0\0\1\0\0')


def hint_answer(sock, body):
    got = b''
    while b'\r\n\r\n' not in got:
        d = sock.recv(4096)
        if not d:
            return
        got += d
    assert b'cookie' not in got.lower()
    sock.sendall(b'HTTP/1.1 200 OK\r\nContent-Length: %d\r\nConnection: close\r\n\r\n' % len(body) + body)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('probe')
    parser.add_argument('--bench', type=int)
    args = parser.parse_args()
    passed = failed = 0
    with tempfile.TemporaryDirectory() as d, contextlib.ExitStack() as stack:
        root = pathlib.Path(d)
        issuer = cert(root, 'ca')
        ctx = {n: cert(root, n, issuer if n != 'self' else None)
               for n in ('good', 'expired', 'wrong', 'self', 'h2', 'tls12')}

        def start(handler, tls=None, auth=False):
            return stack.enter_context(serve(handler, tls, auth))

        def url(srv, scheme='http'):
            return f'{scheme}://localhost:{srv.server_address[1]}/'

        def run(*urls, **env):
            opts = dict(os.environ, PROBE_CA=str(root / 'ca.pem'))
            opts.update({'PROBE_' + k.upper(): str(v) for k, v in env.items()})
            return subprocess.check_output([args.probe, *urls], env=opts, timeout=25, text=True).splitlines()

        def check(name, urls, expect, **env):
            nonlocal passed, failed
            try:
                result = run(*([urls] if isinstance(urls, str) else urls), **env)
                expected = [expect] if isinstance(expect, str) else expect
                if len(result) != len(expected) or not all(a.startswith(b[:-1]) if b.endswith('*') else a == b for a, b in zip(result, expected)):
                    raise AssertionError(f'{result!r} != {expected!r}')
                print('ok', name)
                passed += 1
            except (subprocess.SubprocessError, AssertionError) as err:
                failed += 1
                print('FAIL', name, err)

        plain = start(Handler)
        http_url = url(plain)
        tls = url(start(Handler, ctx['good']), 'https')
        h2srv = start(H2, ctx['h2'])
        h2url = url(h2srv, 'https')
        path = root / 'file test.txt'
        path.write_text('local')
        ok = 'http/1.1 200 Hello'
        check('file,data', [path.as_uri(), 'data:,hi', 'data:;base64,SGVsbG8='], ['file 200 local', 'data 200 hi', 'data 200 Hello'])
        check('read', str(path), 'local', action='read')
        check('profile', 'profile', 'index', action='profile', profile=root)
        check('fonts', 'fonts', 'fonts *', action='fonts')
        fonts = root / 'fonts'
        fonts.mkdir()
        for ext in ['otf', 'ttf', 't1', 'pfb', 'txt']:
            (fonts / ('font.' + ext)).touch()
        (fonts / 'again').symlink_to(fonts)
        (root / 'extra.conf').write_text(f'<fontconfig><dir>{fonts}</dir></fontconfig>')
        (root / 'fonts.conf').write_text('<fontconfig><include>extra.conf</include></fontconfig>')
        check('fontconfig includes and symlink loop', 'fonts', 'fonts 4', action='fonts', font_config=root / 'fonts.conf')
        check('keep-alive', [http_url] * 4, [ok] * 4)
        assert plain.connects == 1
        for p in [*ENC, 'chunk', 'close', 'redirect']:
            check(p, http_url + p, ok)
        for p in ['bad', 'badlength', 'badchunk', 'truncated', 'bighead']:
            check(p, http_url + p, ('http/1.1 200 ' if p in ['badchunk', 'truncated'] else '') + 'Protocol:*')
        for p in ['204', '304']:
            check(p, http_url + p, f'http/1.1 {p} ')
        check('cancel', http_url, 'Aborted:*', action='cancel')
        check('head', http_url, 'http/1.1 200 ', action='head')
        check('expect', http_url, 'http/1.1 200 upload', action='expect')
        check('loop', http_url + 'loop', 'TooManyRedirects:*')
        check('slow', http_url + 'slow', 'Timeout:*', idle=100)
        check('stall', http_url + 'stall', 'http/1.1 200 Timeout:*', idle=100)
        check('stream', http_url + 'stream', 'http/1.1 200 data[He]data[llo]', action='stream')
        for coding in ENC:
            check(coding + ' limit', http_url + 'bomb-' + coding, 'http/1.1 200 TooLarge:*', limit=1024)
        check('connect timeout', url(start(Silent), 'https'), 'Timeout:*', connect=100)
        check('blocked image', http_url, 'Blocked:*', action='image')
        check('data limit', 'data:,abcdef', 'TooLarge:*', limit=4)
        check('file limit', path.as_uri(), 'TooLarge:*', limit=4)
        check('bad data URL', 'data:no-comma', 'BadUrl:*')
        check('unicode URL', 'abcd😀://', 'BadUrl:*')
        check('private', http_url, 'Blocked:*', public=1)
        check('redirect policy', http_url.replace('localhost', '127.0.0.1') + 'blocked', 'Blocked:*', block='localhost')
        check('cookie', [http_url + 'set', 'cookie:' + http_url, http_url + 'cookie'],
              ['http/1.1 200 secret=yes', 'cookies script=yes', 'http/1.1 200 secret=yes; script=yes'])
        check('CORS', http_url + 'cors', ok, action='cors')
        check('CORS denied', http_url, 'Cors:*', action='cors')
        check('opaque', http_url, 'opaque ' + ok, action='opaque')
        check('304 revokes storage', [http_url + 'revoke'] * 3, [ok, 'cache 200 Hello', ok], disk=root)
        check('validation', [http_url + 'validate'] * 3, [ok, 'cache 200 Hello', 'cache 200 Hello'])
        check('freshness', [http_url + 'cache'] * 2, ['http/1.1 200 TestA', 'cache 200 TestA'], ua='TestA', disk=root)
        check('disk', http_url + 'cache', 'cache 200 TestA', ua='TestA', disk=root)
        check('Vary', http_url + 'cache', 'http/1.1 200 TestB', ua='TestB', disk=root)
        check('tls13', tls, ok)
        check('tls12', url(start(Handler, ctx['tls12']), 'https'), ok)
        for k in ('self', 'wrong', 'expired'):
            bad = url(start(Handler, ctx[k]), 'https')
            check(k, bad, 'Certificate:*')
            check(k + ' insecure', bad, ok, insecure=1)
        # Servers that forget the certificate between theirs and the root, which has an address.
        middle = cert(root, 'middle', issuer)
        der = x509.load_pem_x509_certificate((root / 'middle.pem').read_bytes()).public_bytes(ser.Encoding.DER)
        for case, body, expect in [('missing issuer is fetched', der, ok), ('missing issuer, nonsense there', b'no', 'Certificate:*')]:
            hints = start(type('Hint', (Handler,), {'handle': lambda self, body=body: hint_answer(self.request, body)}))
            srv = start(Handler, cert(root, 'short', middle, url(hints) + 'middle.der'))
            check(case, [url(srv, 'https')] * 3, [expect] * 3)
            assert hints.connects == 1, hints.connects
        srv = start(Handler, cert(root, 'short', middle, 'http://localhost:1/middle.der'))
        check('missing issuer, nobody there', url(srv, 'https'), 'Certificate:*')
        check('h2 batch', h2url, 'done=80 h2=80 failures=0 *', batch=80)
        assert h2srv.connects == 1
        check('h2 flow control', h2url + 'large', 'h2 200 17000000 bytes')
        check('h2 limit', h2url + 'large', 'h2 200 TooLarge:*', limit=10000)
        ws = http_url.replace('http:', 'ws:') + 'ws'
        wss = tls.replace('https:', 'wss:') + 'ws'
        check('ws', ws, 'ws test Hello 1000', action='ws')
        check('wss', wss, 'ws test Hello 1000', action='ws')
        for auth in (False, True):
            for scheme in ['http', 'https', 'socks5', 'socks5h']:
                socks = scheme.startswith('socks')
                server = start(Socks if socks else Proxy, ctx['good'] if scheme == 'https' else None, auth)
                proxy = url(server, scheme)
                if auth:
                    check(scheme + ' needs auth', tls, 'Proxy:*', proxy=proxy)
                    check(scheme + ' wrong password', tls, 'Proxy:*', proxy=proxy.replace('://', '://u:x@'))
                    proxy = proxy.replace('://', '://u:p@')
                label = scheme + (' auth' if auth else '')
                check(label + ' GET', http_url, ok if socks else 'http/1.1 200 proxy', proxy=proxy)
                check(label + ' TLS', tls, ok, proxy=proxy)
                check(label + ' ws', ws, 'ws test Hello 1000', proxy=proxy, action='ws')
                check(label + ' wss', wss, 'ws test Hello 1000', proxy=proxy, action='ws')
        check('untrusted HTTPS proxy', tls, 'Certificate:*', proxy=url(start(Proxy, ctx['self']), 'https'))
        check('no_proxy', http_url, ok, proxy='http://127.0.0.1:1', bypass='.localhost')
        check('private via proxy', http_url, 'Blocked:*', proxy=proxy, public=1)
        if args.bench:
            before = plain.connects
            result, = run(http_url, batch=args.bench)
            print(result, 'connections', plain.connects - before)
            assert result.startswith(f'done={args.bench} h2=0 failures=0 ') and plain.connects - before <= 6
            print('requests/sec', round(args.bench * 1e9 / int(result.split('=')[-1])))
    print(f'{passed} passed; {failed} failed')
    raise SystemExit(bool(failed))


if __name__ == '__main__':
    main()
