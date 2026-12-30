#!/usr/bin/env python3
"""Try the tls12 probe against `openssl s_server` for every suite, group, certificate and version,
and against servers that are wrong on purpose. Usage: matrix.py PROBE [-v] [-k TEXT]

Cases run six at a time, so its timings mean nothing: use bench.py for those.

Makes its own certificates in a temporary directory. Needs OpenSSL 3.
"""
import os, re, socket, subprocess, sys, tempfile, threading, time
from concurrent.futures import ThreadPoolExecutor

PROBE = os.path.abspath(sys.argv[1])
VERBOSE = "-v" in sys.argv
ONLY = sys.argv[sys.argv.index("-k") + 1] if "-k" in sys.argv else ""
_temp = tempfile.TemporaryDirectory(prefix="tls12-")
D = _temp.name
HOST = "site.example.test"


def sh(*a, **k):
    r = subprocess.run(a, cwd=D, capture_output=True, text=True, timeout=30, **k)
    if r.returncode:
        sys.exit(f"{' '.join(a)}\n{r.stderr}")
    return r.stdout


KEYS = {
    "rsa": ["-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:2048"],
    "rsa4096": ["-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:4096"],
    "p256": ["-algorithm", "EC", "-pkeyopt", "ec_paramgen_curve:P-256"],
    "p384": ["-algorithm", "EC", "-pkeyopt", "ec_paramgen_curve:P-384"],
    "ed25519": ["-algorithm", "ED25519"],
}


def key(name, kind):
    sh("openssl", "genpkey", *KEYS[kind], "-out", name + ".key")


def cert(name, kind, issuer, ext, dates=None, subject=None):
    key(name, kind)
    subj = f"/O=Blood Test/CN={subject or name}"
    open(f"{D}/{name}.cnf", "w").write(ext)
    sh("openssl", "req", "-new", "-key", name + ".key", "-subj", subj, "-out", name + ".csr")
    # `openssl ca` is the only one in OpenSSL 3.0 that sets both dates.
    ca = f"""[ca]\ndefault_ca=c\n[c]\nnew_certs_dir={D}\ndatabase={D}/{name}.db\nrand_serial=yes\npolicy=p\ndefault_md=sha256\nunique_subject=no\n[p]\nO=optional\nCN=optional\n"""
    open(f"{D}/{name}.ca", "w").write(ca)
    open(f"{D}/{name}.db", "w").close()
    start, end = dates or ("20240101000000Z", "20400101000000Z")
    sign = ["-selfsign", "-keyfile", name + ".key"] if issuer is None else ["-cert", issuer + ".pem", "-keyfile", issuer + ".key"]
    sh("openssl", "ca", "-batch", "-notext", "-config", name + ".ca", "-extfile", name + ".cnf", *sign,
       "-in", name + ".csr", "-out", name + ".pem", "-startdate", start, "-enddate", end)


CA = "basicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign,cRLSign\nsubjectKeyIdentifier=hash\n"


def leaf(names=HOST, extra=""):
    san = ",".join("DNS:" + n for n in names.split(","))
    return f"basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature\nextendedKeyUsage=serverAuth\nsubjectAltName={san}\n{extra}"


ports = iter(range(21000, 29000))
lock = threading.Lock()


def free_port():
    while True:
        with lock:
            p = next(ports)
        with socket.socket() as s:
            try:
                s.bind(("127.0.0.1", p))
                return p
            except OSError:
                pass


class Server:
    def __init__(self, *args, env=None):
        self.port = free_port()
        path = f"{D}/server-{self.port}.log"
        self.log = open(path, "w")
        self.p = subprocess.Popen(["openssl", "s_server", "-accept", f"127.0.0.1:{self.port}", *args], cwd=D,
                                  stdin=subprocess.PIPE, stdout=self.log, stderr=self.log, env={**os.environ, **(env or {})})
        for _ in range(200):
            if "ACCEPT" in open(path).read() or self.p.poll() is not None:
                break
            time.sleep(0.01)

    def __enter__(self):
        return self

    def __exit__(self, *a):
        self.p.kill()
        self.p.wait(timeout=5)
        self.p.stdin.close()
        self.log.close()


