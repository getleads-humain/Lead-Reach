#!/usr/bin/env python3
"""Record handshakes with `openssl s_server` for replay in `replay_tests.blood`.
Usage: record.py PROBE > pkg/tls12/recorded_tests.blood

Each recording is what the server sent, for a client whose random bytes are fixed (`--record`)."""
import subprocess
import matrix as m

m.certificates()
NOW = "1790000000"
CASES = [
    ("RSA12", ["-tls1_2", *m.chain("rsaleaf"), "-cipher", "ECDHE-RSA-AES128-GCM-SHA256", "-groups", "X25519", "-alpn", "http/1.1"]),
    ("EC12", ["-tls1_2", *m.chain("p384leaf"), "-cipher", "ECDHE-ECDSA-AES256-GCM-SHA384", "-groups", "P-384", "-verify", "1"]),
    ("CHACHA12", ["-tls1_2", *m.chain("p256leaf"), "-cipher", "ECDHE-ECDSA-CHACHA20-POLY1305", "-groups", "P-256"]),
    ("SEALED12", ["-tls1_2", *m.chain("rsaleaf"), "-cipher", "AES256-GCM-SHA384"]),
    ("RSA13", ["-tls1_3", *m.chain("rsaleaf"), "-ciphersuites", "TLS_AES_128_GCM_SHA256", "-groups", "X25519", "-alpn", "http/1.1"]),
    ("RETRY13", ["-tls1_3", *m.chain("p256leaf"), "-ciphersuites", "TLS_AES_256_GCM_SHA384", "-groups", "P-256"]),
]
print("""/// Made by `tools/record.py`: what `openssl s_server` sent to a client with fixed random bytes. Every
/// case is two connections in a row, the second one resumed. The certificates are test ones.
namespace tls12
""")


def const(name, data):
    print(f'priv const {name}: str = "{data.hex()}"')


der = subprocess.run(["openssl", "x509", "-in", "root.pem", "-outform", "DER"], cwd=m.D, capture_output=True, check=True).stdout
const("REC_ROOT", der)
for name, server in CASES:
    with m.Server(*server, "-WWW") as s:
        out = m.probe(s.port, "--get", "/small.txt", "--times", "2", "--now", NOW, "--alpn", "http/1.1", "--record", f"{m.D}/{name}")
    assert out.count("ok=yes") == 2 and "resumed=true" in out, out
    for i in range(2):
        const(f"REC_{name}_{i + 1}", open(f"{m.D}/{name}.{i}", "rb").read())
