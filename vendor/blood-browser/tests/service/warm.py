"""Loopback-only throughput and isolation probes for warm service workers."""
import argparse, concurrent.futures, contextlib, http.client, http.server, json, os, socket, statistics, subprocess, threading, time

class Origin(http.server.ThreadingHTTPServer):
    daemon_threads=True
    request_queue_size=256
    accepts=0
    hits=0
    def get_request(self):
        item=super().get_request()
        self.accepts+=1
        return item

class Page(http.server.BaseHTTPRequestHandler):
    disable_nagle_algorithm=True
    protocol_version='HTTP/1.1'
    def log_message(self,*_): pass
    def do_GET(self):
        self.server.hits+=1
        if self.path.startswith('/delay'): time.sleep(.025)
        self.send_response(200)
        cookies = {'/set/plain': 'token=plain; Path=/', '/set/one': 'token=one; Path=/', '/set/two': 'token=two; Path=/'}
        if self.path in cookies: self.send_header('Set-Cookie', cookies[self.path])
        if self.path.startswith('/cached'): self.send_header('Cache-Control','max-age=300')
        cookie = self.headers.get('Cookie')
        body=('<h1>Small page</h1><p>'+({'token=one': 'token=one', 'token=two': 'token=two', 'token=plain': 'token=plain'}.get(cookie, 'none'))+'</p>').encode()
        self.send_header('Content-Type','text/html');self.send_header('Content-Length',str(len(body)));self.end_headers()
        self.wfile.write(body)

@contextlib.contextmanager
def service(binary, workers, pages=5000, extra=()):
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
    env=os.environ.copy();env.pop('BLOOD_BROWSER_TOKEN',None)
    t=time.monotonic()
    size=[] if workers is None else ['--workers',str(workers)]
    proc=subprocess.Popen([binary,'serve',*size,'--port',str(port),'--max-pages',str(pages),'--queue','256',*extra],env=env,stderr=subprocess.DEVNULL)
    try:
        for i in range(500):
            c=http.client.HTTPConnection('127.0.0.1',port,timeout=15)
            try:
                c.request('GET','/ready');r=c.getresponse();r.read()
                if r.status==200:break
            except OSError:pass
            finally:c.close()
            assert proc.poll() is None
            time.sleep(.002)
        else:raise RuntimeError('not ready')
        yield port,round(1000*(time.monotonic()-t),2)
    finally:
        proc.terminate()
        try:proc.wait(timeout=12)
        except subprocess.TimeoutExpired:proc.kill();proc.wait()

def call(c,body,op='markdown'):
    c.request('POST','/v1/'+op,json.dumps(dict(wait_until='load',**body),ensure_ascii=False).encode(),{'Content-Type':'application/json'})
    r=c.getresponse();data=r.read()
    assert r.status==200,(r.status,data[:80])
    return data

def verify(port,server):
    c=http.client.HTTPConnection('127.0.0.1',port,timeout=10)
    def get(path,session=None,**extra):
        data={'url':server.url+path,**extra}
        if session:data['session']=session
        return call(c,data)
    def check(path,session,want,**extra):
        v=get(path,session,**extra)
        assert v.strip()==('# Small page\n\n'+want).encode(),v[:80]
    check('/set/plain',None,'none')
    check('/probe',None,'none')
    for s in ('one','two'):
        check('/set/'+s,s,'none')
        check('/probe',s,'token='+s)
    hits=server.hits
    for s in ('one','two','one','two',None,None):
        check('/cached',s,'token='+s if s else 'none')
    assert server.hits-hits==4,(server.hits-hits)
    check('/probe',None,'none',headers={'X-Transient':'not-shared'})
    for s in ('one','two',None):
        data=dict(url=server.url+'/p',html='<p>x</p>',script="localStorage.setItem('v','dirty');123")
        if s:data['session']=s
        assert call(c,data,'evaluate')==b'123'
        data['script']="localStorage.getItem('v')"
        assert call(c,data,'evaluate')==b'null'
    initial=server.accepts
    for i in range(10):check('/probe','one','token=one')
    c.close()
    return server.accepts-initial

def sweep(port,server,op,total,lanes):
    start=threading.Barrier(lanes+1)
    def drive(index):
        c=http.client.HTTPConnection('127.0.0.1',port,timeout=20)
        payload=dict(html='<h1>Small page</h1><p>none</p>') if op=='inline' else dict(url=server.url+('/delay' if op=='delay' else '/probe'))
        if op=='session':payload['session']='lane'+str(index)
        for i in range(2):call(c,payload)
        start.wait(timeout=40)
        try:
            for i in range(index,total,lanes):assert call(c,payload).strip()==b'# Small page\n\nnone'
        finally:c.close()
    with concurrent.futures.ThreadPoolExecutor(lanes) as pool:
        jobs=[pool.submit(drive,i) for i in range(lanes)]
        start.wait(timeout=40)
        t=time.monotonic();n=server.accepts
        for f in jobs:f.result()
        delta=time.monotonic()-t
        return [round(total/delta,2),server.accepts-n]

if __name__=='__main__':
    a=argparse.ArgumentParser()
    a.add_argument('binary');a.add_argument('--workers',type=int,default=8)
    a.add_argument('--lanes',type=int,default=24);a.add_argument('--count',type=int,default=384)
    a.add_argument('--repeat',type=int,default=3);a.add_argument('--verify',action='store_true')
    a.add_argument('--reuse',action='store_true',help='require same-session keepalive across warm jobs')
    a.add_argument('--burst',type=int,default=0)
    a.add_argument('--extra',nargs='*',default=[])
    args=a.parse_args()
    with Origin(('127.0.0.1',0),Page) as server:
        server.url='http://127.0.0.1:'+str(server.server_port)
        threading.Thread(target=server.serve_forever,daemon=True).start()
        for pages in [5000,3]:
            with service(args.binary,1,pages,['--warm-workers'] if args.reuse else []) as (port,ms):
                opened=verify(port,server)
                if args.reuse: assert opened == (1 if pages==5000 else 4),opened
                print(json.dumps(dict(max_pages=pages,ready_ms=ms,session_connections=opened)),flush=True)
        if not args.verify:
            with service(args.binary,args.workers,extra=(['--warm-workers'] if args.reuse else [])+(['--in-flight',str(args.burst)] if args.burst else args.extra)) as (port,ms):
                for op in ('inline','fetch','session','delay'):
                    lanes=args.workers if op=='session' else args.lanes
                    runs=[sweep(port,server,op,args.count,lanes) for _ in range(args.repeat)]
                    print(json.dumps(dict(workers=args.workers,ready_ms=ms,op=op,clients=lanes,median_pps=statistics.median(r[0] for r in runs),runs=runs)),flush=True)
        server.shutdown()
