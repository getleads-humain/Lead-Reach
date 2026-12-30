# Warm service checks

By default `blood-browser serve` starts warm workers (online CPU count
capped at eight). On Linux the automatic pool can run up to three
isolated page processes per resident slot. Extra slots require a queue
and running network pages. They are separate processes, not concurrent
pages in one JS heap. Size memory accordingly. Explicit `--workers N`
remains a hard cap unless `--in-flight M` is set higher (maximum 64).
Use `--workers 8 --in-flight 24` to exercise the Linux eight-core
policy explicitly. `--warm-workers` is still accepted; `--cold-workers`
restores four fixed workers, per-page I/O tasks and buffered responses.
On Linux the supervisor samples each busy process's CPU time every 6 ms
under that pressure. A network page that spent at least 7/8 of an interval
off CPU permits another render. New tickets, failed clock reads and stale
samples don't count. This estimates stalls; it can't distinguish every cause
of a sleeping or descheduled task. Trailing idle slots retire after five seconds. The client FIFO, ticket
table and incremental byte charges avoid full connection scans on hot
paths. Deadlines are still checked in the pool and at client expiry.

Use a release build for each revision. In warm mode the network task
starts with the worker. Each page still constructs and closes its own Page, realms, DOM,
storage, cookie jar, permissions and event state. ParkPage removes pending
work and non-idle sockets. BeginPage is the ordered boundary: it drains any
remaining events ahead of a fresh seed and clock. A compatible named
session on its previous worker may keep DNS, idle HTTP/TLS connections,
TLS client tickets and the in-memory HTTP cache. The supervisor names the
last *committed request* using its own serial, not a string from the
client. Failed jobs, anonymous jobs, proxies, insecure jobs, user headers,
a different ticket or a policy mismatch do not get this reuse. Portable
cookie and bounded HTTP snapshots still follow a session after a worker
moves or is recycled. Requests never wait for a particular worker.

    python3 -B tests/service/check.py BIN --core
    python3 -B tests/service/warm.py BIN --reuse
    WARM_OPT=1 WARM_PIN=1 WARM_JOBS=5 tests/service/equal.sh --generated BASE NEW

The second command counts actual loopback connections as well as requests,
including forced recycling, then exercises inline HTML, HTTP, named sessions
and a 25 ms delayed origin. This is a Python client smoke test, not the
Chromium comparison. With --reuse, it requires one connection for ten
same-session uncached GETs in one process, and four with forced replacement
every three pages in this test sequence.

The equality check uses two services, a common local origin, clock, seed,
viewport and an unmodified generated corpus. It compares raw Markdown,
text, links and decoded pixels plus a render bundle (pixels, Markdown,
text, HTML, title, every element's geometry and 22 computed properties,
and visible text). Missing fields count as failures. Pinning uses a single
worker per lane and fixed page assignments so both sides see identical
request histories. The unpinned test exercises the dispatcher as well.
Check an A/A control too. With scripts enabled, timer callbacks can
change order and animation frames may differ; even with scripts off SVG
text can depend on which system faces a worker already loaded. A fixed
clock and RNG seed alone do not eliminate these effects. Keep every
difference visible, and do not infer a production pass from a smoke test.

    WARM_OPT=2 WARM_PIN=1 WARM_JOBS=5 tests/service/equal.sh --generated BASE NEW NEW

To test the scheduler too, omit WARM_PIN, use WARM_RESIDENT for the
starting size and set WARM_BURST on the candidate.

## Raw response path and content caches

The worker writes the framing metadata separately from bodies of at
least 16 KiB. On Linux in warm mode, raw bodies of at least 128 KiB
travel from the worker socket through a pipe into an anonymous memfd
using splice. The supervisor validates frame size, deadline, memory
and metadata **before** sending success, then sends from the file using
sendfile. No worker gets a writable descriptor to another response.
A slow or disconnected peer doesn't hold a page slot. JSON conversion,
small responses, CLI batches, non-Linux systems and unavailable memfd
or pipe setup use normal buffers. This avoids a user-space body copy
in the supervisor; the renderer still writes the bytes to the socket.
This is not a zero-copy claim for the whole kernel or request path.

Only a matching committed session retains author parse data. CSS needs
exact text, base URL and quirks; fonts need exact file bytes, then get
fresh rule and family metadata. Both are bounded by entry count and
estimated weight and neither bypasses normal network policy. No runtime
or mutable object is shared. Worker script parsing belongs to jsperf;
no compiled bytecode sharing is enabled here.

    python3 -B tests/service/check.py BIN --core --warm-workers
    python3 -B tests/service/relay.py BIN
    python3 -B tests/service/assets.py BASE NEW
    python3 -B tests/service/warm.py BIN --reuse --burst 24 --count 768

The no-store sheet/font fixture compares actual pixels after changing
the sheet, the font and the session, and verifies that the HTTP requests
still occur. Synthetic timings include the client and are not production
throughput claims. Report any timing comparison with its A/A spread.

## Checking capacity

    python3 -B tests/service/elastic.py BIN

The loopback test holds document responses until every permitted slot
is busy with another client queued. It also checks connection counts
with and without the rollback flag.
