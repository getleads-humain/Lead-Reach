"""One default, local window run for each matching WPT *.any.js.

Use the upstream JS shell environment for result collection, not DOM rendering.
No polyfills, edits to assertions, or filtering by result. Run against a clean
sparse checkout of the WPT revision in tests/lab/wpt.json. See README.md.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
import json
import logging
import os
from pathlib import Path
import re
import socket
import subprocess as sp
import sys
import tempfile
import time
import urllib.parse
import urllib.request

HERE = Path(__file__).resolve().parent
DIRS = 'fetch xhr streams url FileAPI encoding websockets eventsource'.split()
REV = json.loads((HERE.parent/'lab/wpt.json').read_text())['commit']


def port():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        return sock.getsockname()[1]


def local_cert(tmp):
    # New key and trust root per run; only the child processes trust it.
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization as ser
    from cryptography.hazmat.primitives.asymmetric import ec
    import ipaddress
    import datetime as dt
    now = dt.datetime.now(dt.timezone.utc)
    ca_key = ec.generate_private_key(ec.SECP256R1())
    ca = x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME, 'webprobe local')])
    for name in ['ca', 'localhost']:
        root = name == 'ca'
        key = ca_key if root else ec.generate_private_key(ec.SECP256R1())
        subject = ca if root else x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME, name)])
        builder = (x509.CertificateBuilder().subject_name(subject).issuer_name(ca)
                   .public_key(key.public_key()).serial_number(x509.random_serial_number())
                   .not_valid_before(now-dt.timedelta(days=1)).not_valid_after(now+dt.timedelta(days=2))
                   .add_extension(x509.BasicConstraints(ca=root, path_length=None),critical=True)
                   .add_extension(x509.SubjectKeyIdentifier.from_public_key(key.public_key()),critical=False))
        if not root:
            builder=builder.add_extension(x509.SubjectAlternativeName([
                x509.DNSName('localhost'), x509.IPAddress(ipaddress.ip_address('127.0.0.1'))]),critical=False)
            (tmp/'server.key').write_bytes(key.private_bytes(ser.Encoding.PEM,ser.PrivateFormat.PKCS8,ser.NoEncryption()))
        cert = builder.sign(ca_key,hashes.SHA256())
        (tmp/(name+'.pem')).write_bytes(cert.public_bytes(ser.Encoding.PEM))


def servers(root, tmp, stack, *, get_handlers=None):
    third = root/'tools/third_party'
    paths = [root/'tools/wptserve'] + [p for d in third.iterdir() for p in (d, d/'src')]
    sys.path[:0] = list(map(str, paths))
    from wptserve import WebTestHttpd
    from wptserve.server import Http1WebTestRequestHandler, Http2WebTestRequestHandler
    from wptserve.config import Config
    from wptserve.stash import StashServer
    stack.enter_context(StashServer())
    logging.disable(logging.CRITICAL)
    ports = {name: [port(), port()] for name in ('http','https','ws','wss','h2','websocket-h3-https')}
    local_cert(tmp)
    ports['https-public'] = [1]
    hosts = {'': {'': 'localhost', 'www': '127.0.0.1', 'www1': '127.0.0.1', 'www2': '127.0.0.1'},
             'alt': {'': '127.0.0.1', 'www': '127.0.0.1', 'www1': '127.0.0.1', 'www2': '127.0.0.1'}}
    config = Config(dict(browser_host='localhost', server_host='127.0.0.1',
                         all_domains=hosts, domains=hosts[''], ports=ports,
                         doc_root=str(root)))
    for scheme in ['http','https','h2']:
        for n in ports[scheme]:
            server = WebTestHttpd(host='127.0.0.1', port=n, config=config, doc_root=str(root),
                                   handler_cls=Http2WebTestRequestHandler if scheme=="h2" else Http1WebTestRequestHandler,
                                   use_ssl=scheme!='http', http2=scheme=='h2',
                                   certificate=str(tmp/'localhost.pem'), key_file=str(tmp/'server.key'),
                                   rewrites=[('GET','/resources/WebIDLParser.js','/resources/webidl2/lib/webidl2.js')])
            for path, handler in (get_handlers or {}).items():
                server.router.register('GET', path, handler)
            server.start()
            stack.callback(server.stop)
    def socket_server(scheme):
        args = [sys.executable,'-B','-m','pywebsocket3.standalone','-H','127.0.0.1',
                '-p',str(ports[scheme][0]),'-d',str(root),'-w',str(root/'websockets/handlers')]
        if scheme == 'wss':
            args.extend(['--tls','-c',str(tmp/'localhost.pem'),'-k',str(tmp/'server.key')])
        ws = sp.Popen(args,env=dict(os.environ,PYTHONPATH=os.pathsep.join(map(str,paths))),
                       stderr=sp.DEVNULL, stdout=sp.DEVNULL)
        def stop():
            ws.terminate()
            try:
                ws.wait(3)
            except sp.TimeoutExpired:
                ws.kill()
                ws.wait()
        stack.callback(stop)
        return ws
    sockets = [socket_server('ws'),socket_server('wss')]
    time.sleep(.3)
    if any(ws.poll() is not None for ws in sockets):
        raise RuntimeError('pywebsocket server could not start')
    return ports


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('wpt',type=Path)
    parser.add_argument('--bin',type=Path,required=True)
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--only',default='')
    parser.add_argument('--jobs',type=int,default=4)
    parser.add_argument('--wait-ms',type=int,default=1800)
    args = parser.parse_args()
    root = args.wpt.resolve()
    git = lambda *a: sp.check_output(['git',*a],cwd=root,text=True,timeout=30).strip()
    if git('rev-parse','HEAD') != REV or git('status','--porcelain'):
        sys.exit('Expected clean WPT '+REV)
    paths = [p.relative_to(root).as_posix() for d in DIRS for p in sorted((root/d).rglob('*.any.js'))]
    paths = [p for p in paths if re.search(args.only,p)]
    start = time.monotonic()
    with ExitStack() as stack:
        tmp = Path(stack.enter_context(tempfile.TemporaryDirectory()))
        ports = servers(root,tmp,stack)
        harness = tmp/'harness.js'
        # Select ShellTestEnvironment on the standard harness by passing it
        # a shell host. The tests themselves run on the page global.
        harness.write_text("""
