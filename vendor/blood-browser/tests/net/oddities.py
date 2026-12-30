#!/usr/bin/env python3
"""Answers that aren't quite as the standards want them, and what a browser makes of each.

    timeout 110 python3 tests/net/oddities.py BIN                  # against what Chrome did (oddities.json)
    timeout 110 python3 tests/net/oddities.py google-chrome --write

Servers on the open web send all of these. A page fetches each case from its own origin, over HTTP/1.1 or
HTTP/2 with TLS, from raw bytes made here, and says what came of it: status, a few headers, the body's
length and beginning, or that it failed. Differences from Chrome are listed; `KEPT` names the ones we want.
"""
import argparse
import gzip
import json
import os
from pathlib import Path
import re
import socket
import socketserver
import struct
import subprocess
import sys
import tempfile
import threading
import time
import zlib

import brotli
import hpack
import zstandard

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'robust'))
from clients import Socket  # noqa: E402
import live  # noqa: E402
import local  # noqa: E402

REF = Path(__file__).with_suffix('.json')
# Where we mean to differ: {case: why}.
KEPT = {
    'h1 gzip two members': 'the format allows several, and every other tool reads them all',
    'h1 br cut': "Brotli is decoded at the end and Blood's decoder gives nothing for a stream cut short",
    'h2 101': 'both refuse it; Chrome only after the head',
    'h2 204 with body': 'a 204 has no body, whatever the frames say (Fetch, "null body status")',
    'h2 205 with body': 'the same',
    "cookie 'NAME=é'": 'a value that is neither ASCII nor UTF-8 goes back as UTF-8, since the jar holds text',
    "cookie '__Host-NAME=a; Secure; Path=/; Domain=127.0.0.1'": 'the prefix forbids any Domain; Chrome makes an exception for addresses',
    'h2 utf-8 value': 'a header in UTF-8 reads as text; Chrome gives one character for each byte',
}
BIG = b'0123456789abcdef'*4096

# -- HTTP/1.1: the whole answer as bytes, and whether the server closes afterwards ------------------


def h1(status='HTTP/1.1 200 OK', *fields, body=b'hello', end=b'\r\n', length=True):
    lines = [status, *fields] + ([f'Content-Length: {len(body)}'] if length else [])
    return b''.join(x.encode('latin-1')+end for x in lines) + end + body


def chunks(*parts, last=b'0\r\n\r\n', sizes='{:x}'):
    return b''.join(sizes.format(len(p)).encode()+b'\r\n'+p+b'\r\n' for p in parts)+last



def gz(b):
    return gzip.compress(b, mtime=0)