def probe(port, *args, ca="root.pem", host=HOST):
    a = [PROBE, host, str(port), "--connect", "127.0.0.1", "--ca", f"{D}/{ca}", *args]
    try:
        r = subprocess.run(a, capture_output=True, text=True, timeout=30)
        if r.returncode not in (0, 1):
            return f"exit {r.returncode} {r.stdout[-300:]} {r.stderr[-300:]}"
        return re.sub(r"=(ErrorKind|Version)\.", "=", r.stdout.strip()) or f"exit {r.returncode} {r.stderr[-400:]}"
    except subprocess.TimeoutExpired:
        return "TIMEOUT"


count = {"ok": 0, "bad": 0}


def certificates():
    cert("root", "p256", None, CA, subject="Blood Test Root")
    cert("other", "p256", None, CA, subject="Somebody Else")
    cert("mid", "rsa", "root", CA + "authorityKeyIdentifier=keyid\n", subject="Blood Test Middle")
    for k in KEYS:
        cert(k + "leaf", k, "mid", leaf())
    aia = "authorityInfoAccess=caIssuers;URI:http://ca.example.test/mid.der\n"
    cert("aia", "p256", "mid", leaf(extra=aia))
    cert("old", "p256", "mid", leaf(), dates=("20200101000000Z", "20210203000000Z"))
    cert("early", "p256", "mid", leaf(), dates=("20380101000000Z", "20390101000000Z"))
    cert("wrong", "p256", "mid", leaf("a.example.test,b.example.test,c.example.test,d.example.test"))
    cert("self", "rsa", None, leaf())
    cert("selfca", "rsa", None, CA + f"subjectAltName=DNS:{HOST}\n")
    # A root that breaks RFC 5280 (basicConstraints not critical), as badssl.com's untrusted one does.
    cert("sloppy", "rsa", None, CA.replace("critical,CA", "CA"), subject="Sloppy Root")
    cert("undersloppy", "p256", "sloppy", leaf())
    cert("private", "p256", "other", leaf())
    open(f"{D}/big.bin", "wb").write(os.urandom(1 << 20) * 8)
    open(f"{D}/small.txt", "w").write("hello from the test server\n")


def chain(name):
    return ["-cert", name + ".pem", "-key", name + ".key", "-cert_chain", "mid.pem"]


jobs = []


def job(name, server, client, *want, picks=None, env=None):
    """One server and one probe run. `picks` maps a line of the output to the fields it must have."""
    if ONLY not in name:
        return

    def run():
        with Server(*server, "-WWW", env=env) as s:
            out = probe(s.port, *client)
        lines = out.split("\n")
        good = all("ok=" in line for line in lines) and all(w in out for w in want)
        good &= all(-len(lines) <= i < len(lines) and all(w in lines[i] for w in ws)
                    for i, ws in (picks or {}).items())
        if client[:2] == BIG:
            # 8 MiB file and a short HTTP response header.
            n = re.search(r"\bbytes=(\d+)\b", out)
            good &= n is not None and 2**23 < int(n[1]) < 2**23 + 1024 and "truncated=false" in out
        with lock:
            count["ok" if good else "bad"] += 1
            if not good or VERBOSE:
                print(("ok   " if good else "FAIL ") + name)
                print("     " + "\n     ".join(lines))
                if not good:
                    print("     want", want, picks or "")
    jobs.append(run)


BIG = ["--get", "/big.bin"]
SMALL = ["--get", "/small.txt"]


