"""Warm, sequential tool turns, with actual loopback and stdio transport."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import sys,os,json,tempfile,statistics,time,subprocess,threading,math
from pathlib import Path
class Shop(BaseHTTPRequestHandler):
    def log_message(self,*a):pass
    def do_GET(self):
        self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers()
        self.wfile.write(b'''<title>Shop</title><h1>Tea</h1><input id=q>
          <button onclick="this.textContent=String(++window.hits)">Count</button>
          <script>window.hits=0</script>''')
with tempfile.TemporaryDirectory() as home, ThreadingHTTPServer(('127.0.0.1',0),Shop) as h:
    server=threading.Thread(target=h.serve_forever);server.start()
    p=subprocess.Popen([str(Path(sys.argv[1]).resolve()),'mcp','--allow-private-networks'],
        stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,env={'HOME':home},cwd=home)
    seq=0
    def rpc(method,params):
        global seq
        seq+=1
        p.stdin.write(json.dumps(dict(jsonrpc="2.0",method=method,params=params,id=seq))+'\n');p.stdin.flush()
        result=json.loads(p.stdout.readline())['result']
        assert not result.get('isError'),result
        return result
    def call(name,**args):
        return rpc('tools/call',dict(name=name,arguments=args))['content'][0]['text']
    try:
        rpc('initialize',dict(protocolVersion='2025-11-25',capabilities={},clientInfo=dict(name='latency',version='0')))
        p.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n')
        times={}
        n=int(sys.argv[2]) if len(sys.argv)>2 else 30
        for i in range(n+3):
            if i and i%32==0:time.sleep(1.05) # below the shared 256 calls/s rate cap
            for name,args in [
                ('goto',dict(url=f'http://127.0.0.1:{h.server_port}/?n={i}')),
                ('elements',{}),('fill',dict(selector='#q',value='mint')),
                ('click',dict(selector='button')),('wait',dict(selector='h1')),
                ('evaluate',dict(expression="Promise.resolve(document.querySelector('#q').value+window.hits)")),
                ('markdown',{})]:
                t=time.perf_counter_ns()
                val=call(name,**args)
                dt=(time.perf_counter_ns()-t)/1e6
                if name=='evaluate':assert 'mint1' in val,val
                if name=='markdown':assert 'Tea' in val,val
                if i>=3:times.setdefault(name,[]).append(dt)
        for k,v in times.items():print('%s %.3f %.3f'%(k,statistics.median(v),sorted(v)[math.ceil(.95*n)-1]))
    finally:
        p.stdin.close();p.wait(timeout=5);h.shutdown();server.join()
