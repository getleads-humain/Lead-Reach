"""One loopback listener per job. Only our worker connects, never a remote site."""
import base64
import contextlib
import functools
from pathlib import Path
import random
import socketserver
import struct
import sys
import tempfile
import threading


from cases import b64, edit

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'net'))
import local  # same TLS test certificate builder and socket handler as tests/net

KINDS = ['http1', 'h2', 'tls']
OK = b'HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nConnection: close\r\n'


def frame(t, flags, stream, payload):
    return len(payload).to_bytes(3, 'big')+struct.pack('>BBI',t,flags,stream)+payload


def response(kind, seed):
    r = random.Random(seed)
    body = b'<p>'+r.randbytes(r.randrange(200))
    if kind == 'http1':
        size = r.choice([len(body), r.randrange(99), 0, 2**64])
        field = r.choice([b'Set-Cookie: x=y; path=/; Max-Age=3', b'X: abc', b'Vary: *'])
        wire = OK+field+b'\r\n'
        if r.randrange(2):
            wire += f'Content-Length: {size}\r\n\r\n'.encode()+body
        else:
            wire += b'Transfer-Encoding: chunked\r\n\r\n'+f'{size:x}\r\n'.encode()+body+b'\r\n0\r\n\r\n'
    elif kind == 'h2':
        headers = r.choice([b'\x88', b'\x88\x5f\x09text/html', r.randbytes(r.randrange(32))])
        wire = frame(4,1,0,b'') + frame(1,4,1,headers)
        if r.randrange(2):
            wire += frame(r.choice([3,4,6,7,8,9]),0,r.randrange(2),r.randbytes(r.randrange(10)))
        wire += frame(0,1,1,body)
    else:
        body = r.choice([b'\x02\x28', b'\x01', body])
        wire = struct.pack('>BHH',r.choice([20,21,22,23]),r.choice([0x301,0x303]),len(body))+body
    return edit(r, wire) if r.randrange(3) else wire


def case(kind, seed):
    return dict(kind=kind, wire=kind, data=b64(response(kind,seed)), job=dict(what='Html'))


@functools.cache
def h2_context():
    with tempfile.TemporaryDirectory() as tmp:
        return local.cert(Path(tmp), 'h2')


class Handler(socketserver.BaseRequestHandler):
    def handle(self):
        srv, s = self.server, self.request
        mode = srv.mode
        data = srv.data
        s.settimeout(1)
        if mode == 'h2':
            if s.selected_alpn_protocol() != 'h2':
                return
            local.exact(s,24)
            s.sendall(frame(4,0,0,b''))
            while True:
                head = local.exact(s,9)
                local.exact(s,int.from_bytes(head[:3],'big'))
                if head[3]==1:
                    break
        elif mode == 'tls':
            s.recv(16384)
        else:
            request = bytearray()
            while b'\r\n\r\n' not in request:
                b = s.recv(4096)
                if not b:
                    return
                request.extend(b)
        if mode in ('drip','endless'):
            s.sendall(OK+b'\r\n')
            block = b'x' if mode=='drip' else b' '*65536
            while not srv.done.wait(.05 if mode=='drip' else .001):
                s.sendall(block)
            return
        s.sendall(data)
        srv.sent += 1


@contextlib.contextmanager
def listener(case, job):
    mode = case['wire']
    secure = mode in ('tls','h2')
    with local.Server(('127.0.0.1',0), Handler) as srv:
        srv.ctx = h2_context() if mode=='h2' else None
        srv.mode, srv.sent = mode, 0
        srv.done = threading.Event()
        srv.data = base64.b64decode(case.get('data',''))
        job.update(url=('https' if secure else 'http')+'://127.0.0.1:'+str(srv.server_address[1])+'/',
                   insecure=secure, no_proxy=['127.0.0.1'])
        t = threading.Thread(target=srv.serve_forever,args=(.002,))
        t.start()
        try:
            yield srv
        finally:
            srv.done.set()
            srv.shutdown()
            t.join(timeout=2)
