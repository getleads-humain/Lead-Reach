#!/usr/bin/env python3
"""Fuzz what clients talk to: raw HTTP against `serve`, and the DevTools socket.

    timeout 75 python3 tests/robust/frontdoor.py BIN [--only http|cdp] --seed 1 --shard 1/4 --seconds 60

HTTP: every connection sends one mutated exchange (split anywhere, pipelined, cut short), then the
service must still be alive and answer /health. CDP: a session is a fresh browser and up to 60
messages, some of them bad frames; ids of nodes, objects and frames in answers are used again. A trap
in any process shows on stderr. The messages of a failing session are cut down and saved; run them
again with --replay FILE.
"""
import sys
import signal
import argparse
import base64
from collections import Counter
import json
import os
from pathlib import Path
import random
import re
import select
import socket
import struct
import subprocess
import tempfile
from time import monotonic, sleep

from cases import DOC, NUM, WORDS, b64, edit, js, markup, selector, tweak
from run import ddmin, shard

HOST = '127.0.0.1'
ROOT = Path(__file__).resolve().parents[2]
SOURCES = [p.read_text() for p in sorted((ROOT/'pkg/app').glob('cdp_*.blood')) if '_tests' not in p.name]
METHODS = sorted({m for s in SOURCES for m in re.findall(r'"([A-Z][A-Za-z]*\.[a-z][A-Za-z]*)"', s)}
                 - {'Browser.close', 'Page.crash', 'Page.close', 'Target.closeTarget', 'Browser.crash'})
KEYS = sorted({k for s in SOURCES for k in re.findall(r'\b(?:j_\w+|param)\([^"\n]*?"([a-zA-Z]+)"', s)})
# Page processes have no stderr of their own; the front process says when one is lost.
BAD = re.compile(r'blood (?:trap|crash|failure): [^\n]*|a page process ended unexpectedly, [^:\n]*')
PAGE = ('<style>p{color:red}</style>' + DOC + '<form><input id=i value=a><select><option>1<option>2</select></form>'
        '<iframe srcdoc="<p>in"></iframe><canvas></canvas><img src="data:image/gif,x"><script>var o={a:[1,{b:2}]},f=()=>o</script>')


class Browser:
    def __init__(self, binary, mode):
        self.err = tempfile.TemporaryFile()
        self.port = 0
        env = {k: v for k, v in os.environ.items() if k != 'BLOOD_BROWSER_TOKEN'}
        if mode == 'http':
            with socket.socket() as s:
                s.bind((HOST, 0))
                self.port = s.getsockname()[1]
            cmd = [binary, 'serve', '--port', str(self.port), '--workers', '1', '--timeout', '900', '--io-timeout', '700']
        else:
            self.dir = tempfile.TemporaryDirectory()
            cmd = [binary, '--headless', '--remote-debugging-port=0', '--user-data-dir='+self.dir.name, 'about:blank']
        self.proc = subprocess.Popen(cmd, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=self.err)
        self.path = '/devtools/browser'
        until = monotonic()+5
        while monotonic() < until:
            if mode == 'cdp' and (m := re.search(r'listening on ws://[^:]+:(\d+)(\S+)', self.errors())):
                self.port, self.path = int(m[1]), m[2]
            if self.port:
                try:
                    socket.create_connection((HOST, self.port), 1).close()
                    return
                except OSError:
                    pass
            sleep(.01)
        raise RuntimeError('not up: ' + self.errors())

    def errors(self):
        return os.pread(self.err.fileno(), 1 << 20, 0).decode(errors='replace')

    def close(self):
        self.proc.kill()
        self.proc.wait()
        self.err.close()
        if hasattr(self, 'dir'):
            self.dir.cleanup()

    def bug(self):
        """What is wrong with it, or None."""
        if m := BAD.search(self.errors()):
            return m[0]
        if self.proc.poll() is not None:
            return f'exited with {self.proc.returncode}'


