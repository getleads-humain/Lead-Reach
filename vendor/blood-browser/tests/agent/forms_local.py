"""Opt-in CPU test for described controls. Compare resulting DOM, not the model's words."""
import secrets,urllib.parse,os,sys,subprocess,tempfile,time,socket,threading,json
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from urllib.request import build_opener,ProxyHandler
binary,server_path,model=map(lambda s:Path(s).resolve(),sys.argv[1:4])
account='--account' in sys.argv
wires='--wires' in sys.argv
code='INK-'+secrets.token_hex(4).upper()
login_user,login_pass=secrets.token_hex(7),secrets.token_hex(18)
events=[]
class Demo(BaseHTTPRequestHandler):
    def log_message(self,*a):pass
    def do_POST(self):
        form=urllib.parse.parse_qs(self.rfile.read(int(self.headers['content-length'])).decode())
        ok=form==dict(user=[login_user],pw=[login_pass])
        events.append('login' if ok else 'incorrect')
        self.send_response(200);self.send_header('Content-type','text/html');self.end_headers()
        self.wfile.write(b'<title>Welcome</title><h1>Signed in</h1>' if ok else b'Wrong details')
    def do_GET(self):
        self.send_response(200);self.send_header('Content-type','text/html');self.end_headers()
        if wires:
            self.wfile.write(f'<h1>Local shop</h1><p>The order number is {code}.</p>'.encode())
            return
        if account:
            events.append(self.path)
            self.wfile.write({
              '/login':b'<form method=post action=/session><label>Username<input id=u name=user autocomplete=username></label><label>Password<input type=password name=pw id=p></label><button>Sign in</button></form>',
              '/logout':b'<button>Settings</button><button onclick="location.href=&quot;/signed-out&quot;">Sign out</button>',
              '/accept-cookies':b'<p>Cookies</p><button onclick="location.href=&quot;/optional&quot;">Accept all</button><button onclick="location.href=&quot;/essential&quot;">Reject optional</button>'
            }.get(self.path,b'<h1>Done</h1>'))
            return
        self.wfile.write(b'''<title>Stationery</title><h1>Review order</h1>
          <button onclick="chosen='saved'">Save for later</button>
          <button onclick="chosen='basket'">Add to basket</button>
          <label>Billing city<input id=inv></label>
          <label for=dst>Delivery city</label><input id=dst>
          <label for=note>Gift message</label><textarea id=note></textarea>
          <label for=ship>Shipping</label><select id=ship><option value=slow>Standard</option><option value=fast>Next day</option></select>
          <label><input id=gift type=checkbox>Gift wrap</label>
          <label><input id=sub type=checkbox checked>Subscribe to news</label>
          <button onclick="chosen='discard'">Discard</button>
          <button aria-label="Review total" onclick="chosen='review'">$</button>
          <script>window.chosen='none'</script>''')
