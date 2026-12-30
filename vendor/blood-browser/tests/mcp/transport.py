#!/usr/bin/env python3
"""Exercise real Streamable HTTP clients and isolation on an ephemeral port."""
import contextlib, http.client, json, os, re, subprocess, sys, time
from pathlib import Path

BIN=str(Path(sys.argv[1]).resolve())
@contextlib.contextmanager
def server():
    env=dict(os.environ,BLOOD_BROWSER_TOKEN="fixture-token")
    p=subprocess.Popen([BIN,"serve","--mcp","--port","0"],stdout=subprocess.PIPE,stderr=subprocess.PIPE,env=env)
    try:
        banner=p.stderr.readline().decode()
        match=re.search(r"127\.0\.0\.1:(\d+)/mcp",banner)
        assert match,banner
        yield int(match[1])
    finally:
        p.terminate()
        out,err=p.communicate(timeout=6)
        assert p.returncode==0 and not out and b'fixture-token' not in err,(p.returncode,err[:200])

def run(port):
    default={'Authorization':'Bearer fixture-token','Accept':'application/json, text/event-stream','Content-Type':'application/json'}
    def send(data,method='POST',**extra):
        c=http.client.HTTPConnection('127.0.0.1',port,timeout=8)
        c.request(method,'/mcp',json.dumps(data),headers={**default,**extra})
        r=c.getresponse()
        text=r.read().decode()
        c.close()
        return r.status,text,r.headers
    def rpc(method,params=None):
        return dict(jsonrpc="2.0",id=7,method=method,params=params or {})
    init=rpc("initialize",dict(protocolVersion="2025-11-25",capabilities={},clientInfo=dict(name='http',version='1')))
    assert send(init,Authorization="Bearer invalid")[0]==401
    assert send(init,Origin="https://attacker.invalid")[0]==403
    assert send(init,Accept="text/plain")[0]==406
    assert send({},"GET")[0]==405
    assert send(init,Accept="application/jsonp, text/event-stream")[0]==406
    raw=http.client.HTTPConnection('127.0.0.1',port,timeout=5)
    raw.request('GET','/json/version',headers=default)
    assert raw.getresponse().status==404
    raw.close()
    raw=http.client.HTTPConnection('127.0.0.1',port,timeout=5)
    raw.request('POST','/mcp?token=fixture-token',json.dumps(init),headers={**default,'Authorization':''})
    assert raw.getresponse().status==401
    raw.close()
    def new():
        status,body,h=send(init)
        assert status==200 and json.loads(body)["result"]["protocolVersion"]=="2025-11-25",(status,body)
        key={"Mcp-Session-Id":h["Mcp-Session-Id"],"MCP-Protocol-Version":"2025-11-25"}
        assert send(dict(jsonrpc="2.0",method="notifications/initialized"),**key)[0]==202
        return key
    a,b=new(),new()
    assert a!=b
    def ev(key,expr):
        r=send(rpc("tools/call",dict(name="evaluate",arguments={"expression":expr})),**key)
        assert r[0]==200,r
        return json.loads(r[1])["result"]["content"][0]["text"]
    assert '1123' in ev(a,"globalThis.x=1123")
    assert 'undefined' in ev(b,"typeof x")
    assert '1123' in ev(a,"x")
    tok={'progressToken':'p'}
    status,body,headers=send(rpc("tools/call",dict(name="wait",arguments={"ms":15},_meta=tok)),**a)
    assert status==200 and headers['Content-Type']=='text/event-stream'
    events=[json.loads(line[5:]) for line in body.splitlines() if line.startswith("data:")]
    assert [v['params']['progress'] for v in events[:2]]==[0,2] and events[-1]['id']==7
    # Streamable HTTP cancels by disconnect, not by opening a second
    # stream with notifications/cancelled. The old response must not be
    # written to the next peer that reuses the connection slot.
    c=http.client.HTTPConnection('127.0.0.1',port,timeout=4)
    request=rpc("tools/call",dict(name="wait",arguments={"ms":30000},_meta=tok))
    c.request('POST','/mcp',json.dumps(request),headers={**default,**a})
    response=c.getresponse()
    assert response.status==200 and response.readline().startswith(b'event:')
    response.close()
    c.close()
    time.sleep(.15)
    assert '1123' in ev(a,"x")
    bad=send(rpc('tools/call',dict(name='goto',arguments={'url':f'http://127.0.0.1:{port}/private','timeoutMs':1500})),**a)
    assert json.loads(bad[1])['result']['isError'],bad
    assert send({},"DELETE",**a)[0]==204
    assert send(rpc('tools/list'),**a)[0]==404
    assert 'undefined' in ev(b,"typeof x")
    assert send({},"DELETE",**b)[0]==204
    version='2026-07-28'
    modern={"Mcp-Method":"server/discover","MCP-Protocol-Version":version}
    params={"_meta":{"io.modelcontextprotocol/protocolVersion":version,"io.modelcontextprotocol/clientCapabilities":{}}}
    assert send(rpc("server/discover",params),**modern)[0]==200
    status,body,_=send(rpc("tools/list",params),**modern)
    assert status==400 and json.loads(body)['error']['code']==-32020
    head={**modern,'Mcp-Method':'tools/call'}
    body=rpc("tools/call",dict(name='tabs',arguments={},**params))
    assert send(body,**head)[0]==400
    assert send(body,**head,**{'Mcp-Name':'tree'})[0]==400
    assert send(body,**head,**{'Mcp-Name':'=?base64?dGFicw==?='})[0]==200
    chunks=http.client.HTTPConnection('127.0.0.1',port,timeout=4)
    body=json.dumps(rpc("server/discover",params)).encode()
    chunks.request('POST','/mcp',[body[:30],body[30:]],headers={**default,**modern},encode_chunked=True)
    response=chunks.getresponse()
    assert response.status==200 and json.load(response)['result']['resultType']=='complete'
    chunks.close()
    unsupported="2099-01-01"
    params['_meta']['io.modelcontextprotocol/protocolVersion']=unsupported
    status,body,_=send(rpc("server/discover",params),**{**modern,'MCP-Protocol-Version':unsupported})
    assert status==400 and json.loads(body)['error']['code']==-32022
    print('HTTP metadata, chunked input, cancellation, deletion and isolation passed',flush=True)
    subprocess.run(["node",str(Path(__file__).with_name('client.mjs')),BIN,f'http://127.0.0.1:{port}/mcp'],check=True,timeout=30)
if __name__=="__main__":
    with server() as port:
        run(port)