def receive(sock, seconds):
    out = b''
    until = monotonic()+seconds
    while (left := until-monotonic()) > 0:
        if not select.select([sock], [], [], left)[0]:
            break
        try:
            part = sock.recv(1 << 18)
        except OSError:
            break
        if not part:
            break
        out += part
        yield out


# -- HTTP -----------------------------------------------------------------------------------------

FIELDS = ('html url width height scale full_page selector format quality transparent javascript dark json timeout_ms delay_ms '
          'wait_until wait_for wait_function headers cookies user_agent proxy block block_hosts no_proxy session spec outputs '
          'actions script clip main_only links images csv insecure http2 timings reduced_motion print_media').split()


def json_value(r, depth=2):
    pick = r.choice
    kind = r.randrange(9 if depth else 6)
    if kind == 0: return pick([0, 1, -1, 2**31, 2**63, -2**63, 1e308, .5, 65536, 100])
    if kind == 1: return pick(WORDS) * r.choice([1, 1, 3000])
    if kind == 2: return pick([True, False, None])
    if kind == 3: return pick(['png', 'load', 'p', 'http://127.0.0.1:1/', 'about:blank', 'file:///etc/passwd', '1+1', 'text/html', selector(r)])
    if kind == 4: return markup(r)
    if kind == 5: return pick(NUM)
    if kind < 8: return {pick(['name', 'value', 'type', 'selector', 'x', 'y', 'url', 'path', 'click', 'text', 'key', 'width']): json_value(r, depth-1) for _ in range(r.randrange(4))}
    return [json_value(r, depth-1) for _ in range(r.randrange(4))]


def http_case(r):
    pick = r.choice
    out = b''
    if r.randrange(2):
        # An envelope without mistakes, so that what is inside gets as far as it can.
        job = {'html': tweak(r, markup(r)), 'width': 60, 'height': 40, 'timeout_ms': 300}
        for _ in range(r.randrange(3)):
            job[pick(FIELDS)] = json_value(r)
        body = json.dumps(job).encode()
        what = pick('screenshot render markdown html text links metadata extract evaluate pdf tables'.split())
        return f'POST /v1/{what} HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Type: application/json\r\nContent-Length: {len(body)}\r\n\r\n'.encode()+body
    for _ in range(pick([1, 1, 1, 2, 5])):
        path = pick(['/health', '/metrics', '/ready', '/openapi.json', '/', '/v1/text?url=about:blank', '/v1/html?width=9&width=%zz&html=<p>x']
                    + ['/v1/'+x for x in 'screenshot render markdown html text links metadata extract evaluate pdf tables x'.split()]*2)
        job = {'html': DOC, 'width': 60, 'height': 40}
        for _ in range(r.randrange(5)):
            job[pick(FIELDS)] = json_value(r)
        body = json.dumps(job).encode()
        if r.randrange(6) == 0:
            body = edit(r, body)
        head = [pick(['POST', 'POST', 'POST', 'GET', 'HEAD', 'OPTIONS', 'PUT', 'X'*9000]) + ' ' + path + ' HTTP/1.' + pick('1110')]
        head += ['Host: '+pick(['127.0.0.1']*9+['localhost', 'x', '']), 'Content-Type: '+pick(['application/json']*5+['text/html', 'multipart/form-data; boundary='])]
        if r.randrange(5):
            head.append('Content-Length: '+pick([str(len(body))]*9+['-1', '99999999999999999999', '5', '', '0x10']))
        else:
            head.append('Transfer-Encoding: '+pick(['chunked', 'gzip', 'chunked, chunked']))
            size = pick([f'{len(body):x}']*3+['ffffffffffffffff', '-1', ''])
            body = size.encode()+b'\r\n'+body+b'\r\n0\r\n\r\n'
        head += r.sample(['Connection: close', 'Connection: Upgrade', 'Upgrade: websocket', 'Expect: 100-continue', 'Accept: application/json',
                          'Authorization: Bearer x', 'X-Long: '+'y'*70000, 'Origin: http://evil', 'A:', ': b', ' folded', 'Range: bytes=0-'], r.randrange(4))
        out += '\r\n'.join(head).encode() + b'\r\n\r\n' + (b'' if head[0].startswith('GET') else body)
    return edit(r, out) if r.randrange(3) == 0 else out


