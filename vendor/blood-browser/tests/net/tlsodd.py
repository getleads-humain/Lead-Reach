#!/usr/bin/env python3
"""TLS as servers speak it: one OpenSSL server for each variant, asked by us and by Chrome.

    timeout 110 python3 tests/net/tlsodd.py BIN google-chrome

Certificates are ones made here, and both browsers are told not to check them: this is about versions, ciphers,
groups, key types, records and extensions. (Trust is in local.py.) Prints what came of every variant and fails
when Chrome gets the page and we don't.
"""
import json
from pathlib import Path
import re
import socket
import subprocess
import sys
import tempfile
import time

sys.path.insert(0, str(Path(__file__).resolve().parent))
import live  # noqa: E402
import oddities  # noqa: E402
from oddities import Socket  # noqa: E402

KEYS = {
    'rsa2048': ['rsa:2048'], 'rsa4096': ['rsa:4096'], 'rsa1024': ['rsa:1024'], 'rsa3072': ['rsa:3072'],
    'p256': ['ec', '-pkeyopt', 'ec_paramgen_curve:P-256'], 'p384': ['ec', '-pkeyopt', 'ec_paramgen_curve:P-384'], 'p521': ['ec', '-pkeyopt', 'ec_paramgen_curve:P-521'],
    'ed25519': ['ed25519'], 'pss': ['rsa-pss', '-pkeyopt', 'rsa_keygen_bits:2048'],
}
L0 = ':@SECLEVEL=0'
V12 = ['-tls1_2']


def c12(name):
    return [*V12, '-cipher', name+L0]


CASES = {
    'plain': ('p256', []), 'plain rsa': ('rsa2048', []), 'only 1.3': ('p256', ['-tls1_3']), 'only 1.2': ('p256', V12), 'only 1.1': ('rsa2048', ['-tls1_1', '-cipher', 'ALL'+L0]), 'only 1.0': ('rsa2048', ['-tls1', '-cipher', 'ALL'+L0]),
    **{f'key {k}': (k, []) for k in KEYS}, **{f'key {k}, 1.2': (k, [*V12, '-cipher', 'ALL'+L0]) for k in KEYS},
    **{f'1.3 {c[4:]}': ('p256', ['-tls1_3', '-ciphersuites', c]) for c in ('TLS_AES_128_GCM_SHA256', 'TLS_AES_256_GCM_SHA384', 'TLS_CHACHA20_POLY1305_SHA256')},
    **{f'1.2 {c}': ('rsa2048' if 'ECDSA' not in c else 'p256', c12(c)) for c in ('ECDHE-RSA-AES128-GCM-SHA256', 'ECDHE-RSA-AES256-GCM-SHA384', 'ECDHE-RSA-CHACHA20-POLY1305', 'ECDHE-ECDSA-AES128-GCM-SHA256', 'ECDHE-ECDSA-AES256-GCM-SHA384', 'ECDHE-ECDSA-CHACHA20-POLY1305', 'ECDHE-RSA-AES128-SHA', 'ECDHE-RSA-AES256-SHA', 'ECDHE-RSA-AES128-SHA256', 'ECDHE-RSA-AES256-SHA384', 'ECDHE-ECDSA-AES128-SHA', 'AES128-GCM-SHA256', 'AES256-GCM-SHA384', 'AES128-SHA', 'AES256-SHA', 'AES128-SHA256', 'DHE-RSA-AES128-GCM-SHA256')},
    **{f'group {g}': ('p256', ['-groups', g]) for g in ('X25519', 'P-256', 'P-384', 'P-521', 'X25519MLKEM768')}, **{f'group {g}, 1.2': ('p256', [*V12, '-groups', g]) for g in ('X25519', 'P-256', 'P-384')},
    'no alpn': ('p256', None), 'alpn other': ('p256', ['-alpn', 'spdy/3']), 'no tickets': ('p256', ['-num_tickets', '0']), 'no tickets, 1.2': ('p256', [*V12, '-no_ticket']), 'many tickets': ('p256', ['-num_tickets', '20']),
    'asks for a certificate': ('p256', ['-verify', '1', '-verify_quiet']), 'asks for a certificate, 1.2': ('p256', [*V12, '-verify', '1', '-verify_quiet']), 'demands a certificate': ('p256', ['-Verify', '1', '-verify_quiet']),
    'small records': ('p256', ['-max_send_frag', '512']), 'small records, 1.2': ('p256', [*V12, '-max_send_frag', '512']), 'record padding': ('p256', ['-tls1_3', '-record_padding', '4096']), 'no extended master secret': ('p256', [*V12, '-no_ems']), 'encrypt then mac': ('rsa2048', c12('ECDHE-RSA-AES128-SHA256')), 'server prefers': ('p256', ['-serverpref']),
    'sha1 signatures, 1.2': ('rsa2048', [*V12, '-sigalgs', 'RSA+SHA1', '-cipher', 'ALL'+L0]), 'sha512 signatures': ('rsa2048', ['-sigalgs', 'rsa_pss_rsae_sha512:RSA+SHA512']), 'pkcs1 signatures, 1.2': ('rsa2048', [*V12, '-sigalgs', 'RSA+SHA256']),
    'chain of ten': ('p256', ['-cert_chain', 'chain.pem']), 'long page': ('p256', ['-WWW']), 'long page, 1.2': ('p256', [*V12, '-WWW']), 'compressed certificate off': ('p256', ['-no_tx_cert_comp']), 'middlebox off': ('p256', ['-no_middlebox']),
}
# What we leave out on purpose (README.md): no CBC, no RSA keys under 2048 bits.
KEPT = {'key rsa1024, 1.2', '1.2 ECDHE-RSA-AES128-SHA', '1.2 ECDHE-RSA-AES256-SHA', '1.2 AES128-SHA', '1.2 AES256-SHA'}


