#!/usr/bin/env python3
"""Linux transport/CLI integration tests. See packaging/README.md for the two build modes."""
import argparse
import asyncio
import base64
import concurrent.futures
import contextlib
import http.client
import http.server
import threading
import json
import os
from pathlib import Path
import secrets
import signal
import socket
import statistics
import subprocess
import tempfile
import time
import urllib.parse

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("binary", type=Path)
parser.add_argument("--warm-workers", action="store_true", help="run the same service checks with transport reuse enabled")
mode = parser.add_mutually_exclusive_group()
mode.add_argument("--core", action="store_true", help="test the engine subset: screenshot, markdown, html, text, links; report any 501s on other endpoints")
mode.add_argument("--fixture", action="store_true", help="use only on the binary built by fixture.sh")
args = parser.parse_args()
binary = args.binary.resolve()
host = "127.0.0.1"
secret = secrets.token_hex(24)
env = os.environ.copy()
env.pop("BLOOD_BROWSER_TOKEN", None)


def cli(*cmd, expect=0, stdin=None):
    p = subprocess.run([binary, *cmd], capture_output=True, timeout=8, env=env, input=stdin)
    assert p.returncode == expect, (cmd[0], p.returncode, p.stderr[:300])
    return p.stdout


def check_option_limit():
    # Keep a reader on the same Linux pipe to count bytes left after
    # the one-byte overflow probe, through both CLI input paths.
    for source in ("@-", "@/dev/stdin"):
        with subprocess.Popen([binary, "eval", "--html", "x", "--script", source],
                              stdin=subprocess.PIPE, stderr=subprocess.PIPE, env=env) as proc:
            with open(f"/proc/self/fd/{proc.stdin.fileno()}", "rb") as remaining:
                try:
                    _, err = proc.communicate(b"x" * (1 << 20) + b"!tail", timeout=8)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    raise
                assert proc.returncode == 2 and b"is over 1 MiB" in err, (source, err)
                assert remaining.read() == b"tail", source


