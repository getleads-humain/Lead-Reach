"""A loopback server whose answers come late, in pieces, cut short, broken or never.

/KIND/HOW/N: KIND names the content, HOW what goes wrong with it, N makes the URL its own.
"""
import asyncio
import base64
import gzip
import hashlib
from pathlib import Path
import random
import re
import struct
import sys
import threading
import zlib

import brotli
import zstandard

ROOT = Path(__file__).resolve().parents[2]


def png(w, h):
    raw = b''.join(b'\0'+bytes((x*7+y) & 255 for x in range(w*3)) for y in range(h))
    chunk = lambda t, d: struct.pack('>I', len(d))+t+d+struct.pack('>I', zlib.crc32(t+d))
    return b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0))+chunk(b'IDAT', zlib.compress(raw))+chunk(b'IEND', b'')


def font():
    for p in ('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', *map(str, Path('/usr/share/fonts').rglob('*.ttf'))):
        if Path(p).exists() and Path(p).stat().st_size < 900_000:
            return Path(p).read_bytes()
    return b''


FRAME = '''<!doctype html><link rel=stylesheet href="/css/slow/1"><style>@font-face{font-family:L;src:url(/font/slow/2)}body{font-family:L}</style><p id=p>frame <img src="/png/slow/3"><script>
addEventListener("message",e=>{try{e.source.postMessage(1,"*")}catch(e){}});fetch("/json/slow/4").then(r=>r.json()).then(()=>{p.textContent+="x";try{parent.hit&&parent.hit()}catch(e){}});
onpagehide=onunload=()=>{try{parent.hit&&parent.hit()}catch(e){}};setTimeout(()=>{try{parent.document.body.append(p)}catch(e){}},9)</script><script src="/js/slow/5" async></script><iframe src="/text/slow/6"></iframe>'''
KINDS = {
    'html': ('text/html', FRAME.encode()), 'text': ('text/html', b'<p>small'), 'js': ('text/javascript', b'try{hit()}catch(e){}document.body&&document.body.append("js")'), 'mod': ('text/javascript', b'import "/js/slow/9";export default 1;try{hit()}catch(e){}'),
    'css': ('text/css', b'@import "/css2/slow/8";p{color:red}@font-face{font-family:F;src:url(/font/slow/7)}*{font-family:F}div{background:url(/png/slow/6)}'), 'css2': ('text/css', b'b{color:blue}'),
    'png': ('image/png', png(60, 40)), 'svg': ('image/svg+xml', b'<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><image href="/png/ok/1" width="9" height="9"/><path d="M0 0L30 9"/><text>x</text></svg>'),
    'font': ('font/ttf', font()), 'json': ('application/json', b'{"a":[1,2,3]}'), 'big': ('text/plain', b'x'*300_000), 'xml': ('text/xml', b'<a><b/></a>'), 'pdf': ('application/pdf', b'%PDF-1.4'),
    'worker': ('text/javascript', b'postMessage(1);fetch("/json/slow/1").then(r=>r.text()).then(postMessage,postMessage);onmessage=e=>{postMessage(e.data);if(Math.random()<.3)close()};try{importScripts("/js/slow/3")}catch(e){}setTimeout(()=>new Worker("/worker/slow/"+Math.random()),20)'),
    'sw': ('text/javascript', b'onfetch=e=>{if(Math.random()<.5)e.respondWith(fetch(e.request))};oninstall=()=>skipWaiting()'), 'sse': ('text/event-stream', b'data: 1\n\ndata: 2\n\n'*20), 'wasm': ('application/wasm', b'\0asm\1\0\0\0'), 'mp4': ('video/mp4', b'\0\0\0\x18ftypmp42'+b'\0'*600), 'vtt': ('text/vtt', b'WEBVTT\n\n00:00.000 --> 00:01.000\nx'),
}
# What makes the page /page/N, for tools that have pages of their own.
PAGE = [None]
HOW = ('ok', 'ok', 'slow', 'slow', 'slow', 'late', 'cut', 'stop', 'drip', 'reset', 'never', '404', '302', 'loop', 'bad', 'gz', 'br', 'zstd', 'gzcut', 'gzbad', 'brbad', 'brcut', 'empty', '204', 'type', 'hangup', 'refresh', 'csp')


