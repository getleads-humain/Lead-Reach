"""Black-box protocol boundaries. Run with a timeout."""
import json, os, sys, subprocess, select, time
from pathlib import Path
bin=str(Path(sys.argv[1]).resolve())
p=subprocess.Popen([bin,'mcp','--tools','tabs,wait,evaluate'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,bufsize=0)
def write(req):
    left=memoryview(json.dumps(req).encode()+b'\n')
    while left:left=left[p.stdin.write(left):]
def send(method,id=None,**params):
    req=dict(jsonrpc='2.0',method=method,params=params)
    if id is not None:req['id']=id
    write(req)
def read():
    assert select.select([p.stdout],[],[],4)[0],'No response'
    return json.loads(p.stdout.readline())
def call(id,name,**args):
    send('tools/call',id,name=name,arguments=args)
    r=read()
    assert r['id']==id,r
    return r
try:
    p.stdin.write(b'{\n')
    assert read()['error']['code']==-32700
    send('initialize',0,protocolVersion='2025-11-25',capabilities={},clientInfo={'name':'test','version':'1'})
    assert read()['result']['protocolVersion']=='2025-11-25'
    send('notifications/initialized')
    send('tools/list','a"b')
    r=read()
    assert r['id']=='a"b' and sorted(t['name'] for t in r['result']['tools'])==['evaluate','tabs','wait']
    assert call(1,'goto',url='https://invalid.test/')['error']['code']==-32602
    assert call(2,'wait',ms=-1)['result']['isError']
    assert call(3,'evaluate',expression='typeof process')["result"]["content"][0]["text"].endswith('"undefined"')
    send('tools/call',4,name='wait',arguments={'ms':50},_meta={'progressToken':'p'})
    events=[read() for _ in range(3)]
    assert [v['params']['progress'] for v in events[:2]]==[0,2] and events[2]['id']==4
    assert "33" in call(7,'evaluate',expression="new Promise(r=>setTimeout(()=>r(33),40))")['result']['content'][0]['text']
    assert 'reject data' in call(8,'evaluate',expression="Promise.reject(new Error('reject data'))")['result']['content'][0]['text']
    assert call(9,'evaluate',expression='new Promise(()=>{})',timeoutMs=50)['result']['isError']
    assert '88' in call(10,'evaluate',expression='window.survives=88')['result']['content'][0]['text']
    send('tools/call','q',name='wait',arguments={'ms':30000},_meta={'progressToken':0})
    assert read()['params']['progressToken']==0
    start=time.monotonic()
    send('notifications/cancelled',requestId='q')
    assert '88' in call(5,'evaluate',expression='survives')['result']['content'][0]['text']
    assert time.monotonic()-start<2
    send('ping',6)
    assert read()=={'jsonrpc':'2.0','id':6,'result':{}}
    # Over the limit: an error with the request's id, wherever it is written, and the tab stays.
    huge={'name':'evaluate','arguments':{'expression':'"id":1,','pad':'x'*3_000_000}}
    for req in (dict(jsonrpc='2.0',id=11,method='tools/call',params=huge),dict(method='tools/call',params=huge,jsonrpc='2.0',id='last')):
        write(req)
        r=read()
        assert r['id']==req['id'] and r['error']['code']==-32600,r
    assert '88' in call(12,'evaluate',expression='survives')['result']['content'][0]['text']
    p.stdin.close()
    assert p.wait(timeout=4)==0
    assert not p.stdout.read()
    print('stdio framing, filtering, progress, cancellation, size limit and exit passed')
finally:
    if p.poll() is None:p.kill(); p.wait()
    assert not p.stderr.read()