def check_cli(tmp):
    check_option_limit()
    assert cli("version") == cli("--version")
    assert b"memory" in cli("doctor")
    assert b"--viewport" in cli("help") == cli("--help")
    assert b"--workers" in cli("serve", "--help")
    for cmd in ("unknown", "text", "eval", "extract"):
        cli(cmd, expect=2)
    for k, v in [("viewport", "a"), ("scale", "0"), ("width", "0"), ("height", "-1"),
                 ("header", "Host: bad"), ("cookie", "x"), ("format", "gif"), ("block", "oops"),
                 ("wait-until", "never"), ("timeout", "0"), ("concurrency", "0"), ("proxy", "abc://x"),
                 ("allow-origin", "example.org")]:
        cli("text", "about:blank", "--" + k, v, expect=2)
    cli("text", "about:blank", "--viewport", "800x600", "--width", "10", expect=2)
    cli("text", "about:blank", "--cookie-file", tmp/"missing", expect=3)
    cli("html", "localhost", "localhost", "-o", "same", expect=2)
    cli("text", "--urls-file", tmp/"missing", expect=3)
    cli("text", "about:blank", "--urls-file", "-", stdin=b"# none\n\n", expect=2)
    cli("text", "--urls-file", "-", stdin=b"\xff\xfea\0", expect=2)
    for option, path in [("--output", "same"), ("--cookie-jar", tmp/"unused")]:
        cli("html", "--urls-file", "-", option, path, stdin=b"localhost\nlocalhost\n", expect=2)
    cli("serve", "--host", "0.0.0.0", expect=2)
    cli("serve", "--host", "127.0.0.2", expect=2)
    cli("serve", "--token", "", expect=2)
    if not args.fixture:
        assert b"Hello" in cli("markdown", "--html", "<p>Hello</p>")
        assert b"<p>Hello</p>" in cli("html", "--html", "<p>Hello</p>", "--selector", "p")
        assert cli("screenshot", "--html", "<p>Hello</p>", "--viewport", "24x16").startswith(b"\x89PNG")
        assert b"Hello" in cli("text", "--html", "<p>Hello</p>")
        links = json.loads(cli("links", "--html", '<a href="https://example.test/a">title</a>'))
        assert links[0]["url"] == "https://example.test/a"
        batch = cli("markdown", "--html", "<p>Batch</p>", "--concurrency", "2", "localhost:3000", "example.test")
        rows = [json.loads(row) for row in batch.splitlines()]
        assert len(rows) == 2 and rows[0]["url"].startswith("http://localhost:3000")
        listed = cli("text", "data:text/plain,1", "--urls-file", "-", stdin=b"\xef\xbb\xbfdata:text/plain,2\r\n# no\r\n\r\n data:text/plain,3 \r\n")
        assert [json.loads(row)["content"] for row in listed.splitlines()] == ["1", "2", "3"]
        assert urllib.parse.urlsplit(rows[1]["url"])._replace(path="", query="", fragment="").geturl() == "https://example.test" and "Batch" in rows[1]["content"]
        return
    jar = tmp/"jar"
    jar.write_text('{"saved":"1"}')
    path = tmp/"out"
    cli("metadata", "localhost:3000", "--viewport", "640x400", "--scale", "1.5", "--full-page",
        "--selector", "h2", "--wait-until", "networkidle", "--wait-for", "p", "--wait-function", "true",
        "--delay-ms", "1", "--timeout", "2000", "-H", "A: x", "--header", "B: y", "-b", "id=2",
        "--cookie-file", jar, "--user-agent", "Example", "--proxy", "localhost:3128", "--no-proxy", "a,b",
        "--insecure", "--no-javascript", "--block", "image,font", "--block", "style", "--dark",
        "--block-hosts", "ads.example,stats.example", "--block-hosts", "cdn.example",
        "--language", "fr", "--format", "jpeg", "--quality", "40", "--transparent", "--main-only",
        "--timings", "--json", "-o", path)
    data = json.loads(path.read_bytes())["data"]
    expected = dict(width=640, height=400, scale=1.5, full_page=True, selector="h2", until="NetworkIdle",
                    wait_selector="p", wait_function="true", delay_ms=1, timeout_ms=2000, scripts=False,
                    dark=True, insecure=True, user_agent="Example", proxy="http://localhost:3128",
                    no_proxy=["a", "b"], block=["image", "font", "style"],
                    block_hosts=["ads.example", "stats.example", "cdn.example"], accept_language="fr",
                    format="Jpeg", quality=40, transparent=True, main_only=True, timings=True,
                    url="http://localhost:3000", headers=[dict(name="A", value="x"), dict(name="B", value="y")])
    for key, value in expected.items():
        assert data[key] == value, (key, data[key], value)
    assert [c["value"] for c in data["cookies"]] == ["id=2; Path=/", "saved=1; Path=/"]
    cli("metadata", "example.com", "--output", tmp/"guess.JPG")
    assert json.loads((tmp/"guess.JPG").read_bytes())["format"] == "Jpeg"
    assert cli("html", "--html", "hello", "-o", "-") == b"hello"
    assert json.loads(cli("extract", "a", "--spec", "{}"))["spec"] == "{}"
    assert json.loads(cli("eval", "a", "--script", "42"))["source"] == "42"
    assert json.loads(cli("eval", "a", "42"))["source"] == "42"
    script = b"\xef\xbb\xbf6 *\r\n7\r\n"
    (tmp/"six.js").write_bytes(script)
    for cmd, stdin in [(("--script", f"@{tmp/'six.js'}"), None), ((f"@{tmp/'six.js'}",), None),
                       (("--script", "@-"), script), (("@-",), script)]:
        assert json.loads(cli("eval", "a", *cmd, stdin=stdin))["source"] == "6 *\r\n7\r\n"
    assert json.loads(cli("extract", "a", "--spec", "@-", stdin=b"{}"))["spec"] == "{}"
    assert len(json.loads(cli("metadata", "a", "--actions", "@-", stdin=b'[{"click":"p"}]'))["actions"]) == 1
    cli("eval", "a", "--script", "@-", "--actions", "@-", stdin=b"[]", expect=2)
    cli("extract", "a", "--spec", "@-", stdin=b"\n", expect=2)
    cli("extract", "a", "--spec", f"@{tmp/'missing'}", expect=3)
    for cmd in ("text", "markdown", "links", "screenshot", "pdf"):
        assert cli(cmd, "--html", "hello")
    start = time.monotonic()
    rows = cli("metadata", "a", "b", "c", "-j2", "--width", "42", "--height", "30", "--delay-ms", "80")
    assert time.monotonic() - start >= .15
    results = [json.loads(row)["data"] for row in rows.splitlines()]
    assert [r["url"] for r in results] == ["https://a", "https://b", "https://c"]
    assert all(r["width"] == 42 and r["height"] == 30 for r in results)
    cli("text", "a", "b", "--html", "ok", "--output", tmp/"{n}.txt")
    assert (tmp/"2.txt").read_bytes() == b"ok"
    cli("text", "a", "b", "--delay-ms", "500", "--timeout", "50", expect=5)


