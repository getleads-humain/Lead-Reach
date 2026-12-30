"""Run only with the MCP build. Fresh homes, no accounts or model calls."""
import argparse
import http.client
import json
import os
from pathlib import Path
import re
import secrets
import signal
import socket
import subprocess
import tempfile
import time
from contextlib import contextmanager

ROOT = Path(__file__).resolve().parents[2]
DOCS = ROOT / 'apps/web/content/docs'
parser = argparse.ArgumentParser()
parser.add_argument('--bin', type=Path, required=True)
parser.add_argument('--modules', type=Path, default=ROOT / 'tests/mcp/node_modules')
part = parser.add_mutually_exclusive_group()
part.add_argument('--clients-only', action='store_true')
part.add_argument('--server-only', action='store_true')
args = parser.parse_args()


def examples(page, languages):
    source = (DOCS / (page + '.mdx')).read_text()
    blocks = re.findall(r'^```(\w+)\n([\s\S]*?)^```$', source, re.M)
    assert source.count('```') == 2 * len(blocks)
    assert [lang for lang, _ in blocks] == languages.split()
    return [code for _, code in blocks]


@contextmanager
def process(command, pipe=False):
    p = subprocess.Popen(command, cwd=home, env=env, start_new_session=True,
                         stdin=subprocess.PIPE if pipe else subprocess.DEVNULL,
                         stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    try:
        yield p
    finally:
        try:
            os.killpg(p.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        p.wait(timeout=5)


def run(*command):
    with process(command) as p:
        out, err = p.communicate(timeout=30)
        assert p.returncode == 0, (command[0], err[:500])
        return out


def codex_tools():
    # mcp get reads config but never connects. Ask the local app server to
    # discover the tools, without creating a conversation or using a model.
    with process(['codex', 'app-server'], pipe=True) as p:
        def request(method, params, number=None):
            message = {'method': method, 'params': params}
            if number:
                message['id'] = number
            print(json.dumps(message), file=p.stdin, flush=True)
            if not number:
                return
            for line in p.stdout:
                response = json.loads(line)
                if response.get('id') == number:
                    return response['result']
            raise RuntimeError('Codex closed before discovery')

        signal.alarm(20)
        try:
            request('initialize', {'clientInfo': {'name':'docs', 'title':'docs', 'version':'1'}}, 1)
            request('initialized', {})
            result = request('mcpServerStatus/list', {'serverName':'blood-browser','detail':'toolsAndAuthOnly'}, 2)
            server, = [s for s in result['data'] if s['name'] == 'blood-browser']
            return sorted(server['tools'])
        finally:
            signal.alarm(0)


def clients():
    claude, remove, codex, undo, cursor, listing, pi = examples('mcp', 'sh sh sh sh python sh json')
    assert json.loads(pi) == {
        'mcpServers': {
            'blood-browser': {
                'command': '/absolute/path/to/blood-browser',
                'args': ['mcp', '--tools', 'tabs,tree'],
            }
        }
    }
    sh = lambda code: run('/bin/sh', '-ec', code)
    assert 'Connected' in sh(claude)
    assert 'Removed' in sh(remove)
    assert 'tabs,tree' in sh(codex)
    assert codex_tools() == ['tabs','tree']
    assert 'Removed' in sh(undo)
    run('python3', '-c', cursor)
    tools = sh(listing)
    assert 'tabs' in tools and 'tree' in tools and 'evaluate' not in tools
    print('7/7 setup blocks: Claude Code connected; Codex and Cursor discovered tabs and tree; '
          'Pi Roam JSON validated')


def policy(port, token):
    # A shorter tools/list alone is not proof of enforcement.
    def send(payload, headers):
        c = http.client.HTTPConnection('127.0.0.1', port, timeout=5)
        try:
            c.request('POST','/mcp',json.dumps({'jsonrpc':'2.0', 'id':1, **payload}),
                      {'Content-Type':'application/json','Accept':'application/json, text/event-stream',**headers})
            r = c.getresponse()
            return r.status, r.headers, r.read()
        finally:
            c.close()
    init = {'method':'initialize','params':{'protocolVersion':'2025-11-25','capabilities':{},
            'clientInfo':{'name':'check','version':'1'}}}
    for _ in range(100):
        try:
            assert send(init, {})[0] == 401
            break
        except ConnectionRefusedError:
            time.sleep(.04)
    auth = {'Authorization':'Bearer '+token}
    assert send(init, {**auth,'Origin':'https://example.invalid'})[0] == 403
    status, headers, _ = send(init, auth)
    assert status == 200 and headers['Mcp-Session-Id']
    auth.update({'Mcp-Session-Id':headers['Mcp-Session-Id'],'MCP-Protocol-Version':'2025-11-25'})
    status, _, reply = send({'method':'tools/call','params':{'name':'evaluate','arguments':{'expression':'1'}}},auth)
    assert status == 200 and 'not exposed' in json.loads(reply)['error']['message']


def server():
    read, start, http = examples('mcp-server', 'js sh js')
    (home / 'read.mjs').write_text(read)
    (home / 'http.mjs').write_text(http)
    with process(['node',str(ROOT / 'tests/docs/shop.mjs')]) as site:
        env['SHOP_URL'] = site.stdout.readline().strip().split('export SHOP_URL=')[1]
        assert '# Mint' in run('node','read.mjs')
        image = (home / 'mint.png').read_bytes()
        assert image.startswith(b'\x89PNG\r\n\x1a\n') and len(image)>1000
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        port = sock.getsockname()[1]
    env['MCP_PORT'] = str(port)
    token = secrets.token_hex(32)
    (home / 'token').write_text(token)
    (home / 'token').chmod(0o600)
    with process(['/bin/sh','-ec',start]):
        policy(port, token)
        assert run('node','http.mjs').strip() == 'tabs, tree'
    print('3/3 server blocks: heading, PNG, authenticated HTTP discovery and disabled-tool enforcement')


def abort(*_):
    raise TimeoutError('MCP test interrupted')


signal.signal(signal.SIGALRM, abort)
signal.signal(signal.SIGTERM, abort)
with tempfile.TemporaryDirectory() as directory:
    home = Path(directory).resolve()
    for name in ['.codex','.claude','bin']:
        (home / name).mkdir()
    (home / 'bin/blood-browser').symlink_to(args.bin.resolve(strict=True))
    if not args.clients_only:
        (home / 'node_modules').symlink_to(args.modules.resolve(strict=True))
    env = dict(PATH=str(home/'bin')+':'+os.environ['PATH'], HOME=str(home), CODEX_HOME=str(home/'.codex'),
               CLAUDE_CONFIG_DIR=str(home/'.claude'), CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC='1',
               CURSOR_CONFIG_DIR=str(home/'.cursor'), NODE_PATH=str(home/'node_modules'))
    if not args.clients_only:
        print(run('node',str(ROOT/'tools/docs/mcp.mjs'),'--bin',str(args.bin.resolve())).strip())
        server()
    if not args.server_only:
        clients()