CH = 'Transfer-Encoding: chunked'
deflated = zlib.compressobj(wbits=-15)
RAW = deflated.compress(b'hello')+deflated.flush()
H1 = {
    'plain': h1(), 'lf only': h1(end=b'\n'), 'no reason': h1('HTTP/1.1 200'), 'no reason, space': h1('HTTP/1.1 200 '), 'lower version': h1('http/1.1 200 OK'), 'version 1.0': (h1('HTTP/1.0 200 OK'),), 'version 2 in text': h1('HTTP/2 200 OK'),
    'status 299': h1('HTTP/1.1 299 Odd'), 'status 999': h1('HTTP/1.1 999 No'), 'status 600': h1('HTTP/1.1 600 No'), 'status 99': h1('HTTP/1.1 99 No'), 'status text': h1('HTTP/1.1 abc'), 'latin reason': h1('HTTP/1.1 200 d\xe9j\xe0'), 'two spaces': h1('HTTP/1.1  200  OK'),
    'space before colon': h1('HTTP/1.1 200 OK', 'X-A : b'), 'no colon': h1('HTTP/1.1 200 OK', 'garbage'), 'empty name': h1('HTTP/1.1 200 OK', ': b'), 'folded': h1('HTTP/1.1 200 OK', 'X-A: b', '  c'), 'name with space': h1('HTTP/1.1 200 OK', 'X A: b'), 'nul in value': h1('HTTP/1.1 200 OK', 'X-A: a\0b'), 'control in value': h1('HTTP/1.1 200 OK', 'X-A: a\x01b'), 'latin value': h1('HTTP/1.1 200 OK', 'X-A: \xe9'), 'cr in value': h1('HTTP/1.1 200 OK', 'X-A: a\rb'),
    'blank first': b'\r\n'+h1(), 'long header': h1('HTTP/1.1 200 OK', 'X-A: '+'a'*60000), 'very long header': h1('HTTP/1.1 200 OK', 'X-A: '+'a'*300000), 'many headers': h1('HTTP/1.1 200 OK', *[f'X-{i}: b' for i in range(900)]),
    'length twice, same': h1('HTTP/1.1 200 OK', 'Content-Length: 5'), 'length twice, other': h1('HTTP/1.1 200 OK', 'Content-Length: 4'), 'length list': h1('HTTP/1.1 200 OK', 'Content-Length: 5, 5', length=False), 'length plus': h1('HTTP/1.1 200 OK', 'Content-Length: +5', length=False), 'length negative': (h1('HTTP/1.1 200 OK', 'Content-Length: -5', length=False),), 'length words': (h1('HTTP/1.1 200 OK', 'Content-Length: abc', length=False),), 'length empty': (h1('HTTP/1.1 200 OK', 'Content-Length:', length=False),),
    'body longer than length': h1('HTTP/1.1 200 OK', 'Content-Length: 3', length=False), 'body shorter, closed': (h1('HTTP/1.1 200 OK', 'Content-Length: 9', length=False),), 'no length, closed': (h1(length=False),), 'no length, keep-alive said': (h1('HTTP/1.1 200 OK', 'Connection: keep-alive', length=False),),
    'chunked': h1('HTTP/1.1 200 OK', CH, body=chunks(b'hel', b'lo'), length=False), 'chunked and length': h1('HTTP/1.1 200 OK', CH, 'Content-Length: 99', body=chunks(b'hello'), length=False), 'chunk extension': h1('HTTP/1.1 200 OK', CH, body=b'5;a=b\r\nhello\r\n0\r\n\r\n', length=False), 'chunk size spaces': h1('HTTP/1.1 200 OK', CH, body=b'5  \r\nhello\r\n0\r\n\r\n', length=False),
    'chunk size zeros': h1('HTTP/1.1 200 OK', CH, body=b'0005\r\nhello\r\n0\r\n\r\n', length=False), 'chunks lf': h1('HTTP/1.1 200 OK', CH, body=b'5\nhello\n0\n\n', length=False), 'chunked, no end, closed': (h1('HTTP/1.1 200 OK', CH, body=b'5\r\nhello\r\n', length=False),), 'chunked, half end, closed': (h1('HTTP/1.1 200 OK', CH, body=b'5\r\nhello\r\n0\r\n', length=False),), 'chunked trailers': h1('HTTP/1.1 200 OK', CH, body=b'5\r\nhello\r\n0\r\nX-T: 1\r\n\r\n', length=False),
    'chunked upper': h1('HTTP/1.1 200 OK', 'transfer-encoding: Chunked', body=chunks(b'hello'), length=False), 'chunked twice': h1('HTTP/1.1 200 OK', CH, CH, body=chunks(b'hello'), length=False), 'gzip transfer': h1('HTTP/1.1 200 OK', 'Transfer-Encoding: gzip, chunked', body=chunks(gz(b'hello')), length=False), 'identity transfer': h1('HTTP/1.1 200 OK', 'Transfer-Encoding: identity'), 'chunk size bad': (h1('HTTP/1.1 200 OK', CH, body=b'zz\r\nhello\r\n0\r\n\r\n', length=False),),
    '204': h1('HTTP/1.1 204 No Content', length=False, body=b''), '204 length 0': h1('HTTP/1.1 204 No Content', body=b''), '204 with body': (h1('HTTP/1.1 204 No Content'),), '205': h1('HTTP/1.1 205 Reset', body=b''), '304 unasked': h1('HTTP/1.1 304 Not Modified', length=False, body=b''),
    '100 first': b'HTTP/1.1 100 Continue\r\n\r\n'+h1(), '103 first': b'HTTP/1.1 103 Early Hints\r\nLink: </x>; rel=preload\r\n\r\n'+h1(), 'three 103': b'HTTP/1.1 103 Early Hints\r\n\r\n'*3+h1(), '102 first': b'HTTP/1.1 102 Processing\r\n\r\n'+h1(),
    'body without head': (b'hello',), 'nothing': (b'',), 'head cut': (b'HTTP/1.1 200 OK\r\nX-A: b\r\n',), 'connection close': (h1('HTTP/1.1 200 OK', 'Connection: close'),),
    'gzip': h1('HTTP/1.1 200 OK', 'Content-Encoding: gzip', body=gz(b'hello')), 'x-gzip': h1('HTTP/1.1 200 OK', 'Content-Encoding: x-gzip', body=gz(b'hello')), 'GZIP': h1('HTTP/1.1 200 OK', 'Content-Encoding: GZIP', body=gz(b'hello')), 'gzip said, plain sent': h1('HTTP/1.1 200 OK', 'Content-Encoding: gzip'), 'gzip, garbage after': h1('HTTP/1.1 200 OK', 'Content-Encoding: gzip', body=gz(b'hello')+b'\0garbage'), 'gzip cut': h1('HTTP/1.1 200 OK', 'Content-Encoding: gzip', body=gz(BIG)[:-9]), 'gzip bad crc': h1('HTTP/1.1 200 OK', 'Content-Encoding: gzip', body=gz(b'hello')[:-8]+b'x'*8), 'gzip two members': h1('HTTP/1.1 200 OK', 'Content-Encoding: gzip', body=gz(b'hel')+gz(b'lo')), 'gzip twice': h1('HTTP/1.1 200 OK', 'Content-Encoding: gzip, gzip', body=gz(gz(b'hello'))), 'gzip empty': h1('HTTP/1.1 200 OK', 'Content-Encoding: gzip', body=b''),
    'deflate zlib': h1('HTTP/1.1 200 OK', 'Content-Encoding: deflate', body=zlib.compress(b'hello')), 'deflate raw': h1('HTTP/1.1 200 OK', 'Content-Encoding: deflate', body=RAW), 'br': h1('HTTP/1.1 200 OK', 'Content-Encoding: br', body=brotli.compress(b'hello')), 'br empty': h1('HTTP/1.1 200 OK', 'Content-Encoding: br', body=b''), 'br cut': h1('HTTP/1.1 200 OK', 'Content-Encoding: br', body=brotli.compress(BIG[::3])[:-4]), 'zstd': h1('HTTP/1.1 200 OK', 'Content-Encoding: zstd', body=zstandard.compress(b'hello')), 'identity': h1('HTTP/1.1 200 OK', 'Content-Encoding: identity'), 'utf-8 as coding': h1('HTTP/1.1 200 OK', 'Content-Encoding: utf-8'), 'none as coding': h1('HTTP/1.1 200 OK', 'Content-Encoding: none'), 'empty coding': h1('HTTP/1.1 200 OK', 'Content-Encoding:'), 'zstd big window': h1('HTTP/1.1 200 OK', 'Content-Encoding: zstd', body=zstandard.ZstdCompressor(compression_params=zstandard.ZstdCompressionParameters(window_log=24)).compress(BIG)),
    'to relative': h1('HTTP/1.1 302 Found', 'Location: ok', body=b''), 'to space': h1('HTTP/1.1 302 Found', 'Location: /ok?a b', body=b''), 'to pipe': h1('HTTP/1.1 302 Found', 'Location: /ok?a|b{c}', body=b''), 'to latin': h1('HTTP/1.1 302 Found', 'Location: /ok?\xe9', body=b''), 'to utf-8': h1('HTTP/1.1 302 Found', 'Location: /ok?'+'é'.encode().decode('latin-1'), body=b''), 'to nowhere': h1('HTTP/1.1 302 Found', body=b'here'), 'to empty': h1('HTTP/1.1 302 Found', 'Location:', body=b'here'), 'to twice': h1('HTTP/1.1 302 Found', 'Location: /ok?1', 'Location: /ok?1', body=b''), 'to two places': h1('HTTP/1.1 302 Found', 'Location: /ok?1', 'Location: /ok?2', body=b''), 'to fragment': h1('HTTP/1.1 302 Found', 'Location: /ok#x', body=b''), 'to backslash': h1('HTTP/1.1 302 Found', 'Location: \\ok', body=b''), 'to bad scheme': h1('HTTP/1.1 302 Found', 'Location: foo:bar', body=b''),
    '300': h1('HTTP/1.1 300 Many', 'Location: /ok', body=b'here'), '301': h1('HTTP/1.1 301 Moved', 'Location: /ok', body=b''), '303': h1('HTTP/1.1 303 Other', 'Location: /ok', body=b''), '305': h1('HTTP/1.1 305 Proxy', 'Location: /ok', body=b'here'), '307': h1('HTTP/1.1 307 Again', 'Location: /ok', body=b''), '308': h1('HTTP/1.1 308 Moved', 'Location: /ok', body=b''),
}