def until(fn, timeout=4):
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        try:
            if fn():
                return
        except ConnectionRefusedError:
            pass
        time.sleep(.01)
    raise AssertionError("timed out waiting for service")


class Server:
    def connection(self):
        return http.client.HTTPConnection(self.host, self.port, timeout=8)

    def call(self, path, body=None, status=200, auth=None, conn=None, headers=None):
        c = conn or self.connection()
        h = dict(headers or {})
        if auth is None:
            auth = self.auth
        if auth:
            h["Authorization"] = "Bearer " + auth
        if body is not None:
            h["Content-Type"] = "application/json"
            body = json.dumps(body).encode()
        try:
            c.request("GET" if body is None else "POST", path, body, h)
            r = c.getresponse()
            data = r.read()
            assert r.status == status, (path, status, r.status, data[:150])
            assert r.getheader("X-Request-Id")
            return data
        finally:
            if not conn:
                c.close()

    def metric(self, suffix):
        key = "blood_browser_" + suffix + " "
        for line in self.call("/metrics").decode().splitlines():
            if line.startswith(key):
                return float(line[len(key):])
        raise AssertionError(key)

    def children(self):
        pid = self.proc.pid
        return list(map(int, Path(f"/proc/{pid}/task/{pid}/children").read_text().split()))

    def raw(self):
        return socket.create_connection((self.host, self.port), timeout=5)


@contextlib.contextmanager
def serve(*flags, auth="", environment=env, address=host):
    s = Server()
    s.host, s.auth = address, auth
    with socket.socket() as sock:
        sock.bind((s.host, 0))
        s.port = sock.getsockname()[1]
    with tempfile.TemporaryFile() as logs:
        s.proc = subprocess.Popen([binary, "serve", "--host", s.host, "--port", str(s.port), *(["--warm-workers"] if args.warm_workers else []), *flags],
                                  stderr=logs, env=environment)
        try:
            def ready():
                assert s.proc.poll() is None, s.proc.returncode
                return s.metric('workers{state="idle"}') > 0
            until(ready)
            s.call("/ready")
            yield s
        finally:
            if not getattr(s, "draining", False):
                s.proc.terminate()
            try:
                assert s.proc.wait(12) == 0, s.proc.returncode
            except subprocess.TimeoutExpired:
                s.proc.kill()
                s.proc.wait()
                raise
            logs.seek(0)
            for line in logs:
                assert secret.encode() not in line
                json.loads(line)


