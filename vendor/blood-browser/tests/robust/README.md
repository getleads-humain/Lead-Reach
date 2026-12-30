# Robustness tests (Linux)

Run from repo root. Test tooling only: no fuzz entry point or instrumentation
in the shipping program. Use a disposable machine, not a production service.

```sh
BLOOD_KEEP_SYMS=1 timeout 600 blood build pkg/app --release -o /tmp/bb
BROWSER=/tmp/bb timeout 30 python3 tests/robust/test_runner.py
timeout 75 python3 tests/robust/run.py /tmp/bb --seed 1 --shard 1/4 --seconds 60
```

Shards are **one based**. Each round permutes the targets, then assigns
indices modulo n. Seeds are independent of timing and worker restarts. Use
`--cases N` to also cap case count and `--targets css,layout` to focus.
One JSON row per case (including seed, worker high-water RSS in bytes,
elapsed ms and result) in `out/robust/SEED-IofN/run.jsonl`. Use a new
`--out` per campaign. Re-run a saved failure with `--replay path.json`.

A socketpair carries Job/Output frames to the real `__worker` process.
64 jobs per process by default, one in flight. A trap, broken frame, >2 s
including transport, or >1,000 **decimal** MB (the page limit is 768 MB; it was 400 before 24436d00, and this 500) VmHWM ends the worker. The
next case gets a new one.
HWM includes previous jobs in the same batch; use `--batch 1` for attribution.
Rejections (bad syntax, script exceptions, etc.) are not crashes. The runner
saves first, then tries deletions in fresh workers preserving exit/trap or
limit. Reduction is bounded (first instance per signature and target,
200 attempts or `--shrink-seconds`, within the campaign deadline). A final
job may overrun the deadline by its watchdog. No reproduction in isolation
means the original stays. Run logs exclude reduction/replay probes.

`api` calls whatever `surface.json` lists (read from the binary by `python3
tests/robust/surface.py BIN`; run it again when bindings are added) on live
objects, with hostile values and callbacks that change the tree, detach buffers,
throw and re-enter. `program` builds whole scripts from a statement grammar.
Both put one statement on a line, and the reducer drops lines before characters.

Input routes: network bytes via labeled data: navigations, inline HTML/CSS
and SVG through screenshot, JS and JSON/regexp via Evaluate, module script
elements, Job cookies, selector and extraction options. Media edits start
from local corpus assets or generated containers and use img and @font-face.
ICO and AVIF also exercise unsupported-image rejection; the linked image
package advertises PNG/JPEG/GIF/WebP/BMP/QOI/PPM. OTTO, TTC and specialized TTF cases also use
generated fixtures from pkg/fonts, including CFF and CFF2. A generated case is not evidence that all
its content decoded. Random network destinations use a closed local proxy;
file URLs are disabled.

## Network, adversarial and endurance runs

Python 3.11+ with the same dependencies as tests/net/local.py (cryptography,
h2, brotli, zstandard). Every server binds loopback and has a fresh port.
`http1,h2,tls` are part of the default rotation. H2 negotiates ALPN with a
temporary test certificate, waits for a request stream, then sends raw
frames. TLS tests send records after ClientHello. An unanswered fixture
doesn't count as a successful run. Wire failures include the actual bytes
(base64) and are minimized as bytes.

```sh
timeout 150 python3 tests/robust/hostile.py /tmp/bb
timeout 580 python3 tests/robust/oneshot.py /tmp/bb --shard 1/4               # every built-in on one huge value
timeout 625 python3 tests/robust/soak.py /tmp/bb --seconds 600 --workers 3 --recycle 5000
```

Three more, for the front door and for the garbage collector:

```sh
timeout 75 python3 tests/robust/frontdoor.py /tmp/bb --seconds 60          # raw HTTP to serve, DevTools socket
timeout 900 tests/robust/stress.sh /tmp/bbgc                               # a build that collects all the time
timeout 75 python3 tests/robust/run.py /tmp/bbgc --targets api,program,script,canvas,module,js
timeout 75 python3 tests/robust/differ.py /tmp/bb /tmp/bbgc --seconds 60   # same scripts, same results?
```

The worker tests need a real release, not DWARF line tables. On Linux,
`BLOOD_KEEP_SYMS=1` keeps the linker's function names for stacks and
sampling. Use `--symbols` for line attribution (`STRESS_LINES=1` for
stress.sh) on a larger machine. A full-symbol release can exhaust a 16 GiB
build VM on its own. For a one-off checkout, `BLOOD_QUERY_V2_COLD=1`
also skips saving incremental build state. See [measurements](../buildtime/README.md).

The control protocols (DevTools, WebDriver Classic, BiDi) have a fuzzer of their own, some twenty times
faster than frontdoor.py's DevTools part: one browser for many sessions, commands in bursts, parameters
from the code and the standards, ids from the answers. Page processes write their traps to /dev/null; with
sudo and strace it reads them there for the report. `--self-test` first proves that a lost page is seen.