# -- HTTP/2: the frames for one stream ---------------------------------------------------------------


def fr(kind, flags, stream, data=b''):
    return len(data).to_bytes(3, 'big')+struct.pack('>BBI', kind, flags, stream)+data


def heads(sid, *fields, end=False, status='200', first=()):
    # A static table only: the decoder of the next answer must not depend on this one.
    block = b''.join(b'\0'+lit(n)+lit(v) for n, v in [*first, *([(':status', status)] if status else []), *fields])
    out = b''
    parts = [block[i:i+16000] for i in range(0, len(block), 16000)] or [b'']
    for i, p in enumerate(parts):
        out += fr(9 if i else 1, (4 if i == len(parts)-1 else 0) | (1 if end and not i else 0), sid, p)
    return out


def lit(s):
    s = s if isinstance(s, bytes) else s.encode('latin-1')
    return bytes([len(s)])+s if len(s) < 127 else b'\x7f'+varint(len(s)-127)+s


def varint(n):
    out = b''
    while n >= 128:
        out += bytes([n % 128 | 128])
        n //= 128
    return out+bytes([n])


def ans(*fields, body=b'hello', **kw):
    return lambda s: heads(s, *fields, **kw)+fr(0, 1, s, body)


CL = 'content-length'
H2 = {
    'plain': ans((CL, '5')), '204': lambda s: heads(s, status='204', end=True), '204 length 0': lambda s: heads(s, (CL, '0'), status='204', end=True), '204 length 0, empty data': lambda s: heads(s, (CL, '0'), status='204')+fr(0, 1, s), '204 length 5': lambda s: heads(s, (CL, '5'), status='204', end=True), '204 with body': ans(status='204'), '205 length 0': lambda s: heads(s, (CL, '0'), status='205', end=True), '205 with body': ans((CL, '5'), status='205'), '304 length': lambda s: heads(s, (CL, '10'), status='304', end=True),
    'connection': ans(('connection', 'keep-alive')), 'connection close': ans(('connection', 'close')), 'keep-alive': ans(('keep-alive', 'timeout=5')), 'upgrade': ans(('upgrade', 'h2,h2c')), 'transfer-encoding': ans(('transfer-encoding', 'chunked')), 'proxy-connection': ans(('proxy-connection', 'keep-alive')), 'host': ans(('host', 'x')), 'te': ans(('te', 'trailers')),
    'length short': ans((CL, '3')), 'length long': ans((CL, '9')), 'length twice': ans((CL, '5'), (CL, '5')), 'length twice, other': ans((CL, '5'), (CL, '6')), 'length list': ans((CL, '5, 5')), 'length words': ans((CL, 'abc')), 'length empty': ans((CL, '')), 'length but end at once': lambda s: heads(s, (CL, '5'), end=True),
    'upper case name': ans(('X-A', 'b')), 'empty name': ans(('', 'b')), 'name with space': ans(('x a', 'b')), 'name with colon': ans(('x:a', 'b')), 'value with space around': ans(('x-a', ' b ')), 'value with tab': ans(('x-a', '\tb')), 'control in value': ans(('x-a', 'a\x01b')), 'nul in value': ans(('x-a', 'a\0b')), 'newline in value': ans(('x-a', 'a\nb')), 'latin value': ans(('x-a', '\xe9')), 'utf-8 value': ans(('x-a', 'é'.encode())), 'del in value': ans(('x-a', 'a\x7fb')),
    'status after': lambda s: heads(s, ('x-a', 'b'), (':status', '200'), status=None)+fr(0, 1, s, b'hello'), 'status twice': ans(first=[(':status', '200')]), 'no status': ans(status=None), 'odd pseudo': ans(first=[(':odd', '1')]), 'status 2000': ans(status='2000'), 'status 20': ans(status='20'), 'status 299': ans(status='299'), 'status 999': ans(status='999'), 'status with text': ans(status='200 OK'),
    '103 first': lambda s: heads(s, ('link', '</x>; rel=preload'), status='103')+ans()(s), '100 first': lambda s: heads(s, status='100')+ans()(s), '103 with length': lambda s: heads(s, (CL, '0'), status='103')+ans()(s), '101': lambda s: heads(s, status='101')+ans()(s),
    'trailers': lambda s: heads(s)+fr(0, 0, s, b'hello')+heads(s, ('x-t', '1'), status=None, end=True), 'trailers with status': lambda s: heads(s)+fr(0, 0, s, b'hello')+heads(s, end=True), 'trailers, forbidden': lambda s: heads(s)+fr(0, 0, s, b'hello')+heads(s, (CL, '5'), status=None, end=True), 'trailers not at end': lambda s: heads(s)+fr(0, 0, s, b'hel')+heads(s, ('x-t', '1'), status=None)+fr(0, 1, s, b'lo'),
    'padding': lambda s: heads(s)+fr(0, 9, s, b'\4hello\0\0\0\0'), 'empty data': lambda s: heads(s)+fr(0, 0, s)*50+fr(0, 1, s, b'hello'), 'many small': lambda s: heads(s)+b''.join(fr(0, 0, s, bytes([c])) for c in BIG[:4000])+fr(0, 1, s), 'unknown frame': lambda s: fr(0xfa, 0, s, b'x')+ans()(s), 'altsvc': lambda s: fr(10, 0, 0, b'\0\0h3=":1"')+ans()(s), 'origin': lambda s: fr(12, 0, 0, b'\0\x0fhttps://a.b.test')+ans()(s), 'priority': lambda s: fr(2, 0, s, b'\0\0\0\0\x10')+ans()(s),
    'reset no error after': lambda s: ans()(s)+fr(3, 0, s, b'\0\0\0\0'), 'reset cancel': lambda s: heads(s)+fr(0, 0, s, b'he')+fr(3, 0, s, b'\0\0\0\x08'), 'reset at once': lambda s: fr(3, 0, s, b'\0\0\0\2'), 'reset no error, cut': lambda s: heads(s)+fr(0, 0, s, b'he')+fr(3, 0, s, b'\0\0\0\0'), 'refused, then fine': None, 'goaway after': lambda s: ans()(s)+fr(7, 0, 0, struct.pack('>II', s, 0)), 'goaway before answer': lambda s: fr(7, 0, 0, struct.pack('>II', s, 0))+ans()(s), 'goaway below, then fine': None, 'closed, then fine': None, 'closed in body': None,
    'window update on closed': lambda s: ans()(s)+fr(8, 0, s, b'\0\0\1\0'), 'data after end': lambda s: ans()(s)+fr(0, 1, s, b'x'), 'big headers': ans(*[(f'x-{i}', 'v'*1000) for i in range(100)]), 'very big headers': ans(*[(f'x-{i}', 'v'*1000) for i in range(250)]), 'many headers': ans(*[(f'x-{i}', 'v') for i in range(900)]), 'settings again': lambda s: fr(4, 0, 0, struct.pack('>HI', 3, 100))+ans()(s), 'unknown setting': lambda s: fr(4, 0, 0, struct.pack('>HI', 0x99, 1))+ans()(s), 'push off, pushed': lambda s: fr(5, 4, s, struct.pack('>I', 2)+b'\x82\x84\x87')+ans()(s), 'ping': lambda s: fr(6, 0, 0, b'12345678')+ans()(s),
    'gzip': lambda s: heads(s, ('content-encoding', 'gzip'))+fr(0, 1, s, gz(b'hello')), 'table size': None, 'one stream at a time': None,
    # Last: from here on the browser speaks HTTP/1.1 to this server.
    'wants 1.1': None,
}


