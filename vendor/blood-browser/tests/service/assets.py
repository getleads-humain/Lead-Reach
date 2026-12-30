"""Warm parser data must not become a URL, stylesheet, font or page cache."""
import http.client
import http.server
from pathlib import Path
import os
import statistics
import sys
import threading
import time
from warm import Origin, service, call

root=Path(__file__).resolve().parents[1]/'corpus/assets'
fonts=[(root/p).read_bytes() for p in ('web.woff2','web-bold.woff')]
bulk=''.join(f'.c{i}{{margin-left:{i%24}px;color:#0f0}}' for i in range(1200))
sheets=[(bulk+'p{color:'+color+'; font:40px Sample}@font-face{font-family:Sample;src:url(/font)}').encode() for color in ('red','tan')]
class Handler(http.server.BaseHTTPRequestHandler):
    protocol_version='HTTP/1.1'
    disable_nagle_algorithm=True
    def log_message(self,*_):pass
    def do_GET(self):
        if self.path=='/style':
            mime,body='text/css',sheets[self.server.css]
            self.server.styles+=1
        elif self.path=='/font':
            mime,body='font/woff2' if self.server.font==0 else 'font/woff',fonts[self.server.font]
            self.server.fonts+=1
        else:
            mime='text/html'
            body=b'<!doctype html><link rel=stylesheet href=/style><p>ABC Hello, world</p>'
        self.send_response(200)
        for k,v in [('Content-Type',mime),('Content-Length',str(len(body))),('Cache-Control','no-store')]:
            self.send_header(k,v)
        self.end_headers();self.wfile.write(body)

def measure(src,binary,warm):
    images=[]
    src.styles=src.fonts=0
    args={'url':'http://127.0.0.1:'+str(src.server_port)+'/', 'width':500,'height':100,'session':'first'}
    with service(binary,1,extra=['--warm-workers'] if warm else ['--cold-workers'] if os.getenv('WARM_COLD')=='1' else []) as (port,_):
        c=http.client.HTTPConnection('127.0.0.1',port,timeout=12)
        for css,font in [(0,0),(0,0),(1,0),(1,1),(0,1),(0,0)]:
            src.css,src.font=css,font
            images.append(call(c,args,'screenshot'))
        assert images[0]==images[1]==images[-1]
        assert images[1]!=images[2] and images[2]!=images[3]
        assert src.styles==6 and src.fonts==6,(src.styles,src.fonts)
        js="document.querySelector('p').style.color='purple';localStorage.setItem('v','dirty');123"
        assert call(c,dict(args,script=js),'evaluate')==b'123'
        assert call(c,args,'screenshot')==images[0]
        assert call(c,dict(args,session='other'),'screenshot')==images[0]
        assert call(c,dict(args,script="localStorage.getItem('v')"),'evaluate')==b'null'
        times=[]
        for _ in range(20):
            start=time.monotonic_ns()
            assert call(c,args,'screenshot')==images[0]
            times.append((time.monotonic_ns()-start)/1e6)
        c.close()
    print('warm' if warm else 'base','median ms',round(statistics.median(times),2),'styles',src.styles,'fonts',src.fonts)
    return images

if __name__=='__main__':
    with Origin(('127.0.0.1',0),Handler) as src:
        threading.Thread(target=src.serve_forever,daemon=True).start()
        try:assert measure(src,sys.argv[1],False)==measure(src,sys.argv[2],True)
        finally:src.shutdown()
