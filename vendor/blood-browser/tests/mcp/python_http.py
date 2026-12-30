"""The Python SDK's Streamable HTTP client (two protocol eras)."""
import asyncio, json, re
import mcp
from mcp.client.oauth import BearerAuth
from transport import server

async def run(port,mode):
    async with mcp.Client(f'http://127.0.0.1:{port}/mcp',auth=BearerAuth('fixture-token'),
                          mode=mode,read_timeout_seconds=6) as c:
        assert len((await c.list_tools()).tools)==24
        events=[]
        async def progress(done,total,message):
            events.append((done,total))
        v=await c.call_tool('evaluate',{'expression':'window.counter=41'},progress_callback=progress)
        assert not v.is_error and v.content[0].text.endswith('41')
        assert events==[(0,2),(2,2)],events
        handle={}
        if mode!='legacy':
            handle['browser']=re.search(r'browser=([0-9A-F]+)',v.content[0].text)[1]
            other=await c.call_tool('evaluate',{'expression':'typeof counter'})
            assert 'undefined' in other.content[0].text
        again=await c.call_tool('evaluate',{'expression':'counter+1',**handle})
        assert again.content[0].text.endswith('42')
        print('Python HTTP, progress and isolation:',c.protocol_version)
with server() as port:
    for mode in ('legacy','2026-07-28'):
        asyncio.run(run(port,mode))