```sh
timeout 30 python3 tests/robust/control.py /tmp/bb --self-test
timeout 120 python3 tests/robust/control.py /tmp/bb --seconds 70 --shard 1/3
timeout 60 python3 tests/robust/control.py /tmp/bb --replay tests/robust/found/*.json     # what it found before
```

Hours of ordinary use, by all four kinds of client at once, on the generated corpus and the framework apps
(`node tests/corpus/generate.mjs`, `tests/corpus/apps/build.sh`):

```sh
nohup python3 tests/robust/endurance.py /tmp/bb --hours 4 --log soak.jsonl > soak.txt &
python3 tests/robust/endurance.py --report soak.jsonl                                     # at any time
```

A release build with symbols can take 14 GB: don't run tests beside it on a
16 GB machine.

hostile.py runs named generators (optional positional subset) once each
with fresh workers and short inner deadlines. A clear rejection or partial
output is acceptable, an external kill is not. Missing bindings are reported
separately. Bodies expanding past the net limit use 64 MiB + 1 byte. Large
cases are reproducible by name, not checked into git.

Its `growth-N`, `large-*`, `re-*` and `leaf-*` cases (limits.py) each broke
something once: loops that pile up one kind of object, pages with a hundred
thousand of something, every way a function can re-enter the engine, and what
runs at the deepest level of that. They take `--shard i/n` too.

## The limits, and where they are

| What | Limit | Where |
|---|---|---|
| Process, while scripts run | 768 MiB resident: first a collection, then an error no script can catch | `Runtime.weigh`, engine/js/call.blood |
| One copy, parse or JSON string | refused with a RangeError when it wouldn't fit in that | `Runtime.room`, same file |
| JavaScript heap | 256 MiB | `page_runtime.blood` |
| Script stack | 16,384 frames; 640 nested runs through natives over all frames of a page, which is 320 levels of `forEach`, and 92 in an unoptimized build; going on with a generator counts as one too. The RangeError can be caught. `tests/smoke/depth.mjs` recurses through 58 kinds of natives in every mode of the program, with layout and parsers called at the deepest point, on a stack of 6 MB. The worst (constructors, `Symbol.toPrimitive`, iterators, `eval`) need 4.1 MB of the usual 8 (24 December, x86-64) | `native_limit`, engine/js/runtime.blood; `NATIVE_DEPTH`, app/render.blood |
| Canvas pixels of a document | 512 MiB, then canvases stay empty | `cv_room`, canvas_context.blood |
| Requests under way in a page | 10,000, then they fail at once | `MAX_OPEN`, engine/web/loader.blood |
| Nodes from one parser | 1,000,000, then the input ends (note) | `html.Options.max_nodes` |
| Boxes | 250,000, or 100,000 in a tree of over 600,000 nodes, then the page ends (note) | `layout.Options.max_boxes` |
| Text in layout | 4 MB, then the page ends (note) | `MAX_TEXT`, layout/prep.blood |
| Selector work in one style pass or query | 60 million compounds, then far matches are lost | `ALL`, css/match.blood |
| Glyphs a font lookup skips | 512 | `SKIPS`, fonts/otl.blood |

## Collecting garbage while a native waits

Natives keep values in Blood variables that the collector can't see. While one waits for a script it
called (`forEach`, `addEventListener`, getters), all it can hold was allocated before that call, and
nothing moves. So `Runtime.collect_young` keeps every older cell, reachable or not, and frees only what
the running script has made (`Entry` in engine/js/heap.blood). What one turn of a loop leaves is old for
the next: loops over callbacks put their values on the runtime's stack and use `call_rooted` instead, so
that everything can go. Web objects the native may know by number are kept by the age of their state.

soak.py starts and stops its own service, cycles a fixed ten-job mix, checks
HTTP responses, periodically reconnects, and samples RSS, FD count, worker
PIDs, zombie state and windowed latency every half second. It cross-checks
worker losses with /metrics. Watch out/robust/soak.jsonl. Alerts: sustained
zombie across samples, >16 extra FDs or >64 MB extra RSS per PID after
warmup, >500 MB RSS, >2 s responses or failed requests. Run with both long
worker lifetimes (retention) and default recycling (process churn).

## Pages that change, load, and slow inputs

```sh
timeout 100 python3 tests/robust/churn.py /tmp/bb --seconds 80 --shard 1/6     # frames, workers, streams come and go; --only css|canvas for numbers
python3 tests/robust/churn.py /tmp/bb --replay out/robust/churn/*.json          # what it found
python3 tests/robust/flood.py /tmp/bb                                           # 5,000 pages in a row, 200 at a time, 1,500 dropped sessions: 11 minutes
timeout 110 python3 tests/robust/scale.py /tmp/bb --shard 1/8                    # which 100 KB takes over a second, and how it grows
```