def good():
    rsa12 = {"ECDHE-RSA-AES128-GCM-SHA256": "TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256",
             "ECDHE-RSA-AES256-GCM-SHA384": "TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384",
             "ECDHE-RSA-CHACHA20-POLY1305": "TLS_ECDHE_RSA_WITH_CHACHA20_POLY1305_SHA256"}
    ec12 = {k.replace("RSA", "ECDSA"): v.replace("RSA", "ECDSA") for k, v in rsa12.items()}
    v13 = {x: x for x in ["TLS_AES_128_GCM_SHA256", "TLS_AES_256_GCM_SHA384", "TLS_CHACHA20_POLY1305_SHA256"]}
    groups = {"X25519": "x25519", "P-256": "secp256r1", "P-384": "secp384r1"}
    for name in KEYS:
        for g, gname in groups.items():
            for suite, iana in (rsa12 if name.startswith("rsa") else ec12).items():
                job(f"1.2 {name} {suite} {g}", ["-tls1_2", *chain(name + "leaf"), "-cipher", suite, "-groups", g], BIG,
                    "ok=yes", "version=Tls12", iana, "group=" + gname)
            for suite in v13:
                job(f"1.3 {name} {suite} {g}", ["-tls1_3", *chain(name + "leaf"), "-ciphersuites", suite, "-groups", g], BIG,
                    "ok=yes", "version=Tls13", suite, "group=" + gname)
    for sig in ["RSA+SHA256", "RSA+SHA384", "RSA+SHA512", "rsa_pss_rsae_sha256", "rsa_pss_rsae_sha384", "rsa_pss_rsae_sha512"]:
        job(f"1.2 signature rsa {sig}", ["-tls1_2", *chain("rsaleaf"), "-sigalgs", sig], SMALL, "ok=yes", "version=Tls12")
    for sig in ["ECDSA+SHA256", "ECDSA+SHA384"]:
        job(f"1.2 signature p256 {sig}", ["-tls1_2", *chain("p256leaf"), "-sigalgs", sig], SMALL, "ok=yes", "version=Tls12")
    for only, version in [("--only12", "Tls12"), ("--only13", "Tls13"), ("", "Tls13")]:
        job(f"both versions, client {only or 'both'}", chain("rsaleaf"), [*SMALL, *([only] if only else [])], "ok=yes", "version=" + version)
    for v in ["-tls1_2", "-tls1_3"]:
        # Default identity fails the name check, so the server MUST see the right SNI.
        job(f"{v[1:]} SNI", [v, *chain("wrong"), "-servername", HOST, "-servername_fatal",
                            "-cert2", "p256leaf.pem", "-key2", "p256leaf.key"],
            [*SMALL, "--extra", f"{D}/mid.pem"], "ok=yes")
        job(f"{v[1:]} alpn", [v, *chain("rsaleaf"), "-alpn", "h2,http/1.1"],
            ["--alpn", "h2,http/1.1"], "ok=yes", "alpn=h2")
        job(f"{v[1:]} no common ALPN", [v, *chain("rsaleaf"), "-alpn", "h2"],
            ["--alpn", "http/1.1"], "kind=Alert", "code=120")
        cases = {
            "alpn second": (["-alpn", "http/1.1"], ["--alpn", "h2,http/1.1"], ["alpn=http/1.1"]),
            "no alpn": ([], ["--alpn", "h2,http/1.1"], ["alpn= "]),
            "client certificate asked": (["-verify", "2"], [], []),
            "one byte at a time": ([], ["--slice", "1"], []),
            "seven bytes at a time": ([], ["--slice", "7"], []),
            "small fragments": (["-max_send_frag", "512"], [], []),
            "small fragments, slices": (["-max_send_frag", "512"], ["--slice", "700"], []),
        }
        for t, (srv, cl, want) in cases.items():
            job(f"{v[1:]} {t}", [v, *chain("rsaleaf"), *srv], [*BIG, *cl], "ok=yes", *want)
        again = {0: ["ok=yes", "resumed=false"], 1: ["ok=yes", "resumed=true"], 2: ["ok=yes", "resumed=true"], 3: ["ok=yes", "resumed=true"]}
        for extra in [[], ["--alpn", "http/1.1"]]:
            job(f"{v[1:]} resumption {' '.join(extra)}", [v, *chain("rsaleaf"), *(["-alpn", "http/1.1"] if extra else [])], [*SMALL, "--times", "4", *extra], picks=again)
        off = ["-no_ticket"] if v == "-tls1_2" else ["-num_tickets", "0"]
        job(f"{v[1:]} no tickets", [v, *chain("rsaleaf"), *off], [*SMALL, "--times", "2"], picks={1: ["ok=yes", "resumed=false"]})
    open(f"{D}/noems.cnf", "w").write("openssl_conf=a\n[a]\nssl_conf=b\n[b]\nsystem_default=c\n[c]\nOptions=-ExtendedMasterSecret\n")
    job("1.2 no extended master secret", ["-tls1_2", *chain("rsaleaf")], [*SMALL, "--times", "2"],
        picks={0: ["ok=yes"], 1: ["ok=yes", "resumed=false"]}, env={"OPENSSL_CONF": f"{D}/noems.cnf"})


