"""Tiny conversation windows across all three wire formats, with no paid calls."""
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import json,sys,tempfile,subprocess,threading
from pathlib import Path
binary=Path(sys.argv[1]).resolve()
requests=[]
class Site(BaseHTTPRequestHandler):
    def log_message(self,*a):pass
    def do_GET(self):
        self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers()
        self.wfile.write(b'<p>Order 1998</p>')
    def do_POST(self):
        body=json.loads(self.rfile.read(int(self.headers['content-length'])))
        requests.append(body)
        status=200
        if body['model']=='short' and len(requests)==2:
            status=400
            out={'error':{'message':'Maximum context length exceeded'}}
        else:
            text='Remember order 1998. '+'data '*200
            if self.path.endswith('/messages'):
                out={'type':'message','role':'assistant','content':[{'type':'text','text':text}],'stop_reason':'end_turn'}
            elif self.path.endswith('/responses'):
                out={'object':'response','status':'completed','output':[{'type':'message','id':'m','role':'assistant','content':[{'type':'output_text','text':text}]}]}
            else:out={'choices':[{'index':0,'message':{'role':'assistant','content':text},'finish_reason':'stop'}]}
        self.send_response(status);self.send_header('Content-Type','application/json');self.end_headers()
        self.wfile.write(json.dumps(out).encode())
with ThreadingHTTPServer(('127.0.0.1',0),Site) as site,tempfile.TemporaryDirectory() as home:
    t=threading.Thread(target=site.serve_forever);t.start()
    try:
        for provider in ['openai','anthropic','compatible']:
            for model in ['short','normal']:
                requests.clear()
                prompts=['Remember my favorite color is teal.']+[f'Next question #{i}' for i in range(1,13)]
                p=subprocess.run([binary,'agent','--base-url',f'http://127.0.0.1:{site.server_port}/v1','--no-stream','--trace',
                                  '--context-bytes','4096','--provider',provider,'--model',model],
                                 input='\n'.join(prompts+['/clear','Fresh request','/quit','']),env={'HOME':home},cwd=home,
                                 timeout=15,capture_output=True,text=True)
                assert p.returncode==0 and p.stdout.count('Remember order')==14,(provider,p.stderr[-500:])
                events=[json.loads(line) for line in p.stderr.splitlines()]
                summaries=[v for v in events if v['event']=='summary']
                assert len(summaries)>=2 and all(r['beforeBytes']>r['afterBytes'] for r in summaries),events
                assert len(requests)==14+(model=='short')
                log=json.dumps(requests[-2])
                assert 'conversation summary' in log and 'teal' in log and 'order 1998' in log and 'question #12' in log
                assert 'conversation summary' not in json.dumps(requests[-1]) and 'teal' not in json.dumps(requests[-1])
                print(provider,model,len(summaries),'summaries; /clear reset verified')
    finally:site.shutdown();t.join()