cases=[
 ('/click the add to basket button','chosen','basket'),
 ('/click review total','chosen','review'),
 ('/click the button to save for later','chosen','saved'),
 ('/fill the delivery city with Kyoto','dst.value','Kyoto'),
 ('/fill the billing city with Paris','inv.value','Paris'),
 ('/fill the gift message with "Enjoy the book"','note.value','Enjoy the book'),
 ('/select Next day for Shipping','ship.value','fast'),
 ('/check the gift wrap box','gift.checked',True),
 ('/check uncheck Subscribe to news','sub.checked',False),
]
with tempfile.TemporaryDirectory() as d, ThreadingHTTPServer(('127.0.0.1',0),Demo) as site:
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
    thread=threading.Thread(target=site.serve_forever);thread.start()
    base='http://127.0.0.1:'+str(port)
    with open(Path(d)/'server.log','wb') as log:
        proc=subprocess.Popen([server_path,'--host','127.0.0.1','--port',str(port),'-m',model,
            '-a','local','-t','6','-c','4096','-np','1','--no-webui','--jinja','--seed','127',
            '--temp','0','--chat-template-kwargs','{"enable_thinking":false}','--reasoning-budget','0'],
            env={'HOME':d,'LD_LIBRARY_PATH':str(server_path.parent),'PATH':'/usr/bin:/bin'},cwd=d,stdout=log,stderr=log)
        try:
            opener=build_opener(ProxyHandler({}))
            for _ in range(120):
                if proc.poll() is not None:raise AssertionError((Path(d)/'server.log').read_text()[-500:])
                try:
                    if opener.open(base+'/health',timeout=.5).status==200:break
                except OSError:time.sleep(.4)
            else:raise TimeoutError('model startup')
            score=0
            if wires:
                for name in ['openai','anthropic','compatible']:
                    for stream in ['--stream','--no-stream']:
                        start=time.monotonic()
                        r=subprocess.run([binary,'agent','--provider',name,'--base-url',base+'/v1',
                            '--model','local','--max-steps','4','--allow-private-networks',
                            '--tools','goto,markdown',stream,'--trace','--url',f'http://127.0.0.1:{site.server_port}/',
                            '--task','Use markdown to read the already open page, then answer with the order number only.'],
                            cwd=d,env={'HOME':d},timeout=90,capture_output=True,text=True)
                        ok=r.returncode==0 and code in r.stdout and '"tool":"markdown"' in r.stderr
                        score+=ok
                        print('pass' if ok else 'FAIL',name,stream,round(time.monotonic()-start,2),r.stdout[:90],r.stderr[-280:],flush=True)
                print(f'{score}/6')
                sys.exit(0 if score==6 else 1)
            if account:
                root=f'http://127.0.0.1:{site.server_port}'
                for command,want in [('/login','login'),('/logout','/signed-out'),('/accept-cookies','/essential')]:
                    events.clear();start=time.monotonic()
                    r=subprocess.run([binary,'agent','--provider','llama.cpp','--base-url',base+'/v1',
                        '--model','local','--max-steps','7','--allow-private-networks','--allow-origin',root,
                        '--tools','forms,elements,click,fill,extract','--secret','SHOP_USERNAME='+root,'--secret','SHOP_PASSWORD='+root,
                        '--url',root+command,'--task',command,'--trace'],cwd=d,env={'HOME':d,'SHOP_USERNAME':login_user,'SHOP_PASSWORD':login_pass},
                        timeout=120,capture_output=True,text=True)
                    assert all(value not in r.stdout+r.stderr for value in (login_user,login_pass))
                    ok=r.returncode==0 and events.count(want)==1
                    score+=ok
                    print('pass' if ok else 'FAIL',command,events,round(time.monotonic()-start,2),r.stdout[:90],r.stderr[-460:],flush=True)
                print(f'{score}/3')
                sys.exit(0 if score==3 else 1)
            for task,expression,want in cases:
                start=time.monotonic()
                # Run probe in same session, even on a failed command.
                expr=expression if expression=='chosen' else 'document.getElementById("'+expression.split('.')[0]+'").'+expression.split('.')[1]
                p=subprocess.run([binary,'agent','--provider','llama.cpp','--base-url',base+'/v1',
                     '--model','local','--max-steps','4','--allow-private-networks',
                     '--url',f'http://127.0.0.1:{site.server_port}/'],input=task+'\n!JSON.stringify('+expr+')\n/quit\n',
                     cwd=d,env={'HOME':d},timeout=90,capture_output=True,text=True)
                try:got=json.loads(json.loads(p.stdout.splitlines()[-1]))
                except Exception:got=None
                passed=got==want and p.returncode==0
                print('pass' if passed else 'FAIL',task,repr(got),round(time.monotonic()-start,2),p.stderr.strip()[-180:],flush=True)
                score+=passed
            print(f'{score}/{len(cases)}')
        finally:
            proc.terminate()
            try:proc.wait(timeout=6)
            except subprocess.TimeoutExpired:proc.kill();proc.wait()
            site.shutdown();thread.join()