# -- What another origin may load without CORS: each answer is asked for by fetch(), an image, a script and a sheet --
BODY = {'text/html': b'<!doctype html><p>x', 'application/json': b'{"a":1}', 'text/json': b'{"a":1}', 'application/xml': b'<?xml version="1.0"?><a/>', 'image/svg+xml': b'<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>', 'application/pdf': b'%PDF-1.4'}
CROSS = {}
for kind in (None, 'text/plain', 'text/html', 'application/json', 'text/json', 'application/xml', 'application/javascript', 'text/css', 'application/pdf', 'application/zip', 'text/csv', 'font/woff2', 'image/svg+xml', 'application/octet-stream', 'video/mp2t', 'text/event-stream'):
    for sniff in ('', ' nosniff'):
        for what, line, empty in (('200', 'HTTP/1.1 200 OK', False), ('empty', 'HTTP/1.1 200 OK', True), ('204', 'HTTP/1.1 204 No Content', True), ('404', 'HTTP/1.1 404 No', False)):
            CROSS[f'{kind or "no type"}{sniff} {what}'] = h1(line, *([f'Content-Type: {kind}'] if kind else []), *(['X-Content-Type-Options: nosniff'] if sniff else []), body=b'' if empty else BODY.get(kind, b'a=1'), length=what != '204')

