# Fixed cost (internal diagnostics, not Chromium results)

No 237-byte input was supplied or checked in. Lock this substitute at 237 bytes,
including the newline; default 1280×720 DPR 1, JS enabled but no script.
Medium is 48 events with two stylesheets, one classic external script and seven
distinct image URLs. Require its JS-created text and count all HTTP requests.
The small case should **not** enter a JS realm. Both are served over loopback,
no page-cache reuse. We warm the machine's font index and executable cache,
not the process, for CLI. Warm is one worker, serial, persistent HTTP client.

These inputs check fixed costs: end-to-end timers, process and I/O startup,
font lookup, output and PNG. Style, layout and script engine costs have their
own benchmarks (tests/stylespeed, bench/js). Bench only times the calls at
their boundary. No benchmark-specific engine switches.

    export PATH=$HOME/.blood/bin:$PATH
    mkdir -p out
    blood build app.main -o out/after
    python3 bench/fixed/run.py out/before out/after --out out/fixed.jsonl

One or more binaries; alternate each round for 30 rounds after two untimed
warmups per cell. Verify exact decoded RGBA or Markdown, then byte stability
per build, including the separately timed JSON-envelope diagnostic runs.
Python uses CLOCK_MONOTONIC. `us` includes spawn, output to a pipe and wait
for exit or the HTTP round trip. Stages are microseconds inside the render,
can overlap (e.g. event wait and first byte), and are not additive.

## Attribution

Use single-URL `--timings` separately from the wall runs. With
`BLOOD_TRACE_CLI=1` this mode also writes two monotonic timestamps to stderr,
at main entry and after output. Spawn in the harness includes Python process
setup and the loader; exit includes writing the trace, closing pipes and
reaping. Neither includes HTTP navigation. "io start" ends when the worker
receives the live handle, not when the other thread first starts to poll.
"font scan span" runs from enqueue to consuming the list; "font decode" is
separate. "ua sheet" is inside page setup. "bindings" is inside script;
"realm" counts Runtime.new before swapping the page into the VM. No realm
or bindings stage means neither constructor ran.

Base: 3835134 on the 8-vCPU VM, Linux x86-64, Blood 0.0.21, installed lab
fonts. For hotspot discovery (not timing the benchmarks):

    url="file://$PWD/bench/fixed/small.html"
    strace -fc out/fixed-base screenshot "$url" >/dev/null
    strace -f -e openat out/fixed-base markdown --html '<p>hello</p>'
    blood build app.main --symbols -o out/fixed-symbols
    # perf available with user sampling privileges:
    perf record --no-buildid -e cpu-clock:u -F 3000 -- bash -c \
      'for i in {1..120}; do out/fixed-symbols screenshot file://$PWD/bench/fixed/small.html >/dev/null; done'
    perf report --stdio --no-children --sort=dso,symbol
    sh ~/blood-src/tools/prof/build.sh "$PWD/out/prof"
    PROF_DIR="$PWD/out/prof" blood profile app.main --release --sample \
      --sampler sigprof --runs 30 --warmup 2 --limit 40 -- screenshot "$url" -o out/probe.png

Here perf_event_paranoid=4: used the installed linux-tools 6.8 perf executable
with sudo for the recorder only, setpriv back to the regular user and set
HOME and XDG_CACHE_HOME for the measured shell (wrong HOME profiles rebuilding
the index). Warm index, 3K cpu-clock:u samples, none lost: 34.49% in
deflate.links_add_slab_16_k5, 4.19% bind.unsigned, 3.09% image.png.encode,
3.01% deflate.lazy_stretch, 2.30% bind.unpack_buf and 2.30% try_same_row_tag.
Blood profile mapped only 15 SIGPROF samples: encode, fstatat, over_span
and the same DEFLATE function got two each. strace counted 859 newfstatat
calls per file screenshot; even literal inline Markdown opened both resolver
files. Time under strace is not useful as a speed measurement.

## Reproducing paired builds

Unrelated merges change both performance and pixels. Compare on the same
engine tree. Base = 3835134; after = 576736d plus the second bench series
from 94f323a through 7005c4d (first-parent merge 94f323a itself excluded).
Both are default release builds, with the same compiler and font files:

    here=$PWD
    tmp=$(mktemp -d)
    git worktree add --detach "$tmp" 3835134
    (cd "$tmp" && blood pkg fetch && blood build app.main -o "$here/out/fixed-base")
    git -C "$tmp" switch --detach 576736d
    git diff 94f323a 7005c4d -- pkg tests/service | git -C "$tmp" apply -
    (cd "$tmp" && blood build app.main -o "$here/out/fixed-v3")
    git diff 94f323a 7005c4d -- pkg tests/service | git -C "$tmp" apply -R -
    git worktree remove "$tmp"
    python3 bench/fixed/cache_test.py out/fixed-v3
    timeout 240 python3 bench/fixed/run.py out/fixed-base out/fixed-v3 --out out/pairs.jsonl
    python3 bench/fixed/report.py out/pairs.jsonl

