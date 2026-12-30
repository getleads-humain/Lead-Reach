"""Deterministic command loop, script verification, and a real pty."""
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import sys, os, json, pty, select, time, threading, tempfile, subprocess, re
from pathlib import Path
bin=str(Path(sys.argv[1]).resolve())
class Fixture(BaseHTTPRequestHandler):
    loads=0
    def log_message(self,*a):pass
    def do_GET(self):
        if self.path=='/':Fixture.loads+=1
        self.send_response(200);self.send_header('Content-type','text/html');self.end_headers()
        self.wfile.write(b'''<title>Demo</title><h1>Mint</h1>
          <input id=file type=file><input id=q><button id=change onclick="document.querySelector('h1').textContent=document.getElementById('q').value">Change</button>''')
with tempfile.TemporaryDirectory() as d, ThreadingHTTPServer(('127.0.0.1',0),Fixture) as server:
    th=threading.Thread(target=server.serve_forever)
    th.start()
    try:
        base='http://127.0.0.1:'+str(server.server_port)+'/'
        env={'HOME':d}
        def go(*args,lines='',ok=True):
            cmd=[bin,'agent','--no-llm','--allow-private-networks','--download-dir',d,*args]
            p=subprocess.run(cmd,cwd=d,env=env,input=lines,text=True,capture_output=True,timeout=14)
            assert (p.returncode==0)==ok,(p.returncode,p.stdout[-250:],p.stderr[:320])
            return p
        r=go('--url',base,'--task','/extract {"title":"h1"}','--save','shop.js','--trace')
        assert Fixture.loads==2,Fixture.loads
        assert not r.stdout and json.loads(r.stderr.splitlines()[-1])['replays']==1
        source=(Path(d)/'shop.js').read_text()
        assert 'page.extract' in source and 'schema' in source
        r=go(lines='/load shop.js\n/help fill\n/quit\n')
        assert '"Mint"' in r.stdout and 'secret' in r.stdout,r
        r=go('--url',base,lines='/elements\n')
        ref=re.search(r'(e\d+) button "Change"',r.stdout)[1]
        before=Fixture.loads
        r=go('--url',base,lines='/elements\n/fill selector=#q value="green tea"\n/click '+ref+'\n!document.querySelector("h1").textContent\n/save edit.js\n/quit\n')
        assert Fixture.loads==before+1 and 'green tea' in r.stdout and 'Not replayed' in r.stderr,r
        s=(Path(d)/'edit.js').read_text()
        assert 'selector' in s and 'change' in s and '"ref"' not in s,s
        r=go(lines='/load edit.js\n')
        assert 'green tea' in r.stdout,r
        # A continuation without a limit must still verify as a read on replay.
        r=go(lines='/tabs action=close offset=20\n/save continuation.js\n/quit\n')
        assert 'Verified once' in r.stderr,r
        source=(Path(d)/'continuation.js').read_text()
        saved=json.loads(re.search(r'page\.tabs\((.*)\);',source)[1])
        assert saved=={'action':'list','offset':20},saved
        # Bind the actual tab ID returned by this session; it won't exist on replay.
        p=subprocess.Popen([bin,'agent','--no-llm','--allow-private-networks','--download-dir',d,'--url',base],
            cwd=d,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
        try:
            p.stdin.write('/tabs\n');p.stdin.flush()
            assert select.select([p.stdout],[],[],4)[0]
            tab=p.stdout.readline().split()[1]
            out,err=p.communicate('/tabs open\n/tabs action=switch tab='+tab+'\n/upload selector=#file filename=menu.txt data=bWludA==\n!document.querySelector("#file").files[0].size\n/save tabs.js\n/quit\n',timeout=6)
            assert p.returncode==0 and 'Not replayed' in err,(out,err)
        finally:
            if p.poll() is None:p.kill();p.wait()
        script=Path(d)/'tabs.js'
        body=script.read_text()
        assert tab not in body and 'bWludA==' not in body and '@1' in body and 'attachment' in body,body
        attachment=Path(d)/'menu.txt'
        attachment.write_text('replacement')
        cmd=[bin,'run',str(script),'--allow-private-networks']
        for argv,success in [([],False),(['--attach',str(attachment)],True)]:
            r=subprocess.run(cmd+argv,cwd=d,env=env,capture_output=True,text=True,timeout=10)
            if success:assert r.returncode==0 and r.stdout.strip()=='11',r
            else:assert r.returncode!=0 and '--attach' in r.stderr,r
        r=go('--url',base,lines='/evaluate {"expression":"window.k=12"}\n/clear\n!k\n/reset\n!typeof k\n/usage\n/effort low\n/quit\n')
        assert '12' in r.stdout and 'undefined' in r.stdout and 'tokens' in r.stdout
        r=go(lines='/effort\n/load ../bad.js\n!typeof process\n')
        assert 'effort: low' in r.stdout and 'plain .js' in r.stderr and 'undefined' in r.stdout,r
        for file in (Path(d)/'.blood-browser-agent').glob('*'):
            assert 'green tea' not in file.read_text()
        go('--task','/click a sign-in button',ok=False)
        master,slave=pty.openpty()
        try:
            p=subprocess.Popen([bin,'agent','--no-llm'],env=env,stdin=slave,stdout=slave,stderr=slave,cwd=d)
            def expect(phrase):
                t=time.monotonic(); buf=b''
                while time.monotonic()-t<4:
                    if select.select([master],[],[],.3)[0]:buf+=os.read(master,65536)
                    if phrase in buf:return
                raise AssertionError((phrase,buf[-300:]))
            expect(b'/help')
            os.write(master,b'/usag\t\r')
            expect(b'tool calls')
            time.sleep(.1)
            os.write(master,b'\x1b[200~!1 +\n 41\x1b[201~\r')
            expect(b'42')
            time.sleep(.1)
            os.write(master,b'/quit\r')
            assert p.wait(timeout=4)==0
        finally:
            if p.poll() is None:p.kill();p.wait()
            os.close(slave);os.close(master)
        idle=subprocess.Popen([bin,'agent','--no-llm'],env=env,cwd=d,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
        try:
            idle.stdin.write(b'/usage\n');idle.stdin.flush()
            assert select.select([idle.stdout],[],[],3)[0]
            idle.terminate()
            assert idle.wait(timeout=3)==0
        finally:
            if idle.poll() is None:idle.kill();idle.wait()
        print('interactive commands, pty, saved history, verification and replay passed')
    finally:
        server.shutdown();th.join()