# -- Cookies: what a Set-Cookie line leaves for the next request. NAME is another one in each case. ------------
COOKIES = ['NAME=a', 'NAME=', 'NAME', '=NAME', 'NAME=a=b', ' NAME = a ', 'NAME="a b"', 'NAME=a b', 'NAME=a,b', 'NAME=a\tb', '\tNAME=a', 'NAME=a\x01b', 'NAME=a\x7fb', 'NAME=\xe9', 'NAME='+'é'.encode().decode('latin-1'), 'NAME=a;', 'NAME=a;;;', 'NAME=a; ;Path=/', 'NAME=a; bogus', 'NAME=a; bogus=1',
           'NAME=a; Max-Age=0', 'NAME=a; Max-Age=-1', 'NAME=a; Max-Age=60', 'NAME=a; Max-Age=abc', 'NAME=a; Max-Age=', 'NAME=a; Max-Age=+60', 'NAME=a; Max-Age=6e1', 'NAME=a; Max-Age=0x10', 'NAME=a; Max-Age="60"', 'NAME=a; Max-Age=0; Max-Age=60', 'NAME=a; Max-Age=60; Max-Age=0', 'NAME=a; Max-Age=99999999999999999999', 'NAME=a; Max-Age=-99999999999999999999', 'NAME=a; max-age = 0', 'NAME=a; Max-Age=0; Expires=Fri, 01 Jan 2100 00:00:00 GMT', 'NAME=a; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=60',
           *[f'NAME=a; Expires={x}' for x in ('Fri, 01 Jan 2100 00:00:00 GMT', 'Thu, 01 Jan 1970 00:00:00 GMT', 'Thu, 01-Jan-1970 00:00:00 GMT', 'Thu, 01-Jan-70 00:00:01 GMT', 'Thu Jan  1 00:00:00 1970', '1970-01-01T00:00:00Z', '0', '-1', '', 'abc', '01 Jan 1970', '01 Jan 1970 00:00:00', 'Jan 1970 01 00:00:00', 'Thursday, 1 January 1970 0:0:0 UTC', 'Thu, 32 Jan 1970 00:00:00 GMT', 'Thu, 01 Jan 1970 25:00:00 GMT', 'Thu, 01 Jan 1600 00:00:00 GMT', 'Thu, 01 Jan 1601 00:00:00 GMT', '"Thu, 01 Jan 1970 00:00:00 GMT"', 'Thu, 01 Jan 69 00:00:00 GMT', 'Thu, 01 Jan 99 00:00:00 GMT')],
           *[f'NAME=a; Path={x}' for x in ('/', '/c', '/c/', '/x', 'c', '', '"/"', '/C', '/%63')], *[f'NAME=a; Domain={x}' for x in ('', '127.0.0.1', '.127.0.0.1', '0.0.1', 'localhost', 'example.com', 'com', '127.0.0.1:80')], 'NAME=a; Domain=example.com; Domain=127.0.0.1', 'NAME=a; Domain=127.0.0.1; Domain=example.com',
           'NAME=a; Secure', 'NAME=a; secure=no', 'NAME=a; HttpOnly', 'NAME=a; SameSite=None', 'NAME=a; SameSite=None; Secure', 'NAME=a; SameSite=Strict', 'NAME=a; SameSite=Lax', 'NAME=a; SameSite=bogus', 'NAME=a; SameSite', 'NAME=a; Partitioned', 'NAME=a; Partitioned; Secure; Path=/', '__Secure-NAME=a', '__Secure-NAME=a; Secure', '__Host-NAME=a; Secure', '__Host-NAME=a; Secure; Path=/', '__Host-NAME=a; Secure; Path=/c', '__Host-NAME=a; Secure; Path=/; Domain=127.0.0.1', '__host-NAME=a', '=__Host-NAME=a', '__Http-NAME=a',
           'NAME='+'a'*4000, 'NAME='+'a'*4096, 'NAME='+'a'*4092, 'NAME=a; Path=/'+'a'*1100, 'NAME=a; bogus='+'a'*5000, 'NAME=a\0b', 'NAME=a\nNAME=b', '$Version=1; NAME=a', 'NAME={"a":1,"b":[2]}', "NAME='a'", 'NAME=a%3Bb', 'NAME=a:b/c?d']