Use a fresh destination. The runner gives each binary its own empty XDG cache
and primes it before comparisons: the optimized font index format is v2; a
shared path would continually evict the other build. This measures **new
processes**, not installation or rebuilding the font cache. Worker recycling
is set to 10,000 pages for steady state. A signal deadline bounds a blocking
subprocess wait to avoid the backoff sleeps in Python's timed wait. No other
browser or special render flags. Text skips seven image loads by design; the
medium PNG must load all ten subresources. The CSS-only small document must
not pay the JS setup costs which the scripted medium one needs.

The worker cache is local to one process. It cannot be used until an ordinary
font scan returns the same ordered file list (path, device, inode, size,
mtime and ctime). No caching of shaped text, faces, Web fonts, cookies,
script state, responses or pixels; the local font file byte budget is 8 MiB.
A changed list discards the snapshot and requests a fresh index. The test
replaces a font with the same mtime and size but a different inode and also
checks deletion and restoration.

Two 30-round runs are retained, including the first one with substantial
server and process startup noise. [Threaded table](results/threaded.md)
([raw](results/threaded.jsonl)) uses Python's ThreadingHTTPServer. The
[prepared table](results/prepared.md) ([raw](results/prepared.jsonl))
uses the same payloads and port with `--prepared`: static response bytes
and one selector thread for all connections, removing thread creation per
connection from the server. These are **not idle-machine comparisons**.
The timings table exposes setup inside `--timings` runs; the ordinary
single-URL CLI skips the option parser when no flags are requested. See
also the first-byte, wait and teardown rows. Timers may overlap.

strace of the same file screenshot on fixed-v3: 339 newfstatat calls vs
859 originally, 54 vs 56 opens. The resolver files are no longer opened.
The sparse path traded bytes for latency (14,727 → 26,328 bytes small).
At a higher density of edges use the existing level-1 compressor directly
on RGBA, retaining the adaptive image encoder for dense images. The medium
output was 158,544 → 168,263 bytes. This is not a universal compression
improvement. Startup control alone varied from 1.324 to 3.798 ms median
between runs. Neither CLI latency target was met in those runs.

[Single-CPU control](results/pinned.md) ([raw](results/pinned.jsonl)):
also ran the entire prepared-server diagnostic under `taskset -c 0` on
the same 8-vCPU VM, testing whether avoiding migrations helps. It did
not meet either goal; CPU steal was still 6.3% over the interval. Use
`--prepared` with run.py to select the prebuilt responses. The raw rows
record allowed CPUs, i.e. 1 under this affinity. The normal case is 8.
Do not compare timings across the three trials as if the VM were stable.

## Second pass (provisional)

[Paired stage and wall times](results/second.md) · [raw measurements](results/second.jsonl).
Use release builds of **d9c005ac** and **82893048**, respectively, as
the two arguments to run.py with `--prepared`. The top-level commit in
this JSONL is the harness checkout when it ran; identify the builds by
the binary hashes and the revisions above. Same fixtures and viewport.
The VM lost 26.7% CPU time to steal during measurement. Do not rank the
builds by these timings or compare wall times with the earlier host
conditions. Both renderers reproduced the same pixels and Markdown.

* For warm workers, re-stat the previous configuration inputs, directory
  identities and selected system file list. Replay neither fontconfig XML
  nor directory walks when none changed. Any miss or incomplete snapshot
  takes the full scan. In cache_test.py insertion and deletion in the
  directory, config edits and same-mtime replacement must all invalidate.
  Small worker font-index median: 1,950 → 552 µs. **Cold discovery remains
  expensive**, 4,581 → 4,592 µs here; the change targets reuse.
* A JS realm no longer builds and indexes an unused UA sheet in its
  placeholder host. Real documents index UA and author rules in one pass.
  Medium worker Runtime.new: 1,120 → 606 µs, while bindings cost 456 → 512 µs.
  As before, small has no realm. Only the original built-in sheet can be
  moved to a new worker job; there is no author CSS, index, script or
  document reuse. The small warm UA timer falls below microsecond resolution.
* For common styled outputs the page thread prepares the UA sheet while
  the poller starts. **ua prepare is inside io start**, not an additional
  cost. A near-zero ua sheet row does not mean cold parsing became free.
  Small CLI PNG io start: 3,260 → 3,190 µs including 687 µs UA preparation.
  Medium CLI PNG io start regressed (2,743 → 4,396 µs).
* Opaque sparse PNGs use RGB spans, with an RGBA restart at the first
  nonopaque pixel. The small PNG changed from 22,693 to 19,411 bytes at
  this revision. Encoding medians were 437 → 362 µs warm, 1,174 → 1,225 µs
  CLI. The earlier 26,328-byte image used a different rasterizer revision.
  Re-encoding that saved RGBA surface with the new encoder in isolation
  gave 22,527 bytes and the same decoded pixels. The medium pair was
  139,180 bytes each. A subsequent integration with stylespeed uses the
  balanced filtered encoder for ordinary nonsparse/transparent shots and
  keeps the span path for sparse opaque surfaces. Don't attribute the
  paired run to that later combined build.