def http_session(b, r, stats):
    """One exchange. Returns what was sent."""
    data = http_case(r)
    http_play(b, data, [r.randrange(len(data)+1) for _ in range(r.randrange(3))], r.randrange(8) == 0, stats)
    return data


def http_play(b, data, cuts, leave, stats):
    with socket.create_connection((HOST, b.port), 2) as s:
        s.settimeout(2)
        at = 0
        try:
            for cut in sorted(cuts)+[len(data)]:
                s.sendall(data[at:cut])
                at = cut
            if leave:
                return
            # Not shutdown(): the service takes a closed sender for a client that left.
            answer = b''
            for answer in receive(s, 1):
                head, gap, rest = answer.partition(b'\r\n\r\n')
                size = re.search(rb'(?i)content-length: (\d+)', head)
                if gap and size and len(rest) >= int(size[1]):
                    break
            stats[answer[9:12].decode(errors='replace') if answer.startswith(b'HTTP/1.') else 'no answer'] += 1
        except OSError as e:
            stats[type(e).__name__] += 1


def healthy(b):
    try:
        with socket.create_connection((HOST, b.port), 2) as s:
            s.sendall(b'GET /health HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n')
            out = b''
            for out in receive(s, 2):
                pass
            return out.startswith(b'HTTP/1.1 200')
    except OSError:
        return False


# -- DevTools -------------------------------------------------------------------------------------

def frame(data, op=1, fin=True, mask=True, size=None):
    size = len(data) if size is None else size
    head = bytes([(128 if fin else 0) | op])
    m = 128 if mask else 0
    head += bytes([m | size]) if size < 126 else bytes([m | 126])+struct.pack('>H', size) if size < 65536 else bytes([m | 127])+struct.pack('>Q', size)
    return head + (bytes(4) if mask else b'') + data


IDS = {'nodeId': [], 'backendNodeId': [], 'objectId': [], 'targetId': [], 'frameId': [], 'sessionId': [], 'browserContextId': [],
       'executionContextId': [], 'contextId': [], 'requestId': [], 'handle': [], 'stream': [], 'loaderId': [], 'searchId': [], 'identifier': [], 'scriptId': []}