class Both(socketserver.BaseRequestHandler):
    """One port for each protocol; the case is the path."""
    def handle(self):
        s = self.request
        try:
            (self.two if self.server.two else self.one)(s)
        except (OSError, EOFError, ValueError):
            pass

    def one(self, s):
        buf = b''
        while True:
            while b'\r\n\r\n' not in buf:
                d = s.recv(65536)
                if not d:
                    return
                buf += d
            head, _, buf = buf.partition(b'\r\n\r\n')
            path = head.split(b' ')[1].decode('latin-1')
            self.server.seen.append(path)
            n = int((re.search(rb'(?i)content-length: (\d+)', head) or [0, 0])[1])
            while len(buf) < n:
                buf += s.recv(65536)
            buf = buf[n:]
            case = case_of(path)
            if m := re.match(r'/c/(\d+)(e?)', path):
                name = f'k{m[1]}k'
                sent = re.search(rb'(?im)^cookie: (.*?)\r?$', head+b'\r\n')
                mine = '; '.join(c for c in (sent[1].decode('latin-1') if sent else '').split('; ') if name in c)
                s.sendall(h1(body=mine.encode()) if m[2] else h1('HTTP/1.1 200 OK', *['Set-Cookie: '+x for x in COOKIES[int(m[1])].replace('NAME', name).split('\n')]))
                continue
            out = H1.get(case) or CROSS.get(case) or h1() if case else h1('HTTP/1.1 200 OK', 'Content-Type: text/html', body=b'<title>x</title>'+(path.encode() if path.startswith('/ok') else b''))
            s.sendall(out[0] if isinstance(out, tuple) else out)
            if isinstance(out, tuple):
                try:
                    s.unwrap()
                except (OSError, ValueError, AttributeError):
                    pass
                return

    def two(self, s):
        if s.selected_alpn_protocol() != 'h2':
            return self.one(s)
        local.exact(s, 24)
        dec = hpack.Decoder()
        s.sendall(fr(4, 0, 0, struct.pack('>HI', 3, 100)))
        while True:
            head = local.exact(s, 9)
            data = local.exact(s, int.from_bytes(head[:3], 'big'))
            kind, flags, sid = head[3], head[4], int.from_bytes(head[5:], 'big')
            if kind == 4 and not flags & 1:
                s.sendall(fr(4, 1, 0))
            if kind != 1:
                continue
            if flags & 8:
                data = data[1:len(data)-data[0]]
            if flags & 32:
                data = data[5:]
            path = dict(dec.decode(data))[':path']
            self.server.seen.append(path)
            case = case_of(path)
            if not case:
                s.sendall(heads(sid, ('content-type', 'text/html'))+fr(0, 1, sid, b'<title>x</title>'))
                continue
            again = self.server.seen.count(path) > 1
            if H2[case]:
                s.sendall(H2[case](sid))
            elif case == 'refused, then fine':
                s.sendall(ans()(sid) if again else fr(3, 0, sid, b'\0\0\0\7'))
            elif case == 'goaway below, then fine':
                s.sendall(ans()(sid) if again else fr(7, 0, 0, struct.pack('>II', max(0, sid-2), 0)))
            elif case == 'closed, then fine':
                if not again:
                    return
                s.sendall(ans()(sid))
            elif case == 'wants 1.1':
                s.sendall(fr(3, 0, sid, b'\0\0\0\x0d'))
            elif case == 'closed in body':
                s.sendall(heads(sid)+fr(0, 0, sid, b'he'))
                return
            elif case == 'table size':
                s.sendall(fr(4, 0, 0, struct.pack('>HI', 1, 0))+ans()(sid))
            elif case == 'one stream at a time':
                s.sendall(fr(4, 0, 0, struct.pack('>HI', 3, 1))+ans()(sid))


