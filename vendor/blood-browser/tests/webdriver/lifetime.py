"""Cross the front's 256-slot recycling threshold and disconnect without session.end."""
import json
from pathlib import Path
import re
import subprocess
import sys
import time

import websocket

proc = subprocess.Popen([str(Path(sys.argv[1]).resolve()), "serve", "--webdriver", "--port=0"],
                        stderr=subprocess.PIPE, text=True)
cycles = int(sys.argv[2]) if len(sys.argv) > 2 else 300
try:
    line = proc.stderr.readline()
    port = re.search("WebDriver listening on .*:([0-9]+)", line)[1]
    started = time.monotonic()

    def connect():
        return websocket.create_connection(f"ws://127.0.0.1:{port}/session",
                                           suppress_origin=True, timeout=5)

    def send(ws, i, method, **params):
        ws.send(json.dumps(dict(id=i, method=method, params=params)))

    def expect(ws, i):
        reply = json.loads(ws.recv())
        assert reply["id"] == i and reply["type"] == "success", reply
        return reply["result"]

    def rss():
        for row in Path(f"/proc/{proc.pid}/status").read_text().splitlines():
            if row.startswith("VmRSS:"):
                return int(row.split()[1])

    # Exhausts the session limit if dropped sockets leave their drivers alive.
    for _ in range(20):
        client = connect()
        send(client, 1, "session.new", capabilities={})
        expect(client, 1)
        client.close()

    ws = connect()
    try:
        send(ws, 1, "session.new", capabilities={})
        expect(ws, 1)
        send(ws, 2, "browsingContext.getTree")
        original = expect(ws, 2)["contexts"][0]["context"]
        # Unlike getRealms (which may fall back to a live page query), a
        # replay comes only from the front's inventory. The initial realm
        # must already be there before we race a second page process.
        send(ws, 8, "session.subscribe", events=["script.realmCreated"])
        event = json.loads(ws.recv())
        assert event.get("method") == "script.realmCreated" and event["params"]["context"] == original, event
        ticket = expect(ws, 8)["subscription"]
        send(ws, 9, "session.unsubscribe", subscriptions=[ticket])
        expect(ws, 9)
        before = rss()
        samples = []
        for n in range(cycles):
            send(ws, 3, "browsingContext.create", type="tab")
            tab = expect(ws, 3)["context"]
            assert tab != original
            send(ws, 4, "script.getRealms")
            realms = expect(ws, 4)["realms"]
            assert {r["context"] for r in realms} == {original, tab}, (n, original, tab, realms)
            if n % 32 == 0:
                send(ws, 5, "script.evaluate", expression="new Promise(()=>{})",
                     target={"context":tab}, awaitPromise=True)
            send(ws, 6, "browsingContext.close", context=tab)
            if n % 32 == 0:
                err = json.loads(ws.recv())
                assert err["type"] == "error" and err["id"] == 5, err
            expect(ws, 6)
            if (n + 1) % 128 == 0:
                samples.append(rss())
        send(ws, 7, "script.getRealms")
        assert [r["context"] for r in expect(ws, 7)["realms"]] == [original]
        send(ws, 8, "session.end")
        expect(ws, 8)
        print(f"{cycles} tabs; front RSS {before} -> {rss()} KiB; {time.monotonic()-started:.2f} s")
        if cycles >= 1280:
            # Warm the bounded free lists first. Allow noise but reject one
            # 8 KiB buffer retained per tab over another 1024 cycles.
            print("front RSS every 128 tabs (KiB):", samples)
            assert max(samples[9:]) - samples[1] < 8192, samples
    finally:
        ws.close()
finally:
    proc.terminate()
    proc.wait(5)
