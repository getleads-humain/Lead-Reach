"""One real blood-browser __worker. No in-process mocks, one outstanding job."""
import json
import os
from pathlib import Path
import select
import socket
import struct
import subprocess
import tempfile
from time import monotonic

# A page may have 768 MB before its scripts are stopped (PAGE_LIMIT in call.blood), and the goal is 1 GB for all of it.
LIMIT = 1_000_000_000
# What `serve` gives its workers by default (app.pool): address space, not memory in use, which LIMIT watches.
OUTPUT, DATA = 268_435_456, 1_073_741_824 * 4 + 2_147_483_648
SECONDS = 2
U32 = struct.Struct('<I')


def memory(pid):
    try:
        for line in Path(f'/proc/{pid}/status').read_bytes().splitlines():
            if line.startswith(b'VmHWM:'):
                return int(line.split()[1]) * 1024
    except (FileNotFoundError, ProcessLookupError):
        pass
    return 0


class Large(Exception):
    pass


class Worker:
    def __init__(self, binary):
        self.err = tempfile.TemporaryFile()
        with_child, child = socket.socketpair()
        self.sock = with_child
        with child:
            self.proc = subprocess.Popen(
                [binary, '__worker', str(OUTPUT), str(DATA)], stdin=child,
                stdout=subprocess.DEVNULL, stderr=self.err)
        self.count = 0
        self.sock.setblocking(False)
        self.peak = 0
        self.until = monotonic() + 5
        try:
            if self.read(4) != bytes(4):
                raise ValueError('missing worker handshake')
        except BaseException:
            self.close()
            raise

    def close(self):
        self.sock.close()
        if self.proc.poll() is None:
            self.proc.kill()
        self.proc.wait(timeout=60)  # a loaded machine reaps slowly
        self.err.close()

    def check(self):
        self.peak = max(memory(self.proc.pid), self.peak)
        if self.peak > LIMIT:
            raise Large()
        if monotonic() > self.until:
            raise TimeoutError()

    def ready(self, send):
        while True:
            self.check()
            r, w, _ = select.select([] if send else [self.sock],
                                    [self.sock] if send else [], [], .01)
            if r or w:
                return

    def read(self, n):
        b = bytearray()
        while len(b) < n:
            self.ready(False)
            part = self.sock.recv(min(n - len(b), 131072))
            if not part:
                raise EOFError()
            b.extend(part)
        return b

    def ask(self, job, seconds):
        """One answer with its body. For tools; the fuzzer uses job()."""
        self.until = monotonic() + seconds
        raw = json.dumps(job).encode()
        buf = memoryview(U32.pack(len(raw)) + raw)
        while buf:
            self.ready(True)
            buf = buf[self.sock.send(buf):]
        frame = self.read(U32.unpack(self.read(4))[0])
        end, = U32.unpack_from(frame)
        return json.loads(frame[4:4+end]), bytes(frame[4+end:])

    def job(self, job):
        raw = json.dumps(job, ensure_ascii=False, separators=(',', ':')).encode()
        buf = memoryview(U32.pack(len(raw)) + raw)
        self.count += 1
        self.peak = 0
        start = monotonic()
        self.until = start + SECONDS
        result = {}
        try:
            while buf:
                self.ready(True)
                n = self.sock.send(buf)
                if not n:
                    raise EOFError()
                buf = buf[n:]
            size, = U32.unpack(self.read(4))
            if not 4 <= size <= 100_000_000:
                raise ValueError('invalid frame size')
            frame = self.read(size)
            self.check()
            end, = U32.unpack_from(frame)
            head = json.loads(frame[4:4+end])
            result.update(status=head['fail'], message=head['message'][:160],
                          notes=[x[:100] for x in head['notes'][:2]],
                          size=size-4-end, http=head['status'])
            if head['fail'] == 'Internal' or "isn't built yet" in head['message'] or head['message'] == "the job didn't decode":
                result['bug'] = head['fail']
        except Large:
            result['bug'] = 'memory'
        except TimeoutError:
            result['bug'] = 'slow'
        except (ConnectionError, EOFError, ValueError, KeyError, RecursionError) as e:
            try:
                status = str(self.proc.wait(timeout=.15))
            except subprocess.TimeoutExpired:
                status = 'protocol'
            err = os.pread(self.err.fileno(), 2048, 0).decode(errors='replace')
            result.update(bug='exit:' + status, error=err or repr(e))
        return dict(result, ms=round(1000 * (monotonic()-start), 2), peak=self.peak)


class Pool:
    def __init__(self, binary, batch):
        self.binary = binary
        self.batch = batch
        self.worker = None

    def close(self):
        if self.worker:
            self.worker.close()
            self.worker = None

    def run(self, job):
        if not self.worker:
            self.worker = Worker(self.binary)
        outcome = self.worker.job(job)
        if 'bug' in outcome or self.worker.count >= self.batch:
            self.close()
        return outcome
