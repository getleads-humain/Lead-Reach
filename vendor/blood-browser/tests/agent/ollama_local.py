"""Opt-in real Ollama (no login or pull). Import the existing local GGUF."""
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import os,json,secrets,socket,subprocess,sys,tempfile,threading,time
from pathlib import Path
from urllib.request import build_opener,ProxyHandler
binary,ollama,weights=map(lambda s:Path(s).resolve(),sys.argv[1:4])
code='ORDER-'+secrets.token_hex(3).upper()
class Page(BaseHTTPRequestHandler):
    def log_message(self,*a):pass
    def do_GET(self):
        self.send_response(200);self.send_header('Content-type','text/html');self.end_headers()
        self.wfile.write(f'<h1>Local shop</h1><p>The order number is {code}.</p>'.encode())
with tempfile.TemporaryDirectory() as d,ThreadingHTTPServer(('127.0.0.1',0),Page) as page:
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
    url=f'http://127.0.0.1:{port}'
    env=dict(PATH='/usr/bin:/bin',HOME=d,OLLAMA_HOST=url,OLLAMA_NO_CLOUD='1',OLLAMA_CONTEXT_LENGTH='8192',OLLAMA_NUM_PARALLEL='1')
    mod=Path(d)/'Modelfile'
    mod.write_text(f'FROM {weights}\nPARAMETER temperature 0\nPARAMETER seed 127\nPARAMETER num_thread 6\n')
    t=threading.Thread(target=page.serve_forever);t.start()
    p=subprocess.Popen([ollama,'serve'],env=env,cwd=d,stdout=subprocess.DEVNULL,stderr=open(Path(d)/'log','wb'))
    try:
        opener=build_opener(ProxyHandler({}))
        for _ in range(60):
            try:
                if opener.open(url+'/api/version',timeout=1).status==200:break
            except OSError:time.sleep(.4)
        else:raise RuntimeError('Ollama not ready')
        create=subprocess.run([ollama,'create','teatest','-f',mod],env=env,cwd=d,timeout=100,capture_output=True,text=True)
        assert not create.returncode,create.stderr[-500:]
        cmd=[binary,'agent','--provider','ollama','--model','teatest']
        listed=subprocess.run(cmd+['--list-models'],cwd=d,env=env,timeout=20,capture_output=True,text=True)
        assert 'teatest' in listed.stdout,listed
        start=time.monotonic()
        result=subprocess.run(cmd+['--tools','goto,markdown','--url',f'http://127.0.0.1:{page.server_port}/','--allow-private-networks',
                                 '--task','Use markdown to read the already open page, then answer with the order number only. /no_think','--trace','--max-steps','4'],
                              env=env,cwd=d,timeout=145,capture_output=True,text=True)
        print(listed.stdout,result.stdout[:240],result.stderr[-600:],round(time.monotonic()-start,2))
        assert not result.returncode and code in result.stdout
        assert any(json.loads(line).get('tool')=='markdown' for line in result.stderr.splitlines())
    finally:
        p.terminate()
        try:p.wait(timeout=10)
        except subprocess.TimeoutExpired:p.kill();p.wait()
        page.shutdown();t.join()
