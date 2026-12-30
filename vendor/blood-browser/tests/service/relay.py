"""Integrity, abort and backpressure checks across the raw IPC threshold."""
import http.client
import json
import socket
import struct
import sys
import time
from warm import service,call

with service(sys.argv[1],1,pages=3,extra=['--warm-workers','--max-body','8388608','--max-output','8388608']) as (port,_):
    c=http.client.HTTPConnection('127.0.0.1',port,timeout=25)
    for n in (131071,131072,131073,262143,1048576,3145728):
        text='A'+'é'*(n//2)+'end'
        r=call(c,{'html':'<p>'+text+'</p>'},'text')
        assert r.decode().strip()==text,(n,len(r))
    # A client that doesn't read the file shouldn't tie up the only slot.
    # A reset while sending the file must not kill the listener.
    with socket.socket() as sock:
        sock.setsockopt(socket.SOL_SOCKET,socket.SO_RCVBUF,4096)
        sock.settimeout(30)
        sock.connect(('127.0.0.1',port))
        raw=json.dumps({'html':'<p>'+'x'*5000000+'</p>','wait_until':'load'}).encode()
        sock.sendall((f'POST /v1/text HTTP/1.1\r\nHost: localhost\r\nContent-Type: application/json\r\nContent-Length: {len(raw)}\r\n\r\n').encode()+raw)
        assert sock.recv(256).startswith(b'HTTP/1.1 200')
        assert call(c,{'html':'<p>next</p>'},'text').strip()==b'next'
        sock.setsockopt(socket.SOL_SOCKET,socket.SO_LINGER,struct.pack('ii',1,0))
    time.sleep(.1)
    for n in (1,524288,33):
        text='B'*n
        reply=json.loads(call(c,{'html':'<p>'+text+'</p>','json':True},'text'))
        assert reply['content'].strip()==text
    c.close()
print('large bodies, recycling, disconnect and JSON passed')
