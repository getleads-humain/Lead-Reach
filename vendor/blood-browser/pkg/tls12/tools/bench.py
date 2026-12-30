#!/usr/bin/env python3
"""Serial release timings against OpenSSL on loopback. Usage: bench.py PROBE [samples]"""
import sys
from statistics import median

import matrix as m


def measure(version, option, suite, runs):
    with m.Server(version, *m.chain("rsaleaf"), "-groups", "X25519", option, suite, "-WWW") as srv:
        # New process and client per full handshake; the second connection shares the ticket cache.
        results = [[], []]
        for i in range(runs + 1):
            lines = m.probe(srv.port, *m.BIG, "--times", "2").splitlines()
            assert len(lines) == 2, lines
            for j, line in enumerate(lines):
                data = dict(item.split("=", 1) for item in line.split())
                assert data["ok"] == "yes" and data["truncated"] == "false", line
                assert data["resumed"] == ("true" if j else "false"), line
                assert int(data["bytes"]) >= 8 * 1024**2, line
                if i:  # discard warmup pair
                    results[j].append(data)
        def mid(group, key):
            return median(int(row[key]) for row in group)
        print(version, suite, *(mid(group, "shake_us") for group in results),
              *(mid(group, "cpu_us") for group in results), mid(results[0] + results[1], "MB_s"))


if __name__ == "__main__":
    n = int(sys.argv[2]) if len(sys.argv) > 2 else 11
    m.certificates()
    print("version suite full_us resumed_us full_in_client_us resumed_in_client_us bulk_MB_s")
    for s in ("AES128-GCM-SHA256", "AES256-GCM-SHA384", "CHACHA20-POLY1305"):
        measure("-tls1_2", "-cipher", "ECDHE-RSA-" + s, n)
    for s in ("AES_128_GCM_SHA256", "AES_256_GCM_SHA384", "CHACHA20_POLY1305_SHA256"):
        measure("-tls1_3", "-ciphersuites", "TLS_" + s, n)
