#!/usr/bin/env python3
"""Local diagnostic, not a Chromium comparison. Defaults to release CLI vs CLI and one warm worker."""
import argparse, base64, hashlib, http.client, http.server, json, os, platform, socket
import selectors, signal, subprocess, tempfile, threading, time, statistics
from pathlib import Path
from contextlib import contextmanager, ExitStack
from collections import Counter, defaultdict

ROOT=Path(__file__).resolve().parents[2]
small=(ROOT/'bench/fixed/small.html').read_bytes()
assert len(small)==237
medium='''<!doctype html><meta charset=utf-8><title>What's on</title>
<link rel=stylesheet href=/base.css><link rel=stylesheet href=/events.css>
<h1>Events this week</h1><p id="tag">Schedule</p>
''' + ''.join(f'<article><img src="/icon{i%7}.png" width="14" height="14" alt="Date"><b>Lecture {i+1}</b> Learn about the history of the city and its libraries. <a href="/detail/{i}">Register here</a></article>' for i in range(48)) + '<script src="/dates.js"></script>'
assets={'/small':('text/html',small),'/medium':('text/html',medium.encode()),
        '/base.css':('text/css',b'body{font:16px Arial;color:#243145}h1{font-size:24px}'),
        '/events.css':('text/css',b'article{padding:10px;border-bottom:1px solid silver}img{margin-right:8px}'),
        '/dates.js':('text/javascript',b'document.getElementById("tag").textContent="Upcoming events";')}
for i in range(7):
    file='bullet.png' if i%2 else 'tile.png'
    assets[f'/icon{i}.png']=('image/png',(ROOT/'tests/corpus/assets'/file).read_bytes())
counts=Counter()
envs={}

class Handler(http.server.BaseHTTPRequestHandler):
    protocol_version='HTTP/1.1'
    disable_nagle_algorithm=True
    def do_GET(self):
        if self.path not in assets: self.send_error(404); return
        counts[self.path]+=1
        mime,data=assets[self.path]
        self.send_response(200)
        self.send_header('Content-Type',mime)
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        self.wfile.write(data)
    def log_message(self,*args): pass

@contextmanager
def prepared(port):
    """Loopback fixture server only: static GET, no body, keep alive.
    One selector thread, not a Python thread started per TCP connection.
    """
    responses={}
    for path,(mime,data) in assets.items():
        header=(f'HTTP/1.1 200 OK\r\nContent-Type: {mime}\r\nCache-Control: no-store\r\n'
                f'Content-Length: {len(data)}\r\n\r\n')
        responses[path]=header.encode()+data
    stopping=threading.Event()
    with selectors.DefaultSelector() as sel, socket.socket() as listener:
        listener.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1)
        listener.bind(('127.0.0.1',port))
        listener.listen(32)
        sel.register(listener,selectors.EVENT_READ)
        def loop():
            while not stopping.is_set():
                for key,_ in sel.select(.1):
                    sock=key.fileobj
                    if sock is listener:
                        conn,_=listener.accept()
                        conn.settimeout(2)
                        conn.setsockopt(socket.IPPROTO_TCP,socket.TCP_NODELAY,1)
                        sel.register(conn,selectors.EVENT_READ,bytearray())
                        continue
                    try:
                        chunk=sock.recv(16384)
                        if not chunk: raise ConnectionError
                        buf=key.data
                        buf.extend(chunk)
                        if len(buf)>65536: raise ConnectionError
                        while b'\r\n\r\n' in buf:
                            req,_,rest=buf.partition(b'\r\n\r\n')
                            buf[:]=rest
                            path=req.split(b' ',2)[1].decode('ascii')
                            counts[path]+=1
                            sock.sendall(responses[path])
                    except (OSError,ValueError,KeyError,IndexError):
                        sel.unregister(sock)
                        sock.close()
        thread=threading.Thread(target=loop)
        thread.start()
        try:
            yield
        finally:
            stopping.set()
            thread.join(5)
            for key in sel.get_map().values():
                if key.fileobj is not listener: key.fileobj.close()