def cdp_message(r, n, ids):
    pick = r.choice
    params = {}
    for _ in range(r.randrange(6)):
        k = pick(KEYS)
        params[k] = json_value(r)
    # What makes most commands do something.
    method = pick(METHODS)
    for k, known in ids.items():
        if known and r.randrange(3):
            params[k] = pick(known)
    if r.randrange(2):
        params.update(r.sample([('url', pick(['about:blank', 'data:text/html,'+PAGE, 'http://127.0.0.1:1/'])), ('expression', tweak(r, pick(['o', 'document.body', 'f()', 'new Promise(()=>{})', js(r, 3)]))),
                                ('functionDeclaration', pick(['function(){return this}', '()=>document', '(a)=>a', 'x'])), ('html', markup(r)),
                                ('selector', selector(r)), ('width', pick([0, 100, 1e7, -5])), ('height', pick([0, 100, 1e7])), ('deviceScaleFactor', pick([0, 1, 1e9])), ('mobile', True),
                                ('type', pick(['mousePressed', 'mouseReleased', 'mouseMoved', 'mouseWheel', 'keyDown', 'char', 'touchStart'])), ('x', pick([5, 1e30, -1])), ('y', pick([5, 1e30])),
                                ('button', 'left'), ('clickCount', pick([1, 2, 2**31])), ('text', pick(WORDS)), ('transferMode', 'ReturnAsStream'), ('format', pick(['png', 'jpeg', 'webp'])), ('quality', pick([0, 101, 1e9])), ('returnByValue', bool(r.randrange(2))), ('awaitPromise', bool(r.randrange(2))), ('clip', {'x': pick([0, -1e9]), 'y': 0, 'width': pick([10, 1e9]), 'height': 10, 'scale': pick([1, 1e9, 0])}),
                                ('offset', pick([0, 1e300, -1])), ('size', pick([0, 1e300, -1])), ('arguments', [{'value': 1}, {'unserializableValue': 'NaN'}])], 5))
    msg = {'id': pick([n]*20+[-1, 2**62, 1.5, 'x']), 'method': method, 'params': params}
    if ids['sessionId'] and r.randrange(8):
        msg['sessionId'] = pick(ids['sessionId'])
    text = json.dumps(msg)
    if r.randrange(15) == 0:
        text = tweak(r, text)
    raw = text.encode()
    roll = r.randrange(120)
    if roll == 0: return edit(r, frame(raw))
    if roll == 1: return frame(raw[:9], 1, False)+frame(raw[9:], 0)
    if roll == 2: return frame(raw, pick([2, 3, 9, 10, 11]))
    if roll == 3: return frame(raw, size=pick([2**63, 2**40, 70000]))
    if roll == 4: return frame(raw, mask=False)
    return frame(raw)


def harvest(blob, ids):
    for k, v, w in re.findall(rb'"([a-zA-Z]+)":(?:"((?:[^"\\]|\\.){1,200})"|(-?\d+))', blob[-200_000:]):
        k = k.decode()
        value = v.decode(errors='replace').replace('\\"', '"') if v else int(w or 0)
        for name in (k, {'id': 'contextId', 'root': 'nodeId'}.get(k)):
            if name in ids and value not in ids[name]:
                ids[name] = ids[name][-6:]+[value]


def setup():
    def m(i, method, session=False, **params):
        return frame(json.dumps(dict(id=i, method=method, params=params, **({'sessionId': '@S'} if session else {}))).encode())
    return [m(9001, 'Target.createTarget', url='data:text/html;base64,'+b64(PAGE.encode())), m(9002, 'Target.attachToTarget', targetId='@T', flatten=True)]


def cdp_play(b, messages=None, r=None, stats=None):
    """Play `messages`, or make them up as answers come. Returns what was sent."""
    ids = {k: [] for k in IDS}
    sent = []
    with socket.create_connection((HOST, b.port), 2) as s:
        s.settimeout(2)
        s.sendall(f'GET {b.path} HTTP/1.1\r\nHost: {HOST}:{b.port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n'
                  'Sec-WebSocket-Key: AAAAAAAAAAAAAAAAAAAAAA==\r\nSec-WebSocket-Version: 13\r\n\r\n'.encode())

        def hear(seconds, until=None):
            blob = b''
            for blob in receive(s, seconds):
                if until and until in blob:
                    break
            harvest(blob, ids)
            return blob

        hear(1, b'\r\n\r\n')
        for m in setup():
            for tag, k in ((b'@T', 'targetId'), (b'@S', 'sessionId')):
                if tag in m and ids[k]:
                    m = frame(m[6 if m[1] & 127 < 126 else 8:].replace(tag, str(ids[k][-1]).encode()))
            s.sendall(m)
            hear(1, b'"id":900')
        count = len(messages) if messages is not None else r.randint(5, 60)
        for n in range(count):
            data = messages[n] if messages is not None else cdp_message(r, n+1, ids)
            sent.append(data)
            try:
                s.sendall(data)
                got = hear(.25 if messages is None else .1, b'"id":%d' % (n+1))
                if stats is not None:
                    stats['error' if b'"error"' in got else 'result' if b'"result"' in got else 'silent'] += 1
            except OSError:
                if stats is not None:
                    stats['closed'] += 1
                break
            if b.bug():
                break
    return sent