def free():
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]


def ask(exe, ports):
    if 'chrome' in Path(exe).name:
        live.EXTRA[:] = ['--ignore-certificate-errors']
        b = live.Chrome(exe, '/dev/null')
    else:
        b = oddities.Ours(str(Path(exe).resolve()))
    s = Socket(b.port, b.browser)
    out = {}
    try:
        tabs = {}
        for name, port in ports.items():
            tab = s.call('Target.createTarget', url='about:blank')['targetId']
            tabs[name] = s.call('Target.attachToTarget', targetId=tab, flatten=True)['sessionId']
            path = 'big.html' if name.startswith('long page') else ''
            s.call('Runtime.evaluate', 8, tabs[name], expression=f'location.href="https://127.0.0.1:{port}/{path}"')
        until = time.monotonic()+9
        while time.monotonic() < until and len(out) < len(ports):
            time.sleep(.5)
            for name, sid in tabs.items():
                if name in out:
                    continue
                r = s.call('Runtime.evaluate', 8, sid, expression='document.readyState=="complete"?location.protocol+(document.body?document.body.innerText:""):""')
                t = str(r['result'].get('value', ''))
                if t.startswith('https:') and re.search(r'Cipher|the end', t):
                    out[name] = True
    finally:
        s.close()
        b.close()
    return {n: n in out for n in ports}


def main():
    with tempfile.TemporaryDirectory() as tmp:
        t = Path(tmp)
        for k, a in KEYS.items():
            subprocess.run(['openssl', 'req', '-x509', '-newkey', *a, '-nodes', '-keyout', t/f'{k}.key', '-out', t/f'{k}.pem', '-days', '5', '-subj', '/CN=127.0.0.1', '-addext', 'subjectAltName=IP:127.0.0.1'], check=True, capture_output=True)
        (t/'chain.pem').write_text(''.join((t/f'{k}.pem').read_text() for k in KEYS)*2)
        (t/'big.html').write_text('<!doctype html><p>'+'x '*2_000_000+'<p>the end')
        procs, ports = {}, {}
        for name, (key, args) in CASES.items():
            ports[name] = free()
            www = [] if args and '-WWW' in args else ['-www']
            alpn = [] if args is None or '-alpn' in args else ['-alpn', 'http/1.1']
            procs[name] = subprocess.Popen(['openssl', 's_server', '-accept', f'127.0.0.1:{ports[name]}', '-cert', f'{key}.pem', '-key', f'{key}.key', '-quiet', *www, *alpn, *(args or [])], cwd=t, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        try:
            time.sleep(1.5)
            dead = {n: p.stderr.read().decode()[:200] for n, p in procs.items() if p.poll() is not None}
            for n in dead:
                print('no such server here:', n, dead[n].split('\n')[0])
                del ports[n]
            got = {e: ask(e, ports) for e in sys.argv[1:]}
        finally:
            for p in procs.values():
                p.kill()
                p.wait()
    bad = 0
    for n in ports:
        row = [got[e][n] for e in sys.argv[1:]]
        worse = len(row) > 1 and row[1] and not row[0] and n not in KEPT
        bad += worse
        print(f'{n:40}', *('page' if x else '-' for x in row), 'WORSE' if worse else '')
    print(json.dumps(dict(servers=len(ports), worse=bad, pages={e: sum(v.values()) for e, v in got.items()})))
    return int(bool(bad))


if __name__ == '__main__':
    raise SystemExit(main())