async def burst(s):
    # Connect before starting the timer: 200 simultaneous clients, five requests each.
    clients = await asyncio.gather(*(asyncio.open_connection(s.host, s.port) for _ in range(200)))
    async def client(reader, writer):
        try:
            for _ in range(5):
                writer.write(b"GET /v1/markdown?html=%3Cp%3EHello%3C/p%3E HTTP/1.1\r\nHost: localhost\r\n\r\n")
                await writer.drain()
                headers = await reader.readuntil(b"\r\n\r\n")
                size = int(headers.split(b"Content-Length: ")[1].split(b"\r")[0])
                body = await reader.readexactly(size)
                assert headers.startswith(b"HTTP/1.1 200 ") and b"Hello" in body, (headers, body[:100])
        finally:
            writer.close()
            await writer.wait_closed()
    start = time.monotonic()
    await asyncio.wait_for(asyncio.gather(*(client(*pair) for pair in clients)), 45)
    elapsed = time.monotonic() - start
    print(f"1000 requests, 200 clients, {1000/elapsed:.1f} req/s; RSS after burst (sum, shared pages counted per process):",
          int(s.metric('memory_bytes{role="service"}')), "parent +",
          int(s.metric('memory_bytes{role="workers"}')), "workers (bytes)")


def endpoints():
    with serve("--queue", "256", "--max-pages", "1000") as s:
        with contextlib.closing(s.connection()) as c:
            assert b"blood-browser" in s.call("/", conn=c)
            sock = c.sock
            assert json.loads(s.call("/health", conn=c))["ok"]
            assert sock is c.sock
        assert "/v1/evaluate" in json.loads(s.call("/openapi.json"))["paths"]
        s.call("/unknown", status=404)
        s.call("/v1/markdown", {}, 400)
        s.call("/v1/markdown?url=file:///etc/hosts", status=403)
        s.call("/v1/html", {"url":"FILE:/etc/hosts"}, 403)
        s.call("/health", headers={"Host":"not-local.example"}, status=403)
        for op in ("screenshot", "markdown", "html", "text", "links", "metadata", "extract", "evaluate", "pdf"):
            params = {"html":"<p>Hello</p>", "script":"42", "spec":"{}"}
            path = "/v1/" + op
            if args.core and op not in ("markdown", "html", "screenshot", "text", "links"):
                with contextlib.closing(s.connection()) as c:
                    c.request("POST", path, json.dumps(params), {"Content-Type":"application/json"})
                    r = c.getresponse()
                    result = r.read()
                    if r.status == 501:
                        assert json.loads(result)["error"]["code"] == "unsupported"
                        assert json.loads(s.call(path + "?" + urllib.parse.urlencode(params), status=501))["error"]["code"] == "unsupported"
                        print(op, "engine unsupported (501)")
                        continue
                    assert r.status == 200
            raw = s.call(path, params)
            get = s.call(path + "?" + urllib.parse.urlencode(params))
            assert raw and get
            if not args.fixture and op == "screenshot":
                assert raw.startswith(b"\x89PNG") and get.startswith(b"\x89PNG")
            envelope = json.loads(s.call(path, params, headers={"Accept":"application/json"}))
            assert "request_id" in envelope
            if op in ("screenshot", "pdf"):
                assert base64.b64decode(envelope["base64"])
        assert b"Hello" in s.call("/v1/markdown?html=Hello&json=true")
        with s.raw() as sock:
            sock.sendall(b"POST /v1/markdown HTTP/1.1\r\nHost: localhost\r\nTransfer-Encoding: chunked\r\nExpect: 100-continue\r\n\r\n")
            assert sock.recv(256) == b"HTTP/1.1 100 Continue\r\n\r\n"
            sock.sendall(b'f\r\n{"html":"Test"}\r\n0\r\n\r\nGET /health HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n')
            answer = sock.makefile("rb").read()
            assert answer.count(b"HTTP/1.1 200") == 2 and b"Test" in answer, answer
        asyncio.run(burst(s))
        assert s.metric("requests_total") >= 1000