def bad():
    for v in ["-tls1_2", "-tls1_3"]:
        cases = {
            "expired": (chain("old"), [], ["kind=Expired", "2021-02-03"]),
            "not yet valid": (chain("early"), [], ["kind=NotYetValid", "2038-01-01"]),
            "wrong host": (chain("wrong"), [], ["kind=WrongHost", "a.example.test, b.example.test, c.example.test and 1 more"]),
            "self-signed": (["-cert", "self.pem", "-key", "self.key"], [], ["kind=SelfSigned"]),
            "self-signed authority": (["-cert", "selfca.pem", "-key", "selfca.key"], [], ["kind=SelfSigned"]),
            "unknown issuer": (["-cert", "private.pem", "-key", "private.key"], [], ["kind=UnknownIssuer", "Somebody Else"]),
            "unknown issuer, root sent": (["-cert", "private.pem", "-key", "private.key", "-cert_chain", "other.pem"], [], ["kind=UnknownIssuer", "Somebody Else"]),
            "untrusted root, badly made": (["-cert", "undersloppy.pem", "-key", "undersloppy.key", "-cert_chain", "sloppy.pem"], [], ["kind=UnknownIssuer", "Sloppy Root"]),
            "missing intermediate": (["-cert", "aia.pem", "-key", "aia.key"], [], ["kind=MissingIntermediate", "issuer=http://ca.example.test/mid.der", "Blood Test Middle"]),
            "missing intermediate, given": (["-cert", "aia.pem", "-key", "aia.key"], ["--extra", f"{D}/mid.pem"], ["ok=yes"]),
        }
        for t, (srv, cl, want) in cases.items():
            job(f"{v[1:]} {t}", [v, *srv], [*SMALL, *cl], *want)
            job(f"{v[1:]} {t} (insecure)", [v, *srv], [*SMALL, "--insecure"], "ok=yes")
    job("RSA transport only", ["-tls1_2", *chain("rsaleaf"), "-cipher", "AES128-GCM-SHA256"], [], "suite=TLS_RSA_WITH_AES_128_GCM_SHA256")
    job("RSA transport, SHA-384", ["-tls1_2", *chain("rsaleaf"), "-cipher", "AES256-GCM-SHA384"], [], "suite=TLS_RSA_WITH_AES_256_GCM_SHA384")
    job("RSA transport with CBC", ["-tls1_2", *chain("rsaleaf"), "-cipher", "AES128-SHA"], [], "kind=Unsupported")
    job("ECDHE CBC only", ["-tls1_2", *chain("rsaleaf"), "-cipher", "ECDHE-RSA-AES128-SHA256"], [], "kind=Unsupported")
    job("no common suite", ["-tls1_2", *chain("rsaleaf"), "-cipher", "AES128-SHA"], [], "kind=Unsupported", "code=40")
    job("TLS 1.0 only", ["-tls1", *chain("rsaleaf"), "-cipher", "ALL:@SECLEVEL=0"], [], "kind=Unsupported")
    job("TLS 1.1 only", ["-tls1_1", *chain("rsaleaf"), "-cipher", "ALL:@SECLEVEL=0"], [], "kind=Unsupported", "neither TLS 1.2 nor TLS 1.3")
    job("1.2 server, 1.3 client", ["-tls1_2", *chain("rsaleaf")], ["--only13"], "kind=Unsupported", "doesn't support TLS 1.3")
    job("1.3 server, 1.2 client", ["-tls1_3", *chain("rsaleaf")], ["--only12"], "kind=Unsupported", "doesn't support TLS 1.2")


if __name__ == "__main__":
    certificates()
    good()
    bad()
    with ThreadPoolExecutor(6) as pool:
        for f in [pool.submit(j) for j in jobs]:
            f.result()
    print(f"{count['ok']} as expected, {count['bad']} not.")
    sys.exit(count["bad"] > 0 or not jobs)