async def answer(path, method, head, w, rng):
    if PAGE[0] and path.startswith('/page/'):
        return await plain(w, 200, 'text/html', PAGE[0](path[6:]).encode('utf-8', 'surrogatepass'))
    m = re.match(r'/(\w+)/(\w+)/([\w.]*)', path)
    if not m:
        return await plain(w, 200, 'text/html', b'<p>ok')
    kind, how, n = m.groups()
    mime, body = KINDS.get(kind, KINDS['text'])
    if how == 'slow':
        await asyncio.sleep(rng.choice((0, .002, .01, .03, .08)))
    elif how == 'late':
        await asyncio.sleep(rng.choice((.2, .5, 1)))
    elif how == 'never':
        return await asyncio.sleep(6)
    elif how == 'reset':
        return w.transport.abort()
    elif how == 'hangup':
        return
    if how in ('302', 'loop'):
        to = f'/{kind}/{"loop" if how == "loop" else "slow"}/{n}'
        return await plain(w, 302, mime, b'', f'Location: {to}')
    if how == '204':
        return await plain(w, 204, mime, b'')
    if how == '404':
        return await plain(w, 404, mime, body)
    if how == 'empty':
        body = b''
    if how == 'type':
        mime = rng.choice(('', 'text/plain', 'image/png', 'text/html', 'application/x-y', 'text/html;charset=utf-16'))
    if how == 'bad' and body:
        body = bytearray(body)
        for _ in range(rng.choice((1, 3, 20))):
            body[rng.randrange(len(body))] = rng.randrange(256)
        body = bytes(body)
    code = {'gz': 'gzip', 'gzcut': 'gzip', 'gzbad': 'gzip', 'br': 'br', 'brbad': 'br', 'brcut': 'br', 'zstd': 'zstd'}.get(how)
    if code:
        body = {'gzip': gzip.compress, 'br': brotli.compress, 'zstd': zstandard.compress}[code](body)
        if how.endswith('cut'):
            body = body[:len(body)*2//3]
        if how.endswith('bad') and body:
            body = bytearray(body)
            body[rng.randrange(len(body))] ^= 1 << rng.randrange(8)
            body = bytes(body)
    extra = [f'Content-Encoding: {code}'] if code else []
    if how == 'refresh':
        extra.append(f'Refresh: 0;url=/{kind}/slow/{n}')
    if how == 'csp':
        extra.append("Content-Security-Policy: sandbox allow-scripts")
    if how in ('drip', 'stop'):
        w.write(f'HTTP/1.1 200 OK\r\nContent-Type: {mime}\r\nAccess-Control-Allow-Origin: *\r\nTransfer-Encoding: chunked\r\n\r\n'.encode())
        step = max(1, len(body)//7)
        for i in range(0, len(body), step):
            part = body[i:i+step]
            w.write(b'%x\r\n' % len(part)+part+b'\r\n')
            await w.drain()
            if how == 'stop' and i > len(body)//3:
                return await asyncio.sleep(rng.choice((0, .05, 5)))
            await asyncio.sleep(rng.choice((0, .003, .02)))
        w.write(b'0\r\n\r\n')
        return True
    if how == 'cut':
        w.write(f'HTTP/1.1 200 OK\r\nContent-Type: {mime}\r\nContent-Length: {len(body)+500}\r\n\r\n'.encode()+body[:len(body)//2])
        await w.drain()
        return
    return await plain(w, 200, mime, b'' if method == 'HEAD' else body, *extra)


async def plain(w, status, mime, body, *extra):
    lines = [f'HTTP/1.1 {status} X', f'Content-Type: {mime}', f'Content-Length: {len(body)}', 'Access-Control-Allow-Origin: *', *extra]
    w.write('\r\n'.join(lines).encode()+b'\r\n\r\n'+body)
    await w.drain()
    return True


async def socket(key, r, w, rng):
    w.write(b'HTTP/1.1 101 X\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+base64.b64encode(hashlib.sha1(key+b'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest())+b'\r\n\r\n')
    for _ in range(rng.randrange(6)):
        w.write(rng.choice((b'\x81\x02hi', b'\x82\x03\0\1\2', b'\x89\0', b'\x88\x02\x03\xe8', b'\xff\xff', b'\x81\x7f'+b'\xff'*8, b'\x01\x01a', b'\x81\x02\xff\xfe')))
        await w.drain()
        await asyncio.sleep(rng.choice((0, .01, .05)))
    if rng.random() < .5:
        await r.read(1000)


async def client(r, w):
    rng = random.Random()
    try:
        while True:
            head = await asyncio.wait_for(r.readuntil(b'\r\n\r\n'), 30)
            method, path = head.split(b' ', 2)[:2]
            size = re.search(rb'(?i)\r\ncontent-length: *(\d+)', head)
            if size:
                await r.readexactly(int(size[1]))
            key = re.search(rb'(?i)\r\nsec-websocket-key: *(\S+)', head)
            if key:
                return await socket(key[1], r, w, rng)
            if not await answer(path.decode('latin-1'), method.decode(), head, w, rng):
                return
    except (asyncio.IncompleteReadError, asyncio.TimeoutError, asyncio.LimitOverrunError, ConnectionError, OSError, ValueError):
        pass
    finally:
        w.close()


def start():
    """The server in a thread. Its port."""
    ready, port = threading.Event(), []

    async def main():
        s = await asyncio.start_server(client, '127.0.0.1', 0, backlog=1000)
        port.append(s.sockets[0].getsockname()[1])
        ready.set()
        await s.serve_forever()
    threading.Thread(target=lambda: asyncio.run(main()), daemon=True).start()
    ready.wait()
    return port[0]


if __name__ == '__main__':
    print(start(), flush=True)
    sys.stdin.read()
