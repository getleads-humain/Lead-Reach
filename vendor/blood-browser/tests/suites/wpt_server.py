"""A loopback wptserve instance and a WebDriver server for upstream wdspec."""
import json
import multiprocessing
import os
from pathlib import Path
import socket
import runpy
import subprocess
import tempfile
import time
import uuid

from serve import serve
from wptserve import stash
from wptserve.utils import get_port


def serve_tests(main):
    logger = serve.get_logger('WARNING', None)
    ctx = multiprocessing.get_context('fork')
    host = '127.0.0.1'
    builder = serve.build_config(logger)
    builder.server_host = host
    builder.ports = {'http': ['auto', 'auto'], 'https': ['auto', 'auto'], 'ws': ['auto'],
                     'wss': ['auto'], 'h2': ['auto']}
    with builder as config, tempfile.TemporaryDirectory() as tmp, \
            stash.StashServer((host, 0), authkey=str(uuid.uuid4()), mp_context=ctx):
        routes = serve.get_route_builder(logger, config.aliases, config).get_routes()
        servers = serve.start(logger, config, routes, ctx, None)
        port = get_port()
        driver = os.environ['DRIVER']
        certs = runpy.run_path('tools/wptrunner/wptrunner/browsers/chrome_spki_certs.py')
        spki = ','.join(certs['IGNORE_CERTIFICATE_ERRORS_SPKI_LIST'])
        rules = ','.join(f'MAP {name} {host}' for name in sorted(config.domains_set))
        args = ['--headless', '--host-resolver-rules=' + rules,
                '--ignore-certificate-errors-spki-list=' + spki, '--disable-background-networking']
        options = dict(binary=os.environ['BINARY'], args=args)
        info = dict(host=host, port=port, capabilities={'goog:chromeOptions': options},
                    headless=True, target_platform='linux', timeout_multiplier=1,
                    timeout=int(os.environ['LIMIT']), webdriver=dict(binary=driver, args=[]),
                    wptserve=config.as_dict())
        path = Path(tmp) / 'config.json'
        path.write_text(json.dumps(info))
        os.environ['WDSPEC_CONFIG_FILE'] = str(path)
        command = [driver, f'--port={port}']
        if driver == os.environ['BINARY']:
            # Blood reads the system hosts and trust bundle, not Chromium's
            # flags. Give only this driver the WPT hosts and test CA. Never
            # change either file in the user's mount namespace.
            hosts = Path(tmp) / 'hosts'
            hosts.write_text(Path('/etc/hosts').read_text() + '\n' + serve.make_hosts_file(config, host))
            command = ['unshare', '-rm', '--propagation', 'private', 'sh', '-ec',
                       'mount --bind "$1" /etc/hosts; '
                       'mount --bind tools/certs/cacert.pem /etc/ssl/certs/ca-certificates.crt; '
                       'shift; exec "$@"', 'wpt', hosts, *command]
        proc = subprocess.Popen(command)
        try:
            for _ in range(100):
                try:
                    with socket.create_connection((host, port), timeout=.1):
                        break
                except OSError:
                    if proc.poll() is not None:
                        break
                    time.sleep(.05)
            # Even on driver startup failure let the tests report their errors.
            return main()
        finally:
            proc.kill()
            proc.wait(timeout=5)
            for s in serve.iter_servers(servers):
                s.request_shutdown()
            for s in serve.iter_servers(servers):
                s.wait(timeout=1)
