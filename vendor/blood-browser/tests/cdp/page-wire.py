"""Private page transport: split headers, large bodies, replies and retirement."""
import json
import os
import socket
import struct
import subprocess
import sys
import time


def frame(kind, data, session=0):
    if not isinstance(data, bytes):
        data = json.dumps(data).encode()
    return struct.pack("<IBI", len(data) + 5, kind, session) + data


def command(seq, method, **params):
    return frame(1, dict(id=seq, method=method, params=params), 1)


def read(sock, n):
    data = bytearray()
    while len(data) < n:
        chunk = sock.recv(n - len(data))
        assert chunk, (len(data), n)
        data.extend(chunk)
    return data


def next_message(sock):
    while True:
        n, kind, session = struct.unpack("<IBI", read(sock, 9))
        data = read(sock, n - 5)
        if kind == 2:  # control updates to the front, not the client
            continue
        if kind == 0xF2:
            return ("ready", struct.unpack("<Q", data)[0])
        assert kind == 1 and session == 1
        value = json.loads(data)
        assert "error" not in value, value
        return value


def waits_on_wire(pid):
    """Linux: whether the main thread sleeps on its poller, not on a channel that other threads feed."""
    path = f"/proc/{pid}/wchan"
    for _ in range(100):
        where = open(path).read() if os.path.exists(path) else "0"
        if where in ("", "0") or "poll" in where:
            return True
        time.sleep(0.02)
    return False


def run(sock, pid):
    for i in range(1, 5):
        sock.sendall(frame(2, dict(op="open", url="about:blank", id="A" * 32,
                                   context="B" * 32, config={}, cookies=[], storage=[])))
        # Force a split after i header bytes by waiting for the previous
        # response. Then a body too big for a single reader buffer.
        big = command(2, "Runtime.evaluate", expression=" " * 65536 + "6*7")
        sock.sendall(frame(2, dict(op="attach", sid="cc"), 1) +
                     frame(2, dict(op="run")) + command(1, "Page.enable") + big[:i])
        assert next_message(sock)["id"] == 1
        sock.sendall(big[i:])
        reply = next_message(sock)
        assert reply["id"] == 2 and reply["result"]["result"]["value"] == 42

        # A script stops the page thread when the next command has only
        # begun: the reader thread takes over in the middle of it.
        if i == 3:
            late = command(8, "Runtime.evaluate", expression=" " * 40000 + "8")
            sock.sendall(command(7, "Runtime.evaluate", expression="alert('b');7") + late[:300])
            assert next_message(sock)["method"] == "Page.javascriptDialogOpening"
            sock.sendall(late[300:] + command(9, "Page.handleJavaScriptDialog", accept=True))
            assert next_message(sock)["id"] == 9
            assert next_message(sock)["method"] == "Page.javascriptDialogClosed"
            assert [next_message(sock)["id"], next_message(sock)["id"]] == [7, 8]

        # An ordinary navigation leaves the wire with the page thread.
        if i == 1:
            sock.sendall(command(20, "Page.navigate", url="data:text/html,<p>there"))
            while next_message(sock).get("id") != 20:
                pass
            sock.sendall(command(21, "Page.getFrameTree"))
            while next_message(sock).get("id") != 21:
                pass
            sock.sendall(command(22, "Page.disable"))
            while next_message(sock).get("id") != 22:
                pass
            assert waits_on_wire(pid)
            sock.sendall(command(23, "Page.enable"))
            assert next_message(sock)["id"] == 23

        # First out-of-band write. Neither the pending response nor the
        # clean marker may pass the writer while the dialog is closing.
        sock.sendall(command(3, "Runtime.evaluate", expression="alert('a');17"))
        assert next_message(sock)["method"] == "Page.javascriptDialogOpening"
        sock.sendall(command(4, "Page.handleJavaScriptDialog", accept=True))
        assert next_message(sock)["id"] == 4
        assert next_message(sock)["method"] == "Page.javascriptDialogClosed"
        assert next_message(sock)["id"] == 3
        sock.sendall(command(5, "Runtime.evaluate", expression="2") +
                     frame(0xF1, struct.pack("<Q", i)))
        assert next_message(sock)["id"] == 5
        assert next_message(sock) == ("ready", i)


if __name__ == "__main__":
    front, page = socket.socketpair()
    with front, page:
        front.settimeout(8)
        proc = subprocess.Popen([sys.argv[1], "__cdp-pool-page"], stdin=page)
        page.close()
        try:
            run(front, proc.pid)
            front.close()
            assert proc.wait(timeout=8) == 0
        finally:
            if proc.poll() is None:
                proc.kill()
                proc.wait()
    print("page wire: four dialog / close / reassign cycles passed")