@contextmanager
def worker(exe):
    with socket.socket() as s:
        s.bind(('127.0.0.1',0))
        port=s.getsockname()[1]
    proc=subprocess.Popen([exe,'serve','--port',str(port),'--workers','1','--max-pages','10000'],stderr=subprocess.DEVNULL,env=envs.get(exe))
    con=http.client.HTTPConnection('127.0.0.1',port,timeout=10)
    try:
        for _ in range(200):
            try:
                con.connect()
                break
            except ConnectionRefusedError: time.sleep(.01)
        yield con
    finally:
        con.close()
        proc.terminate()
        try: proc.wait(4)
        except subprocess.TimeoutExpired: proc.kill();proc.wait()

def digest(data): return hashlib.sha256(data).hexdigest()
def pixels(data):
    # The lab decodes RGB/RGBA to the same representation. Outside measurement.
    script="""import {decode} from './tests/lab/png.mjs';import fs from 'node:fs';
    const {w,h,data}=decode(fs.readFileSync(0)); if(w!==1280 || h!==720) throw Error('viewport');
    process.stdout.write(data);"""
    return digest(subprocess.check_output(['node','--input-type=module','-e',script],cwd=ROOT,input=data,timeout=8))

def deadline(signum,frame):
    raise TimeoutError('fixed-cost browser did not exit')

def cold(cmd,env):
    # subprocess.wait(timeout) polls and can add a millisecond of artificial
    # sleep to a sub-millisecond exit. Bound a blocking wait with SIGALRM.
    signal.alarm(10)
    try:
        t=time.monotonic_ns()
        r=subprocess.run(cmd,env=env,capture_output=True,check=True)
        return r,t,time.monotonic_ns()
    finally:
        signal.alarm(0)