var __shell = {Promise:Promise, DOMException:self.DOMException,
               setTimeout:self.setTimeout, clearTimeout:self.clearTimeout, location:self.location};
(function(self){
""" + (root/'resources/testharness.js').read_text() + """
})(__shell);
for (var __key in __shell) if (!(__key in self)) self[__key]=__shell[__key];
""" + (HERE/'setup.js').read_text() + '\nvoid 0;')
        def run(path):
            result = dict(path=path)
            try:
                transport = 'h2' if '.h2.' in path else 'https' if '.https.' in path else 'http'
                scheme = 'http' if transport=='http' else 'https'
                origin = f'{scheme}://localhost:{ports[transport][0]}'
                url = origin+'/'+path
                fixture = f'http://localhost:{ports["http"][0]}/'+path
                with tempfile.TemporaryDirectory(dir=tmp) as d:
                    sources = []
                    text = (root/path).read_text(encoding='utf-8-sig')
                    deps = re.findall(r'^//\s*META:\s*script=(\S+)',text,re.M)
                    for i,src in enumerate(deps+[path]):
                        target = urllib.parse.urljoin(fixture,src) if i<len(deps) else fixture
                        if not target.startswith(f'http://localhost:{ports["http"][0]}/'):
                            raise ValueError('non-local dependency')
                        with urllib.request.urlopen(target,timeout=4) as response:
                            script = response.read().decode('utf-8-sig')
                        dest = Path(d)/f'{i}.js'
                        dest.write_text(script+'\n;void 0;')
                        sources.append(dest)
                    command = [args.bin.resolve(),url,str(args.wait_ms),harness,*sources,HERE/'end.js']
                    p = sp.run(command,stdout=sp.PIPE,stderr=sp.PIPE,timeout=max(12, args.wait_ms / 1000 + 6),env=dict(os.environ,WEBPROBE_CA=str(tmp/'ca.pem')))
                    raw = p.stdout.decode(errors='replace')
                    if p.returncode:
                        result['error']=f'exit {p.returncode}: '+p.stderr.decode(errors='replace')[:400]
                    elif not raw.startswith('['):
                        result['error']=raw[:400] or 'missing output'
                    else:
                        done,rows,status=json.loads(raw)
                        result.update(done=done,tests=rows,harness=status)
            except Exception as e:
                result['error']=str(e)
            return result
        with ThreadPoolExecutor(args.jobs) as pool, args.output.open('w') as f:
            rows = []
            for row in pool.map(run,paths):
                print(json.dumps(row),file=f,flush=True)
                rows.append(row)
        for directory in DIRS:
            files=[r for r in rows if r['path'].startswith(directory+'/')]
            if not files:
                continue
            def ok(t):
                return t[0]==0
            def passed(r):
                return bool(r.get('done') and ok(r['harness']) and r['tests'] and all(map(ok,r['tests'])))
            tests=[t for r in files for t in r.get('tests',[])]
            print(directory, 'files',sum(map(passed,files)), '/',len(files),
                  'reported subtests',sum(map(ok,tests)),'/',len(tests),
                  'errors',sum('error' in r for r in files),
                  'incomplete',sum(r.get('done') is False for r in files))
    print('seconds',round(time.monotonic()-start,2))


if __name__ == '__main__':
    main()