def cdp_alive(b):
    """A new client still gets an answer."""
    try:
        with socket.create_connection((HOST, b.port), 2) as s:
            s.sendall(f'GET /json/version HTTP/1.1\r\nHost: {HOST}:{b.port}\r\n\r\n'.encode())
            for out in receive(s, 2):
                if b'Protocol-Version' in out:
                    return True
    except OSError:
        pass
    return False


# -------------------------------------------------------------------------------------------------

def failing(binary, mode, sent):
    b = Browser(binary, mode)
    try:
        if mode == 'http':
            for data in sent:
                http_play(b, data, [], False, Counter())
        else:
            cdp_play(b, sent)
        sleep(.05)
        return b.bug() or (None if (healthy if mode == 'http' else cdp_alive)(b) else 'no answer')
    finally:
        b.close()


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('binary', type=Path)
    p.add_argument('--only', choices=['http', 'cdp'])
    p.add_argument('--seed', type=int, default=1)
    p.add_argument('--shard', type=shard, default='1/1')
    p.add_argument('--seconds', type=float, default=60)
    p.add_argument('--out', type=Path, default=Path('out/robust/frontdoor'))
    p.add_argument('--replay', type=Path)
    a = p.parse_args()
    binary = a.binary.resolve()
    if a.replay:
        saved = json.loads(a.replay.read_text())
        bug = failing(binary, saved['mode'], [base64.b64decode(x) for x in saved['sent']])
        print(bug)
        return int(bool(bug))
    a.out.mkdir(parents=True, exist_ok=True)
    stop = monotonic()+a.seconds
    counts, bugs = Counter(), {}
    stats = {'http': Counter(), 'cdp': Counter()}
    service = None
    index = a.shard[0]-1
    while monotonic() < stop:
        mode = a.only or ('cdp' if index//a.shard[1] % 2 else 'http')
        r = random.Random(f'{a.seed}/{mode}/{index}')
        if mode == 'http':
            service = service or Browser(binary, 'http')
            sent = [http_session(service, r, stats['http']) for _ in range(50)]
            counts['http requests'] += len(sent)
            bug = service.bug() or (None if healthy(service) else 'no answer')
            if bug:
                service.close()
                service = None
        else:
            b = Browser(binary, 'cdp')
            sent = cdp_play(b, r=r, stats=stats['cdp'])
            counts['cdp messages'] += len(sent)
            counts['cdp sessions'] += 1
            sleep(.02)
            bug = b.bug() or (None if cdp_alive(b) else 'no answer')
            b.close()
        if bug:
            key = re.sub(r'0x[0-9a-f]+|#[0-9a-f]{20,}', '', bug)
            print(mode, index, bug[:300], flush=True)
            if key not in bugs:
                until = min(stop, monotonic()+20)

                def same(some):
                    if monotonic() > until:
                        return False
                    got = failing(binary, mode, some)
                    return bool(got) and re.sub(r'0x[0-9a-f]+|#[0-9a-f]{20,}', '', got) == key
                again = same(sent)
                least = ddmin(sent, same) if again else sent
                path = a.out/f'{mode}-{a.seed}-{index}.json'
                path.write_text(json.dumps(dict(mode=mode, bug=bug, again=again, sent=[b64(x) for x in least]))+'\n')
                print('saved', path, len(least), 'of', len(sent), least[-1][:300] if again and least else '', flush=True)
            bugs[key] = bugs.get(key, 0)+1
        index += a.shard[1]
    if service:
        service.close()
    print(json.dumps(dict(counts=counts, answers=stats, bugs=bugs)))
    return int(bool(bugs))


if __name__ == '__main__':
    # `timeout` must not leave browsers behind.
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
    raise SystemExit(main())
