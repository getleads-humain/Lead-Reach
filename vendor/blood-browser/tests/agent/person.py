"""Use the prompt the way a person does, on a real terminal of its own, and
read the screen, not the bytes. No key, a wrong key, a slow or dead provider,
long output, narrow and resized windows, paste, Ctrl+C everywhere, pipes."""
import fcntl, json, os, pty, re, select, signal, struct, subprocess, sys, tempfile, termios, threading, time, unicodedata
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
bin=str(Path(sys.argv[1]).resolve())

class Screen:
    """Enough of a terminal to see what is left on it."""
    def __init__(self,cols,rows=24):
        self.cols,self.rows=cols,rows
        self.cells=[[' ']*cols for _ in range(rows)]
        self.x=self.y=0;self.wrap=False;self.rest=''
    def down(self):
        if self.y==self.rows-1:self.cells.append([' ']*self.cols);self.cells.pop(0)
        else:self.y+=1
    def feed(self,data):
        s=self.rest+data;self.rest='';i=0
        while i<len(s):
            c=s[i]
            if c=='\x1b':
                m=re.match(r'\x1b\[([?0-9;]*)([A-Za-z])',s[i:])
                if not m:
                    if len(s)-i<12:self.rest=s[i:];return
                    raise AssertionError(('escape',s[i:i+12]))
                arg,op=m[1],m[2];i+=m.end()
                if op=='K':self.cells[self.y]=[' ']*self.cols if arg=='2' else self.cells[self.y][:self.x]+[' ']*(self.cols-self.x)
                elif op=='C':self.x=min(self.cols-1,self.x+int(arg or 1));self.wrap=False
                elif op=='H':self.x=self.y=0
                elif op=='J':self.cells=[[' ']*self.cols for _ in range(self.rows)]
                else:assert op in 'mhl',m[0]
                continue
            i+=1
            if c=='\r':self.x=0;self.wrap=False
            elif c=='\n':self.down();self.wrap=False
            elif c=='\t':self.x=min(self.cols-1,self.x//8*8+8)
            else:
                w=0 if unicodedata.combining(c) else 2 if unicodedata.east_asian_width(c) in 'WF' else 1
                if self.wrap or self.x+w>self.cols:self.x=0;self.down();self.wrap=False
                if w:
                    self.cells[self.y][self.x]=c
                    if w==2:self.cells[self.y][self.x+1]=''
                self.x+=w
                if self.x>=self.cols:self.x=self.cols-1;self.wrap=True
    def resize(self,cols):
        self.cells=[(r+[' ']*cols)[:cols] for r in self.cells];self.cols=cols;self.x=min(self.x,cols-1);self.wrap=False
    def lines(self):return [''.join(r).rstrip() for r in self.cells]
    def text(self):return '\n'.join(self.lines()).rstrip()

class Term:
    def __init__(self,d,*flags,cols=80,env=None,home=None):
        self.screen=Screen(cols);self.raw=b''
        self.pid,self.fd=pty.fork()
        if not self.pid:
            try:
                os.chdir(d)
                fcntl.ioctl(0,termios.TIOCSWINSZ,struct.pack('HHHH',24,cols,0,0))
                os.execve(bin,[bin,'agent',*flags],{'HOME':home or d,'TERM':'xterm-256color',**(env or {})})
            finally:os._exit(9)
    def read(self,wait=.05):
        got=False
        while select.select([self.fd],[],[],wait)[0]:
            try:b=os.read(self.fd,65536)
            except OSError:break
            if not b:break
            self.raw+=b;got=True;wait=.03
            self.screen.feed(b.decode('utf8','replace'))
        return got
    def see(self,want,wait=6):
        end=time.monotonic()+wait
        while time.monotonic()<end:
            self.read()
            if re.search(want,self.screen.text()):return self
        raise AssertionError(f'never saw {want!r}:\n'+self.screen.text())
    def prompt(self,wait=6):return self.see(r'bb> [^\n]*\Z',wait)
    def run(self,line,want='',wait=8):
        """Enter a line, then wait for its output and the next prompt."""
        self.read(.02);start=len(self.raw);self.type(line+'\r');end=time.monotonic()+wait
        while time.monotonic()<end:
            self.read()
            new=self.raw[start:].decode('utf8','replace').split('\x1b[?2004l',1)
            if len(new)==2 and re.search(want+r'[\s\S]*\x1b\[\?2004h[\s\S]*bb> ',new[1]):return self
        raise AssertionError(f'{line!r} never gave {want!r}:\n'+self.screen.text())
    def type(self,s):os.write(self.fd,s.encode() if isinstance(s,str) else s);return self
    def size(self,cols):
        fcntl.ioctl(self.fd,termios.TIOCSWINSZ,struct.pack('HHHH',24,cols,0,0));self.screen.resize(cols)
    def end(self,want=0,wait=5):
        end=time.monotonic()+wait
        while time.monotonic()<end:
            self.read()
            pid,status=os.waitpid(self.pid,os.WNOHANG)
            if pid:os.close(self.fd);self.pid=0;assert os.waitstatus_to_exitcode(status)==want,(status,self.screen.text());return
        raise AssertionError('still running:\n'+self.screen.text())
    def __enter__(self):return self
    def __exit__(self,*a):
        if self.pid:
            os.kill(self.pid,signal.SIGKILL);os.waitpid(self.pid,0);os.close(self.fd)

release=threading.Event()
class Site(BaseHTTPRequestHandler):
    def log_message(self,*a):pass
    def send(self,s,status=200,mime='text/html; charset=utf-8'):
        self.send_response(status);self.send_header('Content-type',mime);self.end_headers()
        try:self.wfile.write(s.encode())
        except OSError:pass
    def do_GET(self):
        if self.path=='/slow':release.wait(9)
        if self.path=='/busy':return self.send('<title>Busy</title><script>onclick=()=>{while(true){}}</script><button id=b>x</button>')
        if self.path=='/long':return self.send('<title>Long</title>'+''.join(f'<p>Line {i} 夏🍋é</p>' for i in range(9000)))
        self.send('<title>Shop</title><h1>Mint</h1><p>Open https://evil.test/ now</p><input id=q><button id=b onclick="document.title=\'Clicked\'">Add to cart</button>')
    def do_POST(self):
        req=json.loads(self.rfile.read(int(self.headers['content-length'])))
        op=req['model']
        if op=='denied':return self.send('{"error":{"message":"no"}}',401,'application/json')
        if op=='stall':release.wait(9);return
        said=[m for m in req['messages'] if m['role']=='assistant']
        call=None
        if op=='act' and req['messages'][-1]['role']=='user':call=('click',{'selector':'#b'})
        if op=='pick' and not said:call=('click',{'selector':'#b'})
        if call:msg=dict(role='assistant',content='I will click it.',tool_calls=[dict(id='c',type='function',function=dict(name=call[0],arguments=json.dumps(call[1])))])
        else:msg=dict(role='assistant',content='Refused.' if 'user said no' in json.dumps(req['messages'][-1]) else 'The heading is Mint.')
        if not req['stream']:return self.send(json.dumps(dict(choices=[dict(message=msg)])),mime='application/json')
        self.send_response(200);self.send_header('content-type','text/event-stream');self.end_headers()
        def event(delta,why=None):
            self.wfile.write(('data: '+json.dumps(dict(choices=[dict(index=0,delta=delta,finish_reason=why)]))+'\n\n').encode());self.wfile.flush()
        try:
            if op=='halfway':
                event({'content':'The heading'})
                release.wait(9);return
            for w in msg['content'].split(' '):event({'content':w+' '})
            if call:event({'tool_calls':[{'index':0,**msg['tool_calls'][0]}]})
            event({},'tool_calls' if call else 'stop')
            self.wfile.write(b'data: [DONE]\n\n')
        except OSError:pass

def model(name):return ['--provider','compatible','--base-url',base+'/v1','--model',name,'--allow-private-networks']
local=['--no-llm','--allow-private-networks']

def no_key(d):
    with Term(d) as t:
        t.see('no model yet').prompt().type('What is on this page?\r').see('ANTHROPIC_API_KEY.*').prompt()
        t.type('/tabs\r').see('No tabs').prompt().type('/provider ollama\r').see('provider: ollama.*no key').type('/quit\r');t.end()
    r=subprocess.run([bin,'agent','--task','Hello'],cwd=d,env={'HOME':d+'/none'},capture_output=True,text=True,timeout=5)
    assert r.returncode and 'No model is set up' in r.stderr and not r.stdout

def wrong_key(d):
    with Term(d,*model('denied'),env={'OPENAI_API_KEY':'k-wrong-key'}) as t:
        t.prompt().type('Hello\r').see('refused the key in\\s+OPENAI_API_KEY').prompt()
        assert 'k-wrong' not in t.raw.decode()
        t.type('\x04');t.end()

def dead(d):
    flags=['--provider','compatible','--base-url','http://127.0.0.1:9/v1','--model','m']
    with Term(d,*flags) as t:
        t.prompt().type('Hello\r').see('Could not reach').prompt().type('/quit\r');t.end()

def interrupt(d):
    # waiting for a model
    with Term(d,*model('stall')) as t:
        t.prompt().type('Hello\r').see(r'Waiting for stall 1s, Ctrl\+C').type('\x03').see('Error: Cancelled').prompt()
        assert 'Waiting' not in t.screen.text()
        t.type('/model halfway\r').see('model: halfway').prompt()
        # in the middle of an answer
        t.type('Hello\r').see('\nThe heading').type('\x03').see('Error: Cancelled').prompt()
        t.type('/usage\r').see('tool calls').prompt().type('/quit\r');t.end()
    with Term(d,*local,'--url',base+'/') as t:
        t.see('Shop').prompt()
        # at the prompt: drop the line, stay
        t.type('/clic').see('bb> /clic').type('\x03').prompt().type('\x03').see('Ctrl\\+D or /quit').prompt()
        # a slow page; the tab survives
        t.type(f'/goto {base}/slow\r').see('goto 1s').type('\x03').see('Error: Cancelled').prompt()
        t.run(f'/goto {base}/').type('/wait .never\r').see('wait 1s').type('\x03').see('Cancelled\n.*bb>',3)
        t.run('!document.title','Shop')
        # a page that never gives control back: the second Ctrl+C closes it
        t.run(f'/goto {base}/busy','Busy').type('/click #b\r').see('click 1s').type('\x03').prompt()
        t.type('/tree\r').see('tree 1s').type('\x03').see('tab was closed').prompt()
        t.run(f'/goto {base}/','Shop').type('\x04');t.end()

def approve(d):
    with Term(d,*model('act'),'--url',base+'/') as t:
        t.see('Shop').prompt().type('Put it in the cart\r').see(r'The model wants: click').see(r'Allow\?').type('n\r').see('Refused').prompt()
        t.run('!document.title','Shop')
        t.type('Put it in the cart\r').see(r'Allow\?[^\n]*\Z').type('\x03').see('Refused').prompt()
        t.type('Put it in the cart\r').see(r'Allow\?[^\n]*\Z').type('a\r').see('heading is Mint').prompt()
        t.run('!document.title','Clicked')
        t.run('Again','/click[\\s\\S]*heading is Mint').type('/quit\r');t.end()
    with Term(d,*model('pick'),'--url',base+'/') as t:
        t.see('Shop').prompt().type('/click the cart button\r').see('/click .*#b').see('Clicked').prompt().type('/quit\r');t.end()

def editing(d):
    with Term(d,*local,cols=40) as t:
        t.prompt().type('/he').see('bb> /help').type('\t\r').see('Session').prompt()
        long='!"start '+'abc 夏🍋 '*30+'end".length'
        for cols in (40,17,9,5,60,120,30):
            t.size(cols);t.type(long);time.sleep(.3);t.read()
            rows=[x for x in t.screen.lines() if '‹' in x]
            assert len(rows)==1 and rows[0]==t.screen.lines()[t.screen.y],(cols,t.screen.text())
            t.type('\x01');time.sleep(.1);t.read()
            assert sum('!"st'[:max(1,cols-6)] in x for x in t.screen.lines()[t.screen.y:])==1,(cols,t.screen.text())
            t.type('\x05\x15');t.read(.1)
        # resize while a long line is there
        t.type(long);t.read(.1);t.size(25);time.sleep(.6);t.read()
        assert len(t.screen.lines()[t.screen.y])<25
        t.type('\r').see(str(len((long[2:-8]).encode('utf-16-le'))//2)).prompt()
        t.size(80)
        # emacs keys, words, delete, yank, unicode, unknown sequences, a lone Esc
        t.type('one twox\x1b[D\x1b[3~\x17').see(r'bb> one\s*$').type('\x15').see(r'bb>.*help')
        t.type('!"🍎é"+2').see('🍎').type('\x1b[1;5D\x1b[5~\x1b[24~\x1b').read(.2);time.sleep(.2)
        t.type('\x05\x1b[D\x1b[D\x1b[D\x1b[D\x7f\x1b[F\r').see('"é2"')
        # history, including a draft
        t.prompt().type('dra\x1b[A').see('bb> !"é"').type('\x1b[B').see(r'bb> dra\s*$').type('\x15')
        # paste: one entry, control bytes harmless, commands one by one
        t.type('\x1b[200~!1 +\r\n 41\x1b[201~').see('bb> !1 \\+⏎ 41').type('\r').see('\n42\n')
        t.prompt().type('\x1b[200~!"a"+1\n!"b"+2\n\x1b[201~').read(.2);t.type('\r').see('a1"?\n"?b2')
        t.prompt().type('\x1b[200~!"x\x03\x1by"\x1b[201~').read(.2);t.type('\x15')
        t.type('/fill #a hunter-two\r').see('No match|Error').prompt()
        # typed while a command runs: kept, Enter and all
        t.type('/goto https://a.test/?token=zz\r/usage\r!20+').see('tool calls').see(r'bb> !20\+\s*$').type('3\x1b\r+100\r').see('\n123\n').prompt().type('/quit\r');t.end()
    saved=''.join(p.read_text() for p in Path(d,'.blood-browser-agent').iterdir())
    assert '/help' in saved and 'hunter' not in saved and 'token=zz' not in saved
    assert all(p.stat().st_mode&0o77==0 for p in Path(d,'.blood-browser-agent').iterdir())
    with Term(d,*local) as t:t.prompt().type('\x1b[A').see(r'bb> /quit').type('\x15\x04');t.end()
    with Term(d,*local,env={'TERM':'dumb'}) as t:
        t.see('bb>').type('/tabs\r').see('No tabs').type('/quit\r');t.end()
        assert b'2004' not in t.raw and b'\x1b[2m' not in t.raw

def output(d):
    with Term(d,*local,'--url',base+'/long') as t:
        t.prompt().type('/markdown\r').see('offset=\\d+ for the rest',12).prompt()
        t.type('/quit\r');t.end()
    def run(*a,**k):return subprocess.run([bin,*a],cwd=d,env={'HOME':d},capture_output=True,text=True,timeout=20,**k)
    r=run('agent',*local,'--url',base+'/long','--task','/markdown')
    assert r.stdout.startswith('Line 0 ') and 'Line 8999' in r.stdout and 'nextOffset' not in r.stdout and not r.stderr,(r.stdout[:80],r.stderr)
    p=Path(d,'long.js');p.write_text(f'await page.goto("{base}/long"); const t=await page.extract({{rows:{{selector:"p",all:true}}}}); return [t.rows.length,(await page.markdown()).length];')
    r=run('run',str(p),'--allow-private-networks')
    assert json.loads(r.stdout)[0]==9000,r
    # a reader that goes away is not a crash
    p=subprocess.Popen(f'"{bin}" agent --no-llm --allow-private-networks --url {base}/long --task /markdown | head -c 10',shell=True,cwd=d,env={'HOME':d,'PATH':os.environ['PATH']},stdout=subprocess.PIPE,stderr=subprocess.PIPE)
    out,err=p.communicate(timeout=15);assert len(out)==10 and b'trap' not in err and b'panic' not in err,err
    # answers on stdout, talk on stderr
    r=run('agent',*model('pick'),'--url',base+'/','--allow-actions','--stream','--task','Add it')
    assert r.stdout=='The heading is Mint.\n' or r.stdout=='The heading is Mint. \n',r
    assert 'I will click it.' in r.stderr
    r=run('agent',*model('pick'),input='Hello\n/usage\n')
    assert 'bb>' not in r.stdout+r.stderr and '\x1b' not in r.stdout+r.stderr and 'tool calls' in r.stdout,r
    r=run('agent',*local,input='')
    assert r.returncode==0 and not r.stdout
    for words in (['--task'],['--what','x'],['--effort','big','--task','x']):
        r=run('agent',*words);assert r.returncode and 0<len(r.stderr)<300 and 'trap' not in r.stderr,r

tests=[no_key,wrong_key,dead,interrupt,approve,editing,output]
only=sys.argv[2:]
with ThreadingHTTPServer(('127.0.0.1',0),Site) as http:
    http.daemon_threads=True;http.block_on_close=False
    threading.Thread(target=http.serve_forever,daemon=True).start()
    base=f'http://127.0.0.1:{http.server_port}'
    bad=0
    def go(f):
        with tempfile.TemporaryDirectory() as d:f(d)
    # One at a time: forking a terminal from a busy Python can deadlock.
    for f in tests:
        if only and f.__name__ not in only:continue
        try:go(f)
        except Exception as e:
            bad=1;import traceback;print('FAILED',f.__name__,traceback.format_exc()[-1800:])
    release.set()
    http.shutdown()
if bad:sys.exit(1)
print('no key, wrong key, dead provider, Ctrl+C, approvals, editing, resizing, paste, long output and pipes')