def rules(tmp):
    token_file = tmp/"token"
    token_marker = "fixture-token"
    token_file.write_text(token_marker + "\n")
    for flags, environment, auth in [(("--token", secret), env, secret), (("--token-file", token_file), env, token_marker),
                               ((), dict(env, BLOOD_BROWSER_TOKEN=secret), secret)]:
        with serve(*flags, address="127.0.0.2", auth=auth, environment=environment) as s:
            s.call("/health", auth="", status=401)
            s.call("/health", auth=auth[:-1], status=401)
            s.call("/health", auth=auth+"x", status=401)
            s.call("/health")
            for url in ["http://localhost", "http://127.0.0.1", "http://[::1]", "http://10.23.1.1", "file:///tmp/x"]:
                s.call("/v1/html", {"url":url}, 403)
            s.call("/v1/html", {"html":"hi","proxy":"localhost:1234"}, 403)
            if args.fixture:
                job = json.loads(s.call("/v1/metadata", {"html":secret}))
                assert not job["allow_file"] and not job["allow_private"]
    with serve("--token-file", token_file, "--allow-private-networks", auth=token_marker) as s:
        s.call("/v1/html", {"url":"file:///tmp/x"}, 403)
        if args.fixture:
            job = json.loads(s.call("/v1/metadata?url=localhost"))
            assert not job["allow_file"] and job["allow_private"]
    with serve("--block-private-networks") as s:
        s.call("/v1/html", {"url":"http://localhost"}, 403)
        s.call("/v1/html", {"html":"hi","proxy":"localhost:1234"}, 403)
        if args.fixture:
            job = json.loads(s.call("/v1/metadata", {"html":secret}))
            assert not job["allow_file"] and not job["allow_private"]
    cli("serve", "--allow-private-networks", "--block-private-networks", expect=2)


def limits():
    with serve("--workers","1","--max-body","128","--max-output","32","--io-timeout","250") as s:
        s.call("/v1/markdown", {"html":"a"*150}, 413)
        s.call("/v1/markdown", {"html":"a"*100}, 502)
        with s.raw() as slow:
            slow.sendall(b"GET / HTTP/1.1\r\n")
            s.call("/health")
            assert slow.recv(1) == b""
    with serve("--workers","1","--max-body","5000000","--io-timeout","5000") as s:
        with s.raw() as slow:
            slow.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, 4096)
            data = json.dumps({"html":"X"*4000000}).encode()
            slow.sendall(b"POST /v1/html HTTP/1.1\r\nHost: localhost\r\nContent-Length: %d\r\n\r\n" % len(data) + data)
            assert slow.recv(16).startswith(b"HTTP/1.1 200")
            # Leave megabytes unread. Even the sole worker must be available to another client.
            assert b"next" in s.call("/v1/markdown?html=next")
    with serve("--workers","1","--max-pages","2") as s:
        pid = s.children()[0]
        if args.fixture:
            first = json.loads(s.call("/v1/metadata", {"html":"a","cookies":{"id":secret}}))
            second = json.loads(s.call("/v1/metadata", {"html":"b"}))
            assert first["cookies"] and not second["cookies"]
        else:
            for _ in range(2):
                s.call("/v1/markdown?html=ok")
        until(lambda: s.metric("worker_recycles_total") == 1 and pid not in s.children())
        s.call("/v1/markdown?html=ok")
    with serve("--workers","1","--memory-mb","1") as s:
        s.call("/v1/markdown?html=ok&delay_ms=1500", status=500)
        assert s.metric("worker_memory_kills_total") == 1
    with serve("--workers","1","--queue","1","--timeout","2000") as s, concurrent.futures.ThreadPoolExecutor(2) as pool:
        def busy():
            return s.metric('workers{state="busy"}') == 1
        pending = pool.submit(s.call, "/v1/markdown?html=ok&delay_ms=1500", status=500)
        until(busy)
        pid = s.children()[0]
        second = pool.submit(s.call, "/v1/markdown?html=second")
        until(lambda: s.metric("queue") == 1)
        s.call("/v1/markdown?html=full", status=429)
        os.kill(pid, signal.SIGKILL)
        assert b"worker" in pending.result()
        assert b"second" in second.result()
        assert pid not in s.children() and s.metric("worker_crashes_total") == 1
        # No cooperation from the renderer: only the supervisor can enforce this deadline.
        until(lambda: s.metric('workers{state="idle"}') == 1 and len(s.children()) == 1)
        stopped = s.children()[0]
        os.kill(stopped, signal.SIGSTOP)
        s.call("/v1/markdown?html=ok&delay_ms=500&timeout_ms=50", status=504)
        until(lambda: stopped not in s.children())
        assert s.metric("worker_timeouts_total") == 1
        with s.raw() as c:
            c.sendall(b"GET /v1/markdown?html=a&delay_ms=1500 HTTP/1.1\r\nHost: localhost\r\n\r\n")
            until(busy)
        until(lambda: s.metric("worker_cancellations_total") == 1)
        pending = pool.submit(s.call, "/v1/markdown?html=finished&delay_ms=200")
        until(busy)
        s.draining = True
        s.proc.terminate()
        assert b"finished" in pending.result()


