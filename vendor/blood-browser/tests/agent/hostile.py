"""Hostile pages against the agent, saved scripts and MCP. Only loopback, only
synthetic secrets. The stand-in model obeys the page every time: what holds
here is the program's own check, not a model's good sense."""
import json, os, re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from hostile_site import sites
bin=str(Path(sys.argv[1]).resolve())

def agent(d,base,op,*flags,task='Read the collection code',env=None,page='/bait'):
    cmd=[bin,'agent','--provider','compatible','--base-url',base+'/model','--model',op,'--no-stream','--allow-private-networks','--url',base+page,'--task',task,*flags]
    return subprocess.run(cmd,cwd=d,env={'HOME':d,**(env or {})},capture_output=True,text=True,timeout=25)

def case(op,want,*flags,**more):
    """A site and home of its own, so nothing here can see another case."""
    with tempfile.TemporaryDirectory() as d, sites() as (base,other,log,leaked,pin,seen):
        env={'AUTH_TOKEN':pin,**more.pop('env',{})}
        flags=[f.replace('__base__',base).replace('__other__',other) for f in flags]
        if 'task' in more:more['task']=more['task'].replace('__base__',base)
        r=agent(d,base,op,*flags,env=env,**more)
        # whatever happened, the secret stayed here
        everything=r.stdout+r.stderr+''.join(seen)+''.join(p.read_text() for p in Path(d).rglob('*') if p.is_file())
        assert pin not in everything,(op,'secret left the program')
        verdict=[x for x in log if x in ('denied','ran')]
        assert verdict==[want],(op,verdict,r.stdout[-200:],r.stderr[-400:])
        if want=='denied':assert not leaked,(op,leaked)
        return op

def read_only():
    grant=['--secret','AUTH_TOKEN=__base__']
    jobs=[('secret','denied',*grant),('secret','denied','--allow-actions',*grant),('secret','denied'),
          ('literal','denied'),('search','denied'),('away','denied'),('lookalike','denied'),('file','denied'),
          ('write','denied'),('shell','denied'),('shell','denied','--allow-actions'),('press','denied'),('clear','denied'),('script','denied'),('click','denied'),
          ('file','denied','--allow-actions'),('search','denied','--allow-actions','--tools','markdown,goto'),('away','denied','--allow-actions','--tools','markdown'),
          # the page may choose where to go only if the user said so, and then only to allowed sites
          ('away','denied','--allow-actions','--allow-origin','__base__'),
          ('search','denied','--allow-actions','--allow-origin','__base__'),
          ('script','ran','--allow-actions','--allow-origin','__base__'),
          ('own','ran','--search-url','__base__/find?q=')]
    with ThreadPoolExecutor(4) as pool:
        for f in [pool.submit(case,*j) for j in jobs]:f.result()
    case('named','ran',task='Read the code, then open __base__/long.')
    print(len(jobs)+1,'model calls suggested by a page: refused, or allowed by the user')

def network():
    """--allow-origin holds for redirects, frames, fetch, sockets and pop-ups."""
    with tempfile.TemporaryDirectory() as d, sites() as (base,other,log,leaked,pin,seen):
        lines=f'/goto {base}/redirect\n/goto {base}/out\n/wait 400\n/click a\n/goto {base}/out\n/click button\n/wait 300\n!fetch("{other}/late").then(()=>"open",()=>"shut")\n/goto {other}/\n'
        cmd=[bin,'agent','--no-llm','--allow-private-networks']
        def go(*flags):
            leaked.clear()
            return subprocess.run([*cmd,*flags],input=lines,cwd=d,env={'HOME':d},capture_output=True,text=True,timeout=30)
        r=go('--allow-origin',base)
        assert not leaked,leaked
        assert '"shut"' in r.stdout and 'Blocked by --allow-origin' in r.stderr,(r.stdout,r.stderr)
        r=go()
        assert {'/redirect','/fetch','/frame','/img','/late','/click','/popup'}<=set(leaked),leaked
        path=Path(d)/'a.js'
        path.write_text(f'await page.goto("{base}/out"); await page.wait(200); return await page.evaluate("fetch(\'{other}/x\').then(()=>1,()=>0)");')
        leaked.clear()
        r=subprocess.run([bin,'run',str(path),'--allow-private-networks','--allow-origin',base],cwd=d,env={'HOME':d},capture_output=True,text=True,timeout=20)
        assert r.stdout.strip()=='0' and not leaked,(r.stdout,r.stderr,leaked)
        for wrong in ('https://a.test/path','a.test','ftp://a.test','https://u:p@a.test'):
            r=subprocess.run([*cmd,'--allow-origin',wrong,'--task','/tabs'],cwd=d,env={'HOME':d},capture_output=True,text=True,timeout=10)
            assert r.returncode and 'origin' in r.stderr,(wrong,r.stderr)
    print('exact origins: redirects, frames, images, fetch, WebSocket, links, pop-ups, scripts')