def measure(exe,con,url,op,stages):
    counts.clear()
    if con:
        body=json.dumps(dict(url=url,json=stages,timings=stages))
        t=time.monotonic_ns()
        con.request('POST','/v1/'+op,body,{'Content-Type':'application/json'})
        r=con.getresponse()
        data=r.read()
        end=time.monotonic_ns()
        assert r.status==200, r.status
    else:
        cmd=[exe,op,url]+(['--timings'] if stages else [])
        env=envs.get(exe,os.environ)
        if stages: env=dict(env,BLOOD_TRACE_CLI='1')
        r,t,end=cold(cmd,env)
        data=r.stdout
    rec=dict(us=(end-t)/1000,requests=sum(counts.values()))
    if stages:
        j=json.loads(data)
        assert j['status']==200 and not j['notes'], j['notes']
        data=base64.b64decode(j['base64']) if op=='screenshot' else j['content'].encode()
        rec['stages']=j['timings']
        if not con and r.stderr.startswith(b'cli-ns '):
            _,entry,wrote=r.stderr.split()
            assert t<=int(entry)<=int(wrote)<=end
            rec['stages'].update(spawn=(int(entry)-t)//1000,exit=(end-int(wrote))//1000)
    expected=1 if url.endswith('/small') else (11 if op=='screenshot' else 4)
    assert rec['requests']==expected and len(counts)==expected, dict(counts)
    assert data
    rec['bytes']=len(data)
    return data,rec

def ticks():
    return list(map(int,Path('/proc/stat').read_text().splitlines()[0].split()[1:9]))

def load(start):
    delta=[a-b for a,b in zip(ticks(),start)]
    total=sum(delta)
    return dict(load=os.getloadavg(),busy=1-delta[3]/total,steal=delta[7]/total)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('binaries',nargs='+',type=Path)
    parser.add_argument('-n',type=int,default=30)
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--port',type=int,default=18271)
    parser.add_argument('--prepared',action='store_true',help='prebuild HTTP responses on a single loopback selector thread')
    a=parser.parse_args()
    signal.signal(signal.SIGALRM,deadline)
    exes=[str(e.resolve()) for e in a.binaries]
    before=ticks()
    time.sleep(2.5)
    start=load(before)
    if start['load'][0]>len(os.sched_getaffinity(0))/2 or start['busy']>.15 or start['steal']>.01:
        raise SystemExit('busy host; retry when idle: '+str(start))
    with ExitStack() as stack:
        f=stack.enter_context(a.out.open('x'))
        write=lambda **r: print(json.dumps(r,separators=(',',':')),file=f,flush=True)
        write(date=time.strftime('%FT%TZ',time.gmtime()),commit=subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip(),
              cpu=Path('/proc/cpuinfo').read_text().split('model name')[1].splitlines()[0].strip(),kernel=platform.release(),
              cores=len(os.sched_getaffinity(0)),start=start,compiler=subprocess.check_output(['blood','--version'],text=True).strip(),
              fixtures={url:digest(blob) for url,(mime,blob) in assets.items()},binary=[digest(Path(e).read_bytes()) for e in exes],port=a.port,n=a.n,server='prepared' if a.prepared else 'threaded')
        if a.prepared:
            stack.enter_context(prepared(a.port))
        else:
            srv=stack.enter_context(http.server.ThreadingHTTPServer(('127.0.0.1',a.port),Handler))
            threading.Thread(target=srv.serve_forever,daemon=True).start()
            stack.callback(srv.shutdown)
        for exe in exes:
            # Adjacent builds may use different font cache versions. Warm
            # each executable's own on-disk index; never time cross-eviction.
            cache=stack.enter_context(tempfile.TemporaryDirectory())
            envs[exe]=dict(os.environ,XDG_CACHE_HOME=cache)
            subprocess.run([exe,'screenshot','http://127.0.0.1:%s/small'%a.port],
                           env=envs[exe],check=True,stdout=subprocess.DEVNULL,timeout=20)
        workers=[stack.enter_context(worker(exe)) for exe in exes]
        before=ticks()
        versions=[[] for _ in exes]
        for i in range(-2,a.n):
            for j in range(len(exes)):
                k=(i+j)%len(exes)
                _,t,end=cold([exes[k],'version'],envs[exes[k]])
                if i>=0: versions[k].append((end-t)/1000)
        write(versionUs=versions)
        for page in ['small','medium']:
            url=f'http://127.0.0.1:{a.port}/{page}'
            for op in ['markdown','screenshot']:
                ref=None
                for mode in ['cli','warm']:
                    gold={}
                    for stages in (False,True):
                        obs=defaultdict(list)
                        for i in range(-2,a.n):
                            for j in range(len(exes)):
                                k=(j+i)%len(exes)
                                data,rec=measure(exes[k],workers[k] if mode=='warm' else None,url,op,stages)
                                if k not in gold:
                                    if op=='markdown':
                                        assert (b'Upcoming events' if page=='medium' else b'Local news') in data
                                    h=pixels(data) if op=='screenshot' else digest(data)
                                    if ref is None: ref=h
                                    assert ref==h, (page,op,'output mismatch')
                                    gold[k]=data
                                    write(page=page,op=op,mode=mode,k=k,output=h,resources=dict(counts))
                                assert data==gold[k], (page,op,'unstable')
                                if i>=0:
                                    write(page=page,op=op,mode=mode,k=k,i=i,**rec)
                                    obs[k].append(rec)
                        for k,rows in sorted(obs.items()):
                            s=[r.get('stages',{}) for r in rows]
                            print(page,op,mode,k,round(statistics.median(r['us'] for r in rows)),
                                  {name:round(statistics.median(row[name] for row in s if name in row)) for name in s[0]},flush=True)
        measured=load(before)
        write(end=time.strftime('%FT%TZ',time.gmtime()),**measured)
        if measured['steal']>.01: print('High CPU steal: diagnostic only',flush=True)
if __name__=='__main__': main()