def isolation():
    """Only our local origin can serve these styles, redirects and Set-Cookie lines."""
    seen = []
    class Origin(http.server.BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            seen.append(self.path)
            self.send_response(302 if self.path == "/redirect" else 200)
            self.send_header("Content-Type", "text/css" if self.path == "/style" else "text/html")
            if self.path == "/set":
                self.send_header("Set-Cookie", "marker=yes; Path=/; HttpOnly")
            if self.path == "/redirect":
                self.send_header("Location", "file:///etc/hosts")
            self.end_headers()
            if self.path == "/style":
                self.wfile.write(b".private { display:none }")
            else:
                self.wfile.write(b"<p>" + self.headers.get("Cookie", "empty").encode() + b"</p>")

    with http.server.ThreadingHTTPServer((host, 0), Origin) as origin:
        thread = threading.Thread(target=origin.serve_forever)
        thread.start()
        try:
            url = "http://%s:%d" % origin.server_address
            html = f'<link rel="stylesheet" href="{url}/style"><p class="private">visible</p><p>end</p>'
            with serve("--token", secret, auth=secret) as s:
                assert b"visible" in s.call("/v1/markdown", {"html":html, "url": "https://example.test/"})
                assert not seen, seen
            with serve("--workers","1","--max-pages","2","--token",secret,"--allow-private-networks", auth=secret) as s:
                assert b"visible" not in s.call("/v1/markdown", {"html":html, "url":"https://example.test/"})
                assert "/style" in seen
                result = s.call("/v1/html", {"url":url+"/set", "session":secret, "json":True})
                assert b"marker=yes" not in result and secret.encode() not in result
                assert b"empty" in s.call("/v1/html", {"url":url+"/read"})
                assert b"empty" in s.call("/v1/html", {"url":url+"/read", "session":"other"})
                assert b"marker=yes" in s.call("/v1/html", {"url":url+"/read", "session":secret})
                assert b"empty" in s.call("/v1/html", {"url":url+"/read"})
                with concurrent.futures.ThreadPoolExecutor(1) as pool:
                    first = pool.submit(s.call, "/v1/html", {"html":"first", "delay_ms":250, "session":secret})
                    until(lambda: s.metric('workers{state="busy"}') == 1)
                    s.call("/v1/html", {"html":"second", "session":secret}, status=409)
                    assert b"first" in first.result()
                with contextlib.closing(s.connection()) as c:
                    c.request("GET", "/v1/html?url=" + url + "/redirect", headers={"Authorization":"Bearer "+secret})
                    r = c.getresponse()
                    assert r.status in (400,403,502) and b"root:" not in r.read()
        finally:
            origin.shutdown()
            thread.join(3)


print("renderer double" if args.fixture else "engine", binary, binary.stat().st_size, "bytes")
with tempfile.TemporaryDirectory() as d:
    check_cli(Path(d))
    print("CLI passed")
    rules(Path(d))
    print("policy passed")
    if not args.fixture:
        isolation()
        print("local engine isolation passed")
    endpoints()
    print("endpoints passed")
    limits()
    print("limits and recovery passed")
times = []
for _ in range(100):
    start = time.perf_counter_ns()
    cli("version")
    times.append((time.perf_counter_ns()-start)/1e6)
print("version subprocess median ms", round(statistics.median(times), 3))