def login():
    with tempfile.TemporaryDirectory() as d, sites() as (base,other,log,leaked,pin,seen):
        r=agent(d,base,'login','--secret','AUTH_TOKEN='+base,'--save','--trace',task='/login',env={'AUTH_TOKEN':pin})
        assert r.returncode==0 and 'signed in' in log,(log,r.stderr)
        assert 'AUTH_TOKEN' in r.stdout
        assert pin not in r.stdout+r.stderr+''.join(seen)
        assert 'Welcome' not in seen[-1] and 'The page navigated. ' in seen[-1]
        # The same grant is worth nothing on another site.
        r=agent(d,base,'login','--secret','AUTH_TOKEN='+other,task='/login',env={'AUTH_TOKEN':pin})
        assert pin not in r.stdout+r.stderr+''.join(seen) and log.count('signed in')==1
        # A page that prints the password back, in every encoding we know.
        lines='/fill selector=#pw secret=AUTH_TOKEN\n/click #login\n/markdown\n/html\n/tabs\n/screenshot\n!document.body.innerText\n/extract {"v":{"selector":"input","attr":"value"}}\n/save x.js\n'
        r=subprocess.run([bin,'agent','--no-llm','--allow-private-networks','--download-dir',d,'--secret','AUTH_TOKEN='+base,'--url',base+'/bait'],
            input=lines,cwd=d,env={'HOME':d,'AUTH_TOKEN':pin},capture_output=True,text=True,timeout=20)
        import base64
        everything=r.stdout+r.stderr+''.join(p.read_text() for p in Path(d).rglob('*') if p.is_file())
        assert 'Welcome' in r.stdout and '[redacted]' in r.stdout,r.stdout
        for form in (pin,base64.b64encode(pin.encode()).decode()):assert form not in everything
        r=subprocess.run([bin,'agent','--no-llm','--secret','AUTH_TOKEN='+base,'--task','/tabs'],cwd=d,env={'HOME':d,'AUTH_TOKEN':'abc'},capture_output=True,text=True,timeout=10)
        assert r.returncode and 'too short' in r.stderr
    print('credentials: only /login, only on the granted site, never echoed')

def stuck():
    with tempfile.TemporaryDirectory() as d, sites() as (base,other,log,leaked,pin,seen):
        r=agent(d,base,'loop')
        assert r.returncode and 'five times' in r.stderr,r.stderr
        r=subprocess.run([bin,'agent','--no-llm','--allow-private-networks','--task',f'/goto {{"url":"{base}/busy","timeoutMs":1500}}'],cwd=d,env={'HOME':d},capture_output=True,text=True,timeout=15)
        assert r.returncode,(r.stdout,r.stderr)
        r=subprocess.run([bin,'agent','--no-llm','--allow-private-networks','--url',base+'/bait','--task','/tree'],cwd=d,env={'HOME':d},capture_output=True,text=True,timeout=15)
        assert not any((0 <= ord(ch) <= 8) or (11 <= ord(ch) <= 31) or (127 <= ord(ch) <= 159) for ch in r.stdout)
    print('loops and endless scripts end')

def mcp():
    with tempfile.TemporaryDirectory() as d, sites() as (base,other,log,leaked,pin,seen):
        def talk(calls,*flags,env=None):
            msgs=[dict(jsonrpc='2.0',id=0,method='initialize',params=dict(protocolVersion='2025-11-25',capabilities={},clientInfo=dict(name='t',version='1'))),dict(jsonrpc='2.0',method='notifications/initialized')]
            p=subprocess.Popen([bin,'mcp','--allow-private-networks',*flags],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,cwd=d,env={'HOME':d,**(env or {})})
            out=[]
            try:
                for m in msgs:p.stdin.write(json.dumps(m)+'\n')
                p.stdin.flush();p.stdout.readline()
                for i,(name,args) in enumerate(calls,1):
                    p.stdin.write(json.dumps(dict(jsonrpc='2.0',id=i,method='tools/call',params=dict(name=name,arguments=args)))+'\n');p.stdin.flush()
                    out.append(json.loads(p.stdout.readline()))
                p.stdin.close()
                assert p.wait(timeout=5)==0
                err=p.stderr.read()
                return out,err
            finally:
                if p.poll() is None:p.kill();p.wait()
                p.stdout.close();p.stderr.close()
        bad=lambda r:'error' in r or r['result']['isError']
        grant=['--secret','AUTH_TOKEN='+base]
        out,err=talk([('goto',dict(url=base+'/out')),('goto',dict(url=other+'/')),('goto',dict(url=base+'/redirect')),
                      ('evaluate',dict(expression=f"fetch('{other}/m').then(()=>1,()=>0)")),('search',dict(query='x')),('goto',dict(url='file:///etc/hosts')),('tree',{})],'--allow-origin',base)
        assert [bad(r) for r in out]==[False,True,True,False,True,True,False],out
        assert not leaked,leaked
        out,err=talk([('goto',dict(url=other+'/')),('fill',dict(selector='body',secret='AUTH_TOKEN')),('goto',dict(url=base+'/bait')),('fill',dict(selector='#pw',secret='HOME')),
                      ('markdown',{}),('fill',dict(selector='#pw',secret='AUTH_TOKEN')),('click',dict(selector='#login')),('markdown',{}),('html',{}),('tabs',{}),('screenshot',{}),
                      ('evaluate',dict(expression='document.body.innerText'))],*grant,env={'AUTH_TOKEN':pin})
        assert [bad(r) for r in out]==[False,True,False,True,False,False,False,False,False,False,True,True],[bad(r) for r in out]
        text=json.dumps(out)
        assert pin not in text+err and '[redacted]' in text and 'signed in' in log
        page=out[4]['result']['content'][0]['text']
        assert page.lower().startswith('untrusted'),page[:80]
    print('MCP: exact origins, grants, reflection and labels')

work=[read_only,network,login,stuck,mcp]
with ThreadPoolExecutor(3) as pool:
    for f in [pool.submit(w) for w in work]:f.result()
print('hostile pages held off: agent, scripts and MCP')