def case_of(path):
    m = re.match(r'/case/(\d+)', path)
    return ORDER[int(m[1])][1] if m else None


ORDER = [('h1', k) for k in H1] + [('h2', k) for k in H2] + [('x', k) for k in CROSS] + [('cookie', f'{c[:70]!r}{len(c) if len(c) > 70 else str()}') for c in COOKIES]
FIRST = {}
for i, (which, _) in enumerate(ORDER):
    FIRST.setdefault(which, i)
ASK = '''(async()=>{const c=new AbortController();const t=setTimeout(()=>c.abort(),2500);try{const r=await fetch(%s,{signal:c.signal,cache:"no-store"});
const h={};for(const k of ["x-a","content-length","connection","transfer-encoding","content-encoding","x-t"])if(r.headers.has(k))h[k]=r.headers.get(k).slice(0,40);
const o={status:r.status,text:r.statusText,h,to:r.redirected?r.url.replace(/^.*?:\\/\\/[^/]*/,""):undefined};
try{const b=new Uint8Array(await r.arrayBuffer());o.size=b.length;o.body=String.fromCharCode(...b.slice(0,24)).replace(/case.\\d+/,"")}catch(e){o.body="failed: "+e.name}return JSON.stringify(o)}
catch(e){return JSON.stringify({failed:e.name})}finally{clearTimeout(t)}})()'''

ASK_CROSS = '''(async()=>{const u=%s,el=(t,a,x)=>new Promise(r=>{const e=document.createElement(t);Object.assign(e,x);e[a]=u+t;e.onload=()=>r("load");e.onerror=()=>r("error");document.head.append(e)});
const to=p=>Promise.race([p,new Promise(r=>setTimeout(r,2500,"nothing"))]);
const [f,i,s,c]=await Promise.all([to(fetch(u,{mode:"no-cors"}).then(()=>"load",()=>"error")),to(el("img","src")),to(el("script","src")),to(el("link","href",{rel:"stylesheet"}))]);
return JSON.stringify({fetch:f,img:i,script:s,css:c})})()'''

