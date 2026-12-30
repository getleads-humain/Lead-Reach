"""Isolated Linux Secret Service end-to-end MCP regression (synthetic only)."""
import asyncio
import os
import secrets
import subprocess
import sys
import tempfile
import threading
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import mcp

BIN = str(Path(sys.argv[1]).resolve())
received = {"ok": False}


class LoginFixture(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, body):
        self.send_response(200)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self.reply(b'<form action="/login" method="post"><input id="p" name="p" type="password"><button>go</button></form>')

    def do_POST(self):
        body = self.rfile.read(int(self.headers["content-length"])).decode()
        received["ok"] = urllib.parse.parse_qs(body).get("p") == [self.server.password]
        self.reply(b"<h1>Welcome</h1>" if received["ok"] else b"<h1>Denied</h1>")


def fail(message):
    # Never include captured subprocess data: an implementation failure might
    # place a credential there.
    raise AssertionError(message)


async def call(client, credential, tool, **arguments):
    result = await client.call_tool(tool, arguments)
    text = "".join(getattr(item, "text", "") for item in result.content)
    if credential in text:
        fail("credential leaked to MCP result")
    return result


async def exercise(base, secret, home, data, runtime, wrong_origin=False):
    env = {
        "HOME": home,
        "XDG_DATA_HOME": data,
        "XDG_RUNTIME_DIR": runtime,
        "DBUS_SESSION_BUS_ADDRESS": os.environ["DBUS_SESSION_BUS_ADDRESS"],
    }
    granted = "http://127.0.0.1:1" if wrong_origin else base
    params = mcp.StdioServerParameters(
        command=BIN,
        args=["mcp", "--allow-private-networks", "--secret-service", "STORE157=" + granted],
        env=env,
    )
    async with mcp.Client(params, read_timeout_seconds=12) as client:
        assert not (await call(client, secret, "goto", url=base + "/")).is_error
        fill = await call(client, secret, "fill", selector="#p", secret="STORE157")
        if wrong_origin:
            assert fill.is_error
            assert (await call(client, secret, "fill", selector="#p", secret="service:STORE157")).is_error
            return
        assert not fill.is_error
        assert not (await call(client, secret, "click", role="button", name="go")).is_error
        # The fixture's posted-value boolean is the success signal.
        await call(client, secret, "wait", ms=150)
        assert (await call(client, secret, "fill", selector="#p", secret="service:STORE157")).is_error


def child_mode(base):
    secret = sys.stdin.read()
    if not secret or len(secret) > 4096:
        fail("invalid synthetic test credential")
    with tempfile.TemporaryDirectory(prefix="issue157-keyring-") as root:
        home, data, runtime = (os.path.join(root, part) for part in ("home", "data", "runtime"))
        for directory in (home, data, runtime):
            os.makedirs(directory)
        env = os.environ | {"HOME": home, "XDG_DATA_HOME": data, "XDG_RUNTIME_DIR": runtime}
        # Parse only known daemon exports in memory; do not source shell output.
        daemon = subprocess.run(
            ["gnome-keyring-daemon", "--unlock", "--components=secrets"],
            input=b"test-password-157", stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            env=env, timeout=10, check=True,
        )
        for line in daemon.stdout.decode().splitlines():
            if "=" in line:
                key, value = line.split("=", 1)
                if key == "GNOME_KEYRING_CONTROL":
                    os.environ[key] = value
        stored = subprocess.run(
            ["/usr/bin/secret-tool", "store", "--label=issue157", "blood-browser", "STORE157", "origin", base],
            input=secret.encode(), stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            env=env, timeout=10,
        )
        if stored.returncode:
            fail("could not store synthetic keyring item")
        # Keep one MCP process open, then replace the disposable item's value.
        # A later fill must use only the startup cache, not contact Secret Service.
        async def cached_after_change():
            params = mcp.StdioServerParameters(
                command=BIN,
                args=["mcp", "--allow-private-networks", "--secret-service", "STORE157=" + base],
                env=env,
            )
            async with mcp.Client(params, read_timeout_seconds=12) as client:
                assert not (await call(client, secret, "goto", url=base + "/")).is_error
                changed = subprocess.run(
                    ["/usr/bin/secret-tool", "store", "--label=issue157-changed", "blood-browser", "STORE157", "origin", base],
                    input=b"changed-synthetic-value", stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                    env=env, timeout=10,
                )
                assert not changed.returncode
                fill = await asyncio.wait_for(
                    call(client, secret, "fill", selector="#p", secret="STORE157"), timeout=1
                )
                assert not fill.is_error
                assert not (await call(client, secret, "click", role="button", name="go")).is_error
                await call(client, secret, "wait", ms=150)
        asyncio.run(exercise(base, secret, home, data, runtime))
        asyncio.run(cached_after_change())
        asyncio.run(exercise(base, secret, home, data, runtime, wrong_origin=True))
        # An unavailable first grant consumes the bounded startup lookup time.
        # MCP must still initialize; the later grant stays unavailable instead
        # of making ordinary tools or the process fail to start.
        async def exhausted_budget():
            params = mcp.StdioServerParameters(
                command=BIN,
                args=[
                    "mcp", "--allow-private-networks",
                    "--secret-service", "MISSING157=" + base,
                    "--secret-service", "STORE157=" + base,
                ],
                env=env | {"DBUS_SESSION_BUS_ADDRESS": "unix:path=/nonexistent/issue157-bus"},
            )
            async with mcp.Client(params, read_timeout_seconds=12) as client:
                assert not (await call(client, secret, "goto", url=base + "/")).is_error
                fill = await asyncio.wait_for(
                    call(client, secret, "fill", selector="#p", secret="STORE157"), timeout=1
                )
                assert fill.is_error
        asyncio.run(exhausted_budget())


def main():
    if len(sys.argv) == 4 and sys.argv[2] == "--child":
        global BIN
        BIN = str(Path(sys.argv[1]).resolve())
        child_mode(sys.argv[3])
        return
    secret = "synthetic-" + secrets.token_hex(16)
    server = ThreadingHTTPServer(("127.0.0.1", 0), LoginFixture)
    server.password = secret
    thread = threading.Thread(target=server.serve_forever)
    thread.start()
    try:
        base = f"http://127.0.0.1:{server.server_port}"
        child = subprocess.run(
            ["dbus-run-session", "--", sys.executable, __file__, BIN, "--child", base],
            input=secret.encode(), stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=45,
        )
        if child.returncode:
            fail("isolated keyring/MCP child failed")
        if secret.encode() in child.stdout + child.stderr:
            fail("credential leaked to child output")
        assert received["ok"]
    finally:
        server.shutdown()
        thread.join()
    print("secret-service end-to-end pass")


if __name__ == "__main__":
    main()