ASK_COOKIE = '''(async()=>{const u=%s;await fetch(u);const t=await(await fetch(u+"e")).text();await fetch(u);document.cookie.length;
return JSON.stringify({sent:t.replace(/k\\d+k/g,"NAME").slice(0,60),size:t.replace(/k\\d+k/g,"NAME").length,script:document.cookie.split("; ").filter(c=>c.includes(u.replace(/.*\\/(\\d+)$/,"k$1k"))).join("; ").replace(/k\\d+k/g,"NAME").slice(0,60)})})()'''


class Ours:
    def __init__(self, exe):
        self.dir = tempfile.TemporaryDirectory()
        self.proc = subprocess.Popen([exe, '--headless', '--remote-debugging-port=0', '--ignore-certificate-errors', '--user-data-dir='+self.dir.name, 'about:blank'], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        m = None
        while not m:
            line = self.proc.stderr.readline().decode()
            if not line:
                raise RuntimeError('not up')
            m = re.search(r'ws://127\.0\.0\.1:(\d+)/(\S+)', line)
        self.port, self.browser = int(m[1]), m[2]

    def close(self):
        self.proc.kill()
        self.proc.wait()
        self.dir.cleanup()


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('browser')
    p.add_argument('--write', action='store_true')
    p.add_argument('--only', default='')
    p.add_argument('--verbose', action='store_true')
    a = p.parse_args()
    if 'chrome' in Path(a.browser).name:
        live.EXTRA[:] = ['--ignore-certificate-errors']
        b = live.Chrome(a.browser, '/dev/null')
    else:
        b = Ours(str(Path(a.browser).resolve()))
    got = {}
    with tempfile.TemporaryDirectory() as tmp:
        base = {}
        for name in ('h1', 'h2', 'x'):
            srv = local.Server(('127.0.0.1', 0), Both)
            srv.ctx, srv.two, srv.seen = local.cert(Path(tmp), 'h2') if name == 'h2' else None, name == 'h2', []
            if srv.ctx:
                srv.ctx.set_alpn_protocols(['h2', 'http/1.1'])
            threading.Thread(target=srv.serve_forever, daemon=True).start()
            base[name] = f"{'https' if name == 'h2' else 'http'}://127.0.0.1:{srv.server_address[1]}"
        s = Socket(b.port, b.browser)
        base['x'] = base['x'].replace('127.0.0.1', 'localhost')
        try:
            for name in ('h1', 'h2', 'x', 'cookie'):
                tab = s.call('Target.createTarget', url='about:blank')['targetId']
                sid = s.call('Target.attachToTarget', targetId=tab, flatten=True)['sessionId']
                s.call('Page.enable', session=sid)
                s.call('Page.navigate', session=sid, url=base['h1' if name in ('x', 'cookie') else name]+'/')
                time.sleep(.6)
                for i, (which, case) in enumerate(ORDER):
                    if which != name or a.only not in case:
                        continue
                    r = s.call('Runtime.evaluate', 8, sid, expression=ASK_COOKIE % json.dumps(f'/c/{i-FIRST[name]}') if name == 'cookie' else ASK_CROSS % json.dumps(f"{base['x']}/case/{i}?") if name == 'x' else ASK % json.dumps(f'/case/{i}'), awaitPromise=True, returnByValue=True)
                    got[f'{which} {case}'] = json.loads(r['result'].get('value') or json.dumps(dict(failed='?', why=str(r)[:200])))
        finally:
            s.close()
            b.close()
    if a.write:
        REF.write_text(json.dumps(got, indent=0, sort_keys=True)+'\n')
        print(len(got), 'cases written')
        return 0
    want = json.loads(REF.read_text())
    bad = 0
    for k, v in got.items():
        w = want.get(k)
        same = v == w or 'failed' in v and 'failed' in (w or {})
        if not same and k not in KEPT:
            bad += 1
            print(f'{k}\n    Chrome {json.dumps(w)}\n    here   {json.dumps(v)}')
        elif a.verbose:
            print('same', k, json.dumps(v))
    print(f'{len(got)} cases, {bad} differ from Chrome, {sum(k in KEPT for k in got)} kept on purpose')
    return int(bool(bad))


if __name__ == '__main__':
    raise SystemExit(main())
