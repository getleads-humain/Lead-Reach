# Cold JS benchmarks

From the repository root, Node 24, Python 3 and the workspace Blood toolchain:

    python3 bench/js/run.py --fetch > /tmp/current.tsv
    python3 bench/js/run.py --local -n 3 loops dense
    blood profile jsbench.main --release --lines --no-checksum -- 50 bench/js/kernels/fib.js

First command downloads external test inputs only (checks fixtures.lock digests;
they are not committed). Omit --fetch thereafter. --local requires none.
--no-build reuses out/jsbench. Exit 1 for any failed comparisons; keep those
rows, don't average them in. For history, save TSVs under history/<engine
revision>.tsv and note machine or protocol changes here.

One eval per fresh process and realm, median of five by default. No warmup
or cross-run script cache. Time source to completion including parse, link,
lazy compilation and GC, not process startup, file I/O, context creation,
setup or result conversion. Node uses vm.runInContext in a plain global
(DONT_CONTEXTIFY); jitless is the same command with --jitless. b/j and b/n
are Blood time divided by jitless and normal Node time: lower wins. realm
is Blood Runtime.with_host, excluding offline Host; gc is total collection
time during the timed eval. Profiler count argument instead repeats in a
single process with fresh heaps.

Richards and DeltaBlue run once with their own internal checks, not Octane
scores. Bundles run as classic scripts; react-dom includes React. Top-level
checks export versions, not full API correctness. Render rows include the
load plus one synchronous 100-item mount (jQuery and lodash manipulate nodes
directly), checking row count and final text. dom.js is only a tree stub;
no layout, timer processing, event loop or asynchronous work. All rows
require matching completion strings across engines.

4b00e05: Linux x64 VM, Node 24.22.1, Blood 0.0.21, default run. VM timings
vary with load; repeat before interpreting small changes. Classes and switch
block five cases; reference engines completed those workloads.

## 8b61a34 (same VM and toolchain)

    python3 bench/js/run.py --no-build -n 9 --baseline /tmp/jsbench-main

Built out/jsbench with `blood build jsbench.main -o out/jsbench`, and the
comparison binary with the same two Blood files and workspace entry added
to a temporary checkout of **308568a** (main). --baseline alternates the
order of the two releases and checks both. baseline_ms and speedup (old
median / new median; higher is better) refer to that binary, **not** to
4b00e05: lots of other engine work has landed, including a version of the
native window path. No affinity pinning; no builds running while timing.

All 28 completions agreed. Every kernel sped up over 308568a (1.18–5.13x,
geometric mean 2.57x). Biggest changes in ms: dense 22.27 → 4.34, allocation
29.03 → 6.58, loops 25.55 → 6.39, fib 34.12 → 16.62, sort 3.96 → 1.01.
**Not at the kernel target**: only catch and strings beat jitless. Geometric
mean Blood/jitless 1.52, Blood/Node 2.38 over 19 kernels. Largest gaps
against jitless: fib 2.77x, prototype 2.40x, Richards 2.31x, DeltaBlue 2.22x.

All five cold loads and four load+mounts beat both Node modes (0.49–0.73
of jitless, 0.47–0.74 of Node). They were already fast. Versus main,
React alone took 19 µs longer and Vue mount 61 µs longer; other seven
improved. Median of realm medians 278 µs, no need to share mutable
intrinsics between heaps. The allocation stress case spent 316 µs of
6.58 ms in GC; all other case medians show zero GC. These are aggregate
pauses, not a worst-case latency bound.

### Where time went

    sh ~/blood-src/tools/prof/build.sh /tmp/prof
    export PROF_DIR=/tmp/prof
    blood profile jsbench.main --release --sampler sigprof --runs 1 --warmup 0 --no-checksum --lines -- 36 bench/js/kernels/loops.js
    blood profile jsbench.main --release --fn js.dispatch --asm

Perf events were denied in the VM. SIGPROF gives symbol self samples, not
line attribution, even with --lines. In the initial build, loops spent 55%
in dispatch, 21% in numeric and 11% in binary; dense spent 48% in dispatch
and 15% in slow_op. Fib spent 11% in find_prop and 7% pushing frames.
After name caches, fib showed 59% dispatch and 16% push_frame. Even
@inline(always) left 11 calls to math_op in dispatch assembly, hence the
literal in-loop int/double paths. Sort showed 24% vDSO, 21% dispatch, 9%
push_frame and 7% apply before the numeric callback entry. Clock reads on
every native-to-JS comparison were expensive.

Profiling 250 fresh jQuery loads (same flags, arguments
`250 /tmp/jquery-load.js bench/js/dom.js`, file is fixtures/jquery.js plus
the version expression from run.py) showed no single dominant function:
5.0% lexer scan, 4.4% stack_text, 4.3% dispatch, 3.2% find_prop. No atom,
concatenation or lazy compilation routine in the top five. The static
report counted 97 trap sites in the now 14,949-byte dispatch function
(not executed traps). Keep bounds checks; next try smaller common-case
dispatch and frame paths before adding more opcodes. Any frame layout
change needs coordination with async suspension and stack traces.

### Bytecode and cache decisions

* Keep the shared 32-bit format, absolute PCs and resumable frame layout.
  Binary RHS registers 128 and up are tagged in wide form; the compact
  high half encodes integer literals. Builder.emit still accepts plain
  registers. Use emit_raw only for pre-encoded operands. Opcodes 115–127
  are bare call, object record, counted latch, local step, regexp literal,
  then eight false branches in AST comparison order. Backedges still poll.
* The parser's captured bit was already honored. Keep script bindings,
  eval-visible names and mapped arguments in environments. Use registers
  directly for plain parameters and locals; don't defer a read over a
  possible assignment. The new name cache checks both lexical and global
  shapes for globals, and does not search through with-objects.
* Prototype reads and transitions watch intervening shapes, never cache
  method values, and never write an inherited slot. Recheck dense lists
  after callbacks. Only default array species guarantees private output.
* For native-to-JS calls, only a fully recognized ARG* [LOAD] BIN RET
  sequence with numeric inputs can bypass a frame; even then check fuel
  and stack limits. Non-numbers need coercion and may run arbitrary JS.

### Regression sample

    python3 tests/test262/run.py --report /tmp/final262.json --jobs 5 --batch 32 \
      language/expressions language/statements/for language/statements/if \
      language/statements/while built-ins/RegExp built-ins/Array/prototype/map \
      built-ins/Array/prototype/sort built-ins/Array/prototype/filter

On the suite pinned by that runner (3bdf15a6), 8b61a34 and 308568a both
passed 25,516 of 26,552 variants, including 3,752/3,792 RegExp variants.
784 skipped. Comparing by path and mode: no pass/fail changes, 1,036
existing failures, no worker traps. Not a full Test262 run.

## Real DOM and longer kernels

    python3 bench/js/run.py --local -n 7 for-in for-of leaf rope
    python3 bench/js/dom.py -n 5
    python3 bench/js/dom.py --no-build -n 3 --baseline /tmp/old-jsdom wrappers rows

The DOM binary is a separate workspace entry (`blood build jsdom.main -o
out/jsdom`). It installs web bindings over a parsed offline HTML document,
not dom.js. No network or layout/paint timing. The harness executes each
sample from scratch; Chrome is only a headless reference (google-chrome
on PATH). Install and setup, including prebuilding elements for append,
are outside the sample. The clock includes parsing/evaluating the measured
script. A matching result is required; --no-chrome skips the reference
for local profiling. No Node ratios for DOM: Node has no such bindings.

rows runs tests/bench/rows.html's script unmodified, plus serializing its
result. The matching document has 80,006 elements at the end. Chrome drops
both harness script elements before starting the timer. The total is
measured externally to the workload in both cases; rows.* times are the
fixture's own performance.now() phase measurements, in ms, rounded to one
decimal. The same setup across rows matters: select runs after update,
clone after innerHTML, etc. Sub-millisecond numbers are noisy.

### Implementation notes since 8b61a34

* Explicit resource management uses opcodes 120–122. JFCMP now uses 127
  and carries the comparison in the high byte of its wide prefix
  (e521b294 used the low three bits of the left operand). Run
  `python3 tests/test262/opcodes.py` when adding instructions. The compact
  side stream has its own decoder and does not share the opcode space.
* The compact integer call path adds a second bytecode stream, **not** a
  JIT. Only for bounded-size straight-line/forward-branch integer code
  calling through one guarded name. It verifies the callee identity once,
  then uses a fixed local register array and one return PC per activation.
  No heap effects, calls outside this closure, or coercion are allowed.
  Overflow, signed zero, non-integer input or insufficient scratch space
  use ordinary frames. Stack and deadline limits still apply.
* The JS-to-JS leaf path handles numeric operations on arguments,
  monomorphic inline fields or cached names. Inline sites keep locations
  rather than values. Cached accessors reload the getter/setter and
  preserve the original receiver and errors. Web wrappers share their
  initial shape only, never their slots or JS identity.
* For-in snapshots can use a table prefix only when the shape is immutable
  and the prototype contributes no keys. The array iterator path checks
  the cached next identity and the live underlying list each time. Holes
  and closing still take the general path.

### Comparing with a release from another checkout

Build jsprobe.main in each checkout. To compare all pinned Test262 variants
rather than the smaller sample above, use a fresh output directory:

    timeout 980 python3 bench/js/diff262.py /tmp/base-probe out/jsprobe out/perf262

This uses tests/test262/run.py --full --no-build (six jobs by default),
once per executable. It preserves both JSON reports and replays *every*
changed status separately, including changes to failure messages. It
returns 1 on any difference in the original runs. Use --reports-only to
repeat the comparison and replays. The standard per-script deadline still
applies, so don't run builds or other benchmarks at the same time.

### Profiling property access on the web platform

    { echo "const root=document.getElementById('root');"; cat bench/js/dom/wrappers.js; } >/tmp/domw.js
    echo 'run()' >/tmp/domrun.js
    PROF_DIR=/tmp/prof blood profile jsdom.main --release --sampler sigprof --runs 1 --warmup 0 --no-checksum --lines -- 28 /tmp/domw.js /tmp/domrun.js

Before accessor caching (659ea70), 1,167 of 1,167 samples mapped.
find_prop was 19.5%, vDSO 19.3%, dispatch 10.2%, get_prop 5.6% and apply
4.1%. This workload does 200,000 native getter reads. Native windows
consume extra fuel instead of reading the clock on each return; heap
failures, termination and the return to the host still check immediately.

## e521b294 — call and DOM pass

Release x64, same 8-vCPU VM, Blood 0.0.21, Node 24.22.1 and the installed
google-chrome 151.0.7922.108 headless. No affinity pinning, no other test
or build running during timing. Compared with **daacbda3** (main with the
previous jsperf drop integrated, not the original slow engine). The
baseline DOM executable was built by adding bench/js/dom's two Blood files
and workspace entry to that checkout. Both sides include domapi's list
invalidation and class cache changes. The rows.select improvement from the
earlier profile is not solely an interpreter speedup.

    python3 bench/js/run.py --no-build -n 9 --baseline /tmp/base4js
    python3 bench/js/dom.py --no-build -n 5 --baseline /tmp/base4dom

All 32 JS completion values and seven DOM results agreed. See the two
history/e521b294*.tsv files. Compared with main, geometric mean speedup on
23 kernels was 1.46x. Fib dropped from 29.20 to 7.61 ms, below jitless
(9.57 ms); for-in and for-of improved 7.30x and 8.28x respectively.
Prototype calls fell from 6.48 to 4.21 ms but jitless took 3.87 ms.
Only six kernels beat jitless (double, fib, for-of, mono, rope, strings).
Richards and DeltaBlue were still over twice the jitless time. Catch,
double and DeltaBlue were slower than main in this run. All nine bundle
rows remained faster than both Node modes, not all faster than main.
Do not infer absolute changes by comparing across dates: throughput on
this shared VM varied considerably.

The real bindings ran the 10k-row workload in 192.69 ms (206.76 main,
241.10 Chrome), including 7.52 ms GC. Individual phases tell a different
story: creation and swapping still took 1.35x and 7.64x Chrome time.
The 200k wrapper reads fell from 26.19 to 10.11 ms but Chrome took
2.40 ms. The repeated query improved 1.81x over main. Append and
innerHTML were faster than Chrome on these fixtures; attributes,
createElement, querySelector and wrapper traversal were slower.

Full Test262 at e521b294, using the comparison command above with daacbda3
as the baseline and suite 3bdf15a6: 103,970 variants, no skips. 98,150 →
98,153 passed. No lost passes or changes to semantic errors. Not literally
identical: three limit → pass changes (RegExp non-whitespace escape in
sloppy mode; both modes of staging Date dst-offset-caching-1-of-8),
one limit → supervisor timeout (staging deep WeakMap, strict). On isolated
replay both passed the RegExp case, Date remained limit → pass, and
both timed out on deep WeakMap. Counts above are the original full runs.

## b72f69dd — after integrating 2f344617

Same machine, versions and sample counts as e521b294. These are a new
pair of release builds. The new main baseline **2f344617 already includes**
the first leaf and iteration improvements through 7665ee0 and the rows
harness. Use history/b72f69dd.tsv and history/b72f69dd-dom.tsv. Commands:

    python3 bench/js/run.py --no-build -n 9 --baseline /tmp/base5js
    python3 bench/js/dom.py --no-build -n 5 --baseline /tmp/base5dom
    python3 bench/js/diff262.py /tmp/probe-base5 /tmp/probe-f5 /tmp/tc20

All completion checks passed. Fib was 5.42 ms vs 6.51 jitless and 21.57
main. Prototype calls took 3.06 ms vs 2.20 jitless and 4.11 main. Of
23 kernels, 16 beat main and seven beat jitless (arrays, closure, double,
fib, for-of, rope, strings); catch was within 0.1% but slower. The
geometric mean time ratio was 1.14 against jitless and 1.64 against Node.
Richards and DeltaBlue still took about 2.2x jitless. Several medians
regressed vs main, particularly loops and rope. The nine cold bundle
cases were all faster than both Node modes but roughly level with main
in aggregate. Realm median of medians: 388 µs.

On the real bindings, repeated wrapper reads took 16.42 ms vs 38.55 on
main, querySelector 1.77 vs 3.62. Append, attributes and innerHTML were
also faster than main. Creation was 3% slower. Rows took 240.27 ms vs
223.58 main and 328.50 Chrome. The phase medians include gains on select
and clone and losses on ids, swap and innerHTML. Chrome still won
standalone creation, attributes and wrapper traversal. The full rows
cycle includes a large innerHTML parse and clone; it isn't a proxy for
all DOM-heavy code. Next measure the swap and ID paths separately and
profile mixed JS methods (the leaf path cannot remove non-leaf frames).

Full Test262 against 2f344617 with the release probes above:
98,724 → 98,725 passes in 103,970 variants; no skips, no lost passes.
The only differing status (including error messages) was
staging/sm/Date/dst-offset-caching-1-of-8.js sloppy: baseline hit the
script limit, candidate passed. Both passed on isolated replay.
RegExp was unchanged at 3,776/3,792. These results refer to the named
revisions, before the next unrelated Intl merge.

## Whole-page profiles

    blood build siteprobe.main --symbols -o out/siteprobe
    sh ~/blood-src/tools/prof/build.sh /tmp/prof
    python3 bench/js/pages.py --bin out/siteprobe --init tests/sites/init.js \
      --root ~/.cache/bb-lab/sites --profile /tmp/prof/libprof.so -n 3

Use the **private** sites-worker cache described in docs/SITES.md. No live
fallback. Missing cache is an error. This picks the ten largest successful
document recordings by total recorded external script bytes (override with
--limit). The input manifest keeps the recorded URLs, headers and bytes.
Results label them by rank only. The font cache, output files, raw profiles
and manifests live in a disposable private directory. Keep cache data out
of git. Counts of misses, script errors and notes are maxima over the timed
runs, not pass/fail gates for incomplete recordings.

For a separate local control use **--fixtures** instead of --root. This
loads complete documents with the pinned React/ReactDOM, Vue, jQuery and
lodash distributions as external scripts, mounts into the actual DOM and
checks the final row text. Also runs the 10k-row document (80,007 elements
at measurement, including its parser-created script). Requires the inputs
from run.py --fetch. Any missing resource, uncaught script exception or
incorrect marker fails a fixture.

This measures startup to process exit including navigation, scripts, event
loop settling (at least 500 ms), style, layout, paint, PNG, text and teardown.
Report internal stage medians separately; they can overlap. The optional
SIGPROF pass repeats the loads separately from timing. self_samples counts
only symbolized Blood samples among the profiler's top 100 per run. It is
not elapsed time. The program and timing contract are tests/sites/main.blood,
not an eval loop or live network timings.

Control run history/c0d07b2a-fixture-pages.tsv used that revision plus
tests/sites from 75d49caa. No private sites archive was available on the
jsperf VM. All five controls passed. On rows, layout (~289 ms) cost as much
as script (~270 ms), and web.refind had more samples than js.dispatch.
That build predates domapi's short walks for live-list edge indexes. On
the four library controls, waiting dominated wall time; PNG compression
was prominent on CPU. The small per-symbol counts are directional only.

## Investigating the old rows difference

    taskset -c 3 python3 bench/js/rows_pairs.py /tmp/base5dom /tmp/old-d \
      /tmp/pairs.tsv -n 24

Retained binaries of 2f344617 and b72f69dd, same fixture and harness,
no Chrome between pairs. See history/rows-b72f69dd-pairs.tsv, version 0
then 1 for the two columns, first indicates which actually went first.
The earlier 224 → 240 ms was a difference of two five-sample medians,
not a stable 16 ms cost. In this repeat the medians were 204.88 and
216.08 ms. New minus old **within pairs** had median +3.27 ms, IQR
−18.35 to +12.47; new won 10/24. Median deltas when new ran first/second
were +2.86/+3.27. Resampling pairs with replacement (Python Random(4096),
10,000 samples of 24, percentile interval) gave −10.7 to +11.5 ms.
Shared-VM drift limits the precision; this doesn't rule out a small loss.

Creation (+1.9 ms) and innerHTML (+2.95) had high spread. Swapping
(+0.0) and ID lookups (+0.25) did not show a consistent loss. Selection
(−1.95) and cloning (−3.55) improved in 20 and 21 pairs; GC (+0.39)
was a small contributor, not enough to explain 16 ms. Do not sum phase
medians or attribute differences across builds to just one component.

## 07b3e99b — method, enumeration and native-call pass

Baseline f90eb83a (already includes the earlier JS improvements), same
toolchain, Node 24 and Chrome 151 on this 8-vCPU VM. No concurrent builds
during measurements. History filenames start with 07b3e99b.

    python3 bench/js/run.py --no-build -n 9 --baseline /tmp/kernel0
    python3 bench/js/dom.py --no-build -n 7 --baseline /tmp/dom-pre
    taskset -c 3 python3 bench/js/rows_pairs.py /tmp/dom-pre out/jsdom /tmp/rfinal.tsv -n 24
    taskset -c 3 python3 bench/js/pairs.py /tmp/kernel0 out/jsbench
    python3 bench/js/diff262.py /tmp/p0 /tmp/p1 /tmp/cfull

### Decisions

* 180 fresh realms per Linux SIGPROF run on c0d07b2a showed 53% dispatch
  on Richards and 54% on DeltaBlue, with 5% and 12% in push_frame.
  for-in spent 59% in dispatch. Use the profile command above, or set
  LD_PRELOAD=/tmp/prof/libprof.so for a --symbols jsbench build.
  Richards and DeltaBlue need the setup from run.py.
* INVOKE (114) combines receiver snapshot, property load and call for
  zero arguments or a single non-TDZ local argument. Never move an
  argument expression across a getter. Keep a rooted register window;
  call slow paths, tail calls and exceptions still see normal arguments.
  Literal indexes pack across both source bytes, including in the quick
  decoders. Lazy compilation stays out of push_frame's compiled hot path.
* Cache own slot offsets for all four shapes, not just the first.
  Prototype slots, including spill addresses, are valid only under the
  watched epoch: shape_changes must precede growing the spill list.
  Reload the actual method or accessor pair on every hit. Fold native
  frame and module entry, and avoid transient buffers for ASCII and
  allocation of JS strings for direct int32-to-host-text conversion.
* ENUM_NEXT fuses the forward exhaustion edge. Bind directly only to a
  register and only on a hit: an empty loop must not overwrite an existing
  target. The original source stays rooted to recheck deletions.

### Results

All JS checksums matched; all nine bundle cases still beat both Node
modes. Prototype calls took 3.86 ms (5.18 main, 4.35 jitless), Richards
7.23 (9.09, 3.34), DeltaBlue 12.54 (14.92, 5.64), for-in 4.08 (4.15,
2.20). Still short of parity: six of 23 kernels beat jitless. This run
also had slower dense, double and GC medians than main. Treat small
differences with caution: even CPU throughput across runs varied widely.

All nine DOM checks matched. node-type and has-child each do 500,000
accesses. Dividing by that count gives **loop-inclusive** ns/access, not
just the native dispatcher's cost. nodeType went from 84.4 to 61.5 ns
(19.8 Chrome) and hasChildNodes from 82.3 to 75.9 ns (23.0 Chrome).
Wrapper traversal improved 1.47x, attributes 1.73x, querySelector 2.52x.
Rows took 235.03 ms (253.88 main, 409.90 Chrome); create still took
135 ms vs 111.8 in Chrome. The independent 24 pinned pairs favored this
branch 21 times. Median within-pair delta −23.09 ms, bootstrap interval
−41.82 to −7.26 ms, create −7.60 ms. Swap was ~1 ms on both builds;
credit domapi's list changes rather than VM changes for that drop.

Full pinned Test262, release probes at f90eb83a and 07b3e99b: 103,970
variants with no skips, 99,189 → 99,186 passed. Five statuses differed,
all involving the script limit. Four pass → limit (both modes of
TypedArray/prototype/copyWithin/coerced-values-end-detached-prototype
and coerced-values-start-detached), one limit → pass (staging/sm/TypedArray/
sort_large_countingsort sloppy). In diff262.py's separate replay all five
passed in both engines. No other changes including failure messages;
language 44,975/45,015 and RegExp 3,776/3,792 unchanged. Keep those
original limits in the totals.

The separate pinned-CPU release comparison (07b3e99b-pairs.tsv) checks
each sample against jitless, but runs just the two Blood processes in
alternating order for each of 32 pairs. Speedup here is median of paired
ratios, not ratio of medians. Low/high are bootstrap percentile endpoints
(5,000 resamples, 95%, descriptive, not corrected for multiple tests).
For-in improved 1.31x, prototype 1.25x and DeltaBlue 1.09x. The Richards
estimate of 1.08x included parity. Dense and double did not reproduce
the losses of the first run. JSON, regex and lodash load had intervals
below parity and merit follow-up. Don't conflate these runs or select
the best samples.

The recorded whole-page CPU samples above are pre-change controls only:
a repeat --symbols siteprobe build with the much larger engine reached
its 440 s external build timeout. The kernel, DOM and full Test262 release
builds succeeded. No recordings were transferred or refetched.

Post-integration check at 0ee8f963 (including origin/main 98778ba9):
`blood check`, `blood test pkg/engine` (539/539), and
`python3 tests/test262/opcodes.py` passed. The full Test262 differential
above is for 07b3e99b, not the later unrelated merge.

The ordinary release siteprobe also built and ran after that integration:
`python3 bench/js/pages.py --bin /tmp/site-timing --init tests/sites/init.js
--fixtures -n 5`. All controls passed with no misses, notes or exceptions.
See history/0ee8f963-fixture-pages.tsv. The four complete framework pages
had 6.26–11.07 ms of script; rows had 265.86 ms script, 101.03 ms layout,
38.68 ms paint and 500.14 ms event wait in 1029.97 ms wall. These are
stage timings, not CPU samples or an isolated engine A/B: rendering, fonts
and the DOM changed between the two whole-page runs. Next profile mixed
non-leaf frames and dispatch on the actual recordings where available.

## Shorter sends, projections and tree getters

Control 5128f998, which merges 581252b2. For instruction counts only, in a
temporary checkout increment a 128×128 matrix in dispatch at opcode decode
(previous opcode from this dispatch invocation, current opcode), plus a
per-opcode counter if bit 7 is set. Reset between fresh realms. With the
same workloads and registration stubs as run.py:

* DeltaBlue: 779,590 dispatches, including 110,279 INVOKEs, **all wide**.
  GET went wide 88,066 times, PUT 15,849. Richards: 605,433 dispatches,
  all 35,123 INVOKEs wide, 33,247 LOAD → JFCMP pairs.
* For-in: ENUM_NEXT → INDEX occurred 80,000 times in 440,019 dispatches.

Property site indexes are now relative to the function, including after
generator resumption. INVOKE's scratch register and optional argument live
in the site's existing space; the instruction itself needs just result,
receiver and site. No change to the evaluation order of argument expressions.
The inline call guard recognizes plain field projections, second reads
(including length), and a dense array read indexed by an argument. Misses
restart the original code **before** any observable getter, missing
element or coercion. Equality branches can carry a null sentinel, respecting
the loose-equality exception for HTMLAllCollection.

For-in reuses a snapshot slot on an adjacent indexed read only when the
key register matches, the object is the same after assigning the loop
target, its shape hasn't changed, and the slot holds inline data.
Read-only structural Node getter fast paths are tagged on the native
function at installation, never selected by a page's property name.
They reread the live tree; cross-world calls, wrong brands, first wrapper
creation, replacements and resource checks still use ordinary bindings.

Release d62cf7f3 vs 5128f998, `run.py --no-build --baseline /tmp/baseline-k
-n 11 richards deltablue prototype for-in for-of classes leaf dense` and
`dom.py --no-build --baseline /tmp/baseline-d -n 9 node-type wrappers
has-child`. See history/d62cf7f3*.tsv. All checksums agreed. Richards went
6.76 → 5.58 ms and DeltaBlue 9.74 → 9.16, still 1.96x and 1.75x jitless.
For-in improved 1.30x to 2.14 ms, 6% behind jitless. Node type reads
(including loop) went from 62.7 to 48.0 ns against 17.0 ns in Chrome.
Wrapper traversal improved 1.49x, hasChildNodes and classes got slightly
slower. No concurrent builds during timing.

Separate cross-check: `taskset -c 3 python3 bench/js/pairs.py
/tmp/baseline-k /tmp/jsk4 -n 24` with the same releases. 32/32 cases
matched jitless checksums. Median paired speedups were 1.11 Richards,
1.15 DeltaBlue and 1.27 for-in, with 19, 18 and 19 wins respectively.
Prototype was essentially flat (0.97, interval 0.92–1.06). Arrays (0.82)
and React mount (0.91) had the largest losses excluding parity in this
run and warrant profiling; this was not a universal improvement.

Full Test262 after integration: `python3 bench/js/diff262.py
/tmp/round4-base-probe /tmp/round4-probe /tmp/r4-full` compared release
probes from 5128f998 and 0bbd4e2c. 99,190/103,970 passed on each,
no skips, zero status or error message differences. RegExp unchanged
at 3,776/3,792. `blood check` passed and `blood test pkg/engine` passed
607/607 at the latter revision.

## Whole-page attribution and cross-page controls

`equivalence.mjs`, used below, replayed pages through a private recorded
page harness. That harness and the recorded real-page set are private and
not included, so the script is gone; the commands are kept as a record of
how these numbers were taken.

083f8af9, Linux AMD EPYC 8 vCPU, Blood 0.0.21, Node 24.22.1. Two
script-heavy public homepages recorded once as HTML by tests/sites, in
task order. Replay only (no fallback); 0 and 2 missing requests in the
recordings. Use a Linux network namespace with only loopback up; set
PROD_WORK to an empty writable directory for the proxy certificate and
SITES_ROOT to the directory containing the sites recorder's bytes/.
Use its index.json manifests. No production recordings here.

    REPEATS=1 node bench/js/equivalence.mjs "$BIN" --cpu "$FIRST" "$SECOND"
    perf script -F pid,comm,ip,sym,dso | python3 bench/js/page_cpu.py "$(basename "$BIN")"

Record the first command with perf record -F 3000 -e cpu-clock:u
--call-graph fp --no-buildid. Use a symbolized release executable (here
the same release object files relinked without stripping, clang 18
-fuse-ld=lld -pie -Wl,--gc-sections,--icf=safe ... -lm -ldl -lpthread).
The proxy, node and time processes are not counted. One sample run for
attribution, not speed comparisons; a compiler was running concurrently.
Single screenshot render process per row; timings are not the live site
numbers. Column units: samples, then percent user CPU; parser is included
in JS. Remaining samples include paint, networking and teardown.

| archive/wait | samples | JS | parser | CSS | layout + fonts | DOM + other web |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 load | 1278 | 15.7 | 4.1 | 57.7 | 12.5 | 2.2 |
| 1 settled | 8682 | 24.3 | 1.2 | 64.1 | 7.7 | 1.1 |
| 2 load | 7979 | 11.2 | 1.9 | 63.6 | 12.9 | 0.6 |
| 2 settled | 16033 | 7.7 | 0.9 | 73.2 | 12.4 | 0.6 |

First recognizable engine frame, including allocations and drops under it.
CSS includes sheet loading, animations' styles_changed and CSS work
called from layout (including container feedback); layout includes
Host.ensure_layout itself. DOM + web excludes those and Host.close, but
includes loader and task scheduling. Package ownership is approximate
after inlining. The script timer is inclusive: **4821/7561 and 7008/9270**
samples under web.dispatch at settled were CSS. For stylespeed: #2
changed_props 3400 samples, cascade 3262, styles_changed 1212; look at
ownership of resolved ancestor records in the transition walk. #1 cascade
925, styles_changed 629, changed_props 515. For relayout: #2 ensure_layout
itself (including drops/allocations) 1557 vs only 252 in layout functions.
For JS: dispatch 485/170 and find_prop 145/120; parse reuse alone cannot
address the dominant work. Replay misses at load/settled: 1/3 and 1/1,
no fuzzy matches. #2 hit 1.56/1.63 million KiB peak RSS, over budget.

New --timings entries 'script style' and 'script layout' are deltas in
the existing stage clocks during script tasks, not extra time to add.
'js parse' covers successful classic scripts and HTML module parsing
(which can happen outside a script task); 'js compile' measures first
frame compilation. 'js reuse' is successful cache lookup time.

    node bench/js/equivalence.mjs "$BEFORE" "$AFTER"
    node bench/js/equivalence.mjs "$BEFORE" "$AFTER" "$FIRST" "$SECOND"

These compare the 1500 generated pages (load, plus the lab predicates
and script delay), or repeat archived loads at both waits in one worker
per executable. The latter prints times in ms for total, script, script
style, script layout, style, layout, js parse, js reuse, js compile;
--cpu prints wall/user/system seconds and peak KiB as well. Only --local
and --bundles use named sessions on --warm-workers, disabling reuse on the
left with BLOOD_JS_CACHE=0. CACHE=0 disables it on the right as well.
Compare decoded pixels and dimensions, Markdown, HTML, text, anchor and
area links, rectangles and ten computed style fields at up to 256 evenly
spaced elements. Any mismatch fails even when a baseline repeat differs.

Current builds use the supervisor's last committed session ticket and
the network worker's policy check, not a caller's string or an environment
switch, to authorize reuse. Only within a named session on --warm-workers;
BLOOD_JS_CACHE=0 opts out. No reuse across sessions or on anonymous,
supplied-header, supplied-cookie, insecure or proxied jobs. Only parsed
external web scripts and modules (4 KiB–2 MiB), exact bytes and grammar,
96 trees and 32 MiB vector capacity per worker at most. Borrow on hit and
return at close. Never reuse transport results, import resolution, script
URLs, JS values, globals, inline caches or machine code. Function bytecode
is still compiled on first call: its keys, constants and literal shapes
are heap-specific. No relaxed parsing, resource checks or GC charges.

Raw profile counts: history/083f8af9-task-cpu.tsv. The JS column in the
TSV excludes the separately counted parser. Use `--local` instead of the
two manifests for an in-memory reuse and isolation check with an expected
visible result: change the URL of a module importing a relative dependency,
change source at one URL without changing length, then reuse both.
Also exercise session and policy changes, and anonymous jobs. Require
each expected hit and each expected miss, not just a warm total.

083f8af9 vs 81e7392e (before the large main integration), release
`blood build app.main`: the five local comparisons matched and the
candidate recorded four warm jobs. Generated: 1498/1500 exact on both
the cache-enabled run and CACHE=0, zero failed jobs or cache hits.
On the default-off run all differences also occurred on a repeat of
the **baseline**: gen/effects/animations-end-state (computed styles,
rectangles), gen/script/timers-and-order (pixels, Markdown, HTML, text).
Neither uses cached scripts. A fixed wall clock and RNG seed don't fix
animation sampling or the relative ordering of timers and frames.
Not treating these as identical; no production-set pass rate inferred.

Separate idle release CLI timings, same recordings, `REPEATS=3` on
81e7392e (single-use processes; no reuse). Raw runs and peak memory:
history/81e7392e-replay.tsv. CPU = user + system, rest are wall ms.
Script residual is per-run inclusive script less synchronous style and
layout, then median; it still includes DOM, scheduling and waits. The
parser column can include module loading done **outside** script.

| archive/wait | wall s (range) | CPU s | script | nested style | nested layout | residual | parse | compile |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 load | 0.63 (0.57–0.64) | 0.60 | 84 | 0 | 0 | 84 | 24 | 6 |
| 1 settled | 2.97 (2.25–3.01) | 2.99 | 2443 | 1238 | 337 | 760 | 56 | 28 |
| 2 load | 2.98 (2.58–4.12) | 3.00 | 238 | 0 | 0 | 238 | 64 | 19 |
| 2 settled | 6.63 (5.20–7.74) | 6.66 | 3165 | 1758 | 1019 | 387 | 53 | 24 |

Idle service A/B, `REPEATS=2` per wait, fresh worker pair per archive.
**8/8** matched pixels, Markdown, text and links. **3/8** matched all
outputs; #1 changed styles twice and HTML once, #2 geometry twice. The
two cold and six cache-hit jobs all succeeded. Candidate load parse ms
on first and second jobs: 23.2 → 0.9 and 71.7 → 36.5. Not a whole-page
speedup claim. Countercheck using the baseline on both sides, CACHE=0:
4/8 exact, #1 styles and HTML once each, #2 geometry twice, Markdown,
text, HTML and styles once each. No pixel differences in either series.
These are live-animation/timer-sensitive replays, **not** a proof of
production equivalence. Cross-session reuse remains disabled.

Isolating the opt-in from toolchain and code layout: one idle release
binary on both sides, separate single-worker services, alternate order.
`REPEATS=12 node bench/js/equivalence.mjs "$BIN" "$BIN" --bundles`
uses pages.py's pinned local framework fixtures and checks the rendered
last row as well as equality. 48/48 identical including the probes and
pixels. All 44 repeats on the right saw cache hits. Warm medians (discard
one cold load per fixture per side), ms, from history/81e7392e-warm.tsv:

| fixture | total off → on | script off → on | parser off → on | faster totals |
| --- | ---: | ---: | ---: | ---: |
| React | 18.12 → 14.61 | 9.28 → 7.03 | 2.27 → 0.08 | 10/11 |
| Vue | 14.52 → 11.58 | 7.33 → 5.16 | 2.26 → 0.09 | 10/11 |
| jQuery | 15.59 → 13.48 | 8.55 → 6.95 | 1.55 → 0.08 | 8/11 |
| lodash | 15.35 → 13.02 | 7.09 → 5.51 | 1.65 → 0.09 | 10/11 |

These loads mount 100 real elements. Lookup on a hit was 10–15 µs
per page at the median. Parsing time includes the small uncached mount
script. No network bytes are saved. The worker-wide opt-in measured here has since been replaced by
session-scoped reuse. Neither eliminates synchronous rendering.

Integration 0ff0f7d7: `blood check` and `blood test pkg/engine pkg/app`
passed (771/771, separate stores). For Test262, compare release
jsprobe.main from 90912371 and 0ff0f7d7 (the only intervening upstream
edit was CSS text fill). `python3 -B bench/js/diff262.py REF NEW DIR
--jobs 6` initially gave 99,198 → 99,184 passes in 103,970 variants,
all differences involving time/resource limits. A concurrent build
during the second half makes that a poor comparison. A complete repeat
of the candidate without that build gave 99,194; of the four remaining
differences, three URI cases passed on both isolated probes, and the
Date case reached the limit on both. No change to harness limits.

Final lower-contention paired run, `--jobs 3`: 99,199 → 99,198,
one changed status (staging/sm/Date/dst-offset-caching-4-of-8.js,
sloppy, pass → limit), limit on both when replayed alone. Thus the
complete reports are **not identical**, but no differing exception
or repeatable loss was found.

## Replay turns, presence tests, and long stack positions

`page_cpu.py browser --aggregate` combines invocations of the same
executable. The GC bucket includes root tracing through the host.
Timer and promise callbacks are **inclusive** contexts, not additional
CPU. The forced-style bucket requires both dispatch and ensure_style
on the stack. Forced layout requires dispatch and ensure_layout but
not ensure_style. Frame omission/inlining can hide these edges.

`python3 -B bench/js/turns.py BEFORE AFTER -n 16`, single-shot release
app.main, same 8-vCPU VM, no concurrent builds. Compare d81ca6e7 with
0dd0c70e (both relinked without symbol stripping as above). Median
script stage including initialization, ms:

| test | before | after | result |
| --- | ---: | ---: | ---: |
| enumerate a chain with a non-enumerable shadow | 27.203 | 19.334 | 340000 |
| named presence including a miss | 32.075 | 28.186 | 300000 |
| repeated stacks late in a long line | 65.968 | 4.177 | 103500 |

An ordinary named property can be tested without loading its value or
constructing a descriptor. The shape prefix gives enumeration order
and flags directly, including non-enumerable shadowing. Indexed and
exotic cases still go through their hooks. Lazy stack column checkpoints
cost one u32 per 1024 bytes traversed, not per character. The offset
counts UTF-16 code units even across a multibyte checkpoint boundary.

Replay ordering is experimental and **off by default**. Use
`BLOOD_REPLAY_TASKS=1` with both an explicit nonzero clock and a seed.
The initial controls above compared ordinary and replay ordering. In
a single parser task the control schedules two animation callbacks,
with work between them, and enough work after to make several timers
ready. Before: the callback timestamps differed in 4 of 16 trials and
the longer timer came first in 8. After: all 16 shared a frame timestamp
and ran the two zero-delay timers in registration order before the long
one. The alarm rank only breaks ties between already runnable tasks.
The clock still advances; this does not replay transport completion
order, freeze performance.now, or replace cryptographic randomness.

Use `node bench/js/equivalence.mjs BEFORE AFTER --static` in the same
loopback-only namespace for the exact generated-corpus gate. This runs
all pages without page scripts, without waiting on their predicates or
timers. The harness's own read-only measurement script still collects
links, sampled geometry and computed styles. Compare the output buffers
directly, including PNG bytes as well as decoded pixels. A failed
snapshot, even on both sides, is not a match. The variable service
envelope (request ID, timings) is not part of the output.

Use `--no-script` for the strictly script-free export: no page JS and
no harness JS injected either. It checks every generated page's raw PNG,
decoded pixels, title, Markdown, HTML (including every link) and text.
Keep the separate `--static` comparison for diagnostics: evaluating the
extra DOM probe can observe live CSS animation values **after** the
screenshot, even when the image itself was captured at the end state.
Neither command treats a baseline mismatch as a pass.

## Global miss control

`turns.py` now includes a repeated read of an absent global on a large
DOM and an inherited Window name at its end. These use the Window named
property object, not ordinary JS globals. The ID lookup goes through
the document index. The list of elements eligible by name is built on
demand and reused only while the tree shape matches. It stores node
IDs, **not** attribute values, so renames are visible without a rebuild.
Named frames are looked up among frame owners, preserving tree order
and excluding detached owners. Numeric frame order is unchanged.

With frame syntax sharing, a script can be parked outside its unit.
Mark that unit ineligible for the (still opt-in) cross-page cache:
an incomplete parse must never be handed to the next page.

Release controls, 6ee07d12 → 73509941, same machine and alternating
execution order, `python3 -B bench/js/turns.py BASE CAND -n 16`.
Script stage ms; spread is max minus min over all 16 baseline runs.

| control | baseline median | candidate median | A/A spread | checksum |
| --- | ---: | ---: | ---: | ---: |
| prototype chain enumeration | 44.439 | 28.237 | 20.036 | 340000 |
| named presence | 47.724 | 41.087 | 21.804 | 300000 |
| mixed Unicode regexp sets | 45.046 | 7.566 | 10.208 | 1000 |
| window name hit and miss | 26.641 | 3.983 | 15.282 | 4000 |
| stack in a long line | 74.220 | 4.751 | 29.293 | 103500 |

The first two changes are smaller than the baseline spread. These are
diagnostics, not a whole-page speed claim. In the RegExp control,
matching a compiled pattern no longer makes a temporary UTF-16 copy.
For ignore-case classes, the case map is ordered by source code point.
Already closed sets pass through; other sets need only the changed
membership intervals, not a sort of the entire complement.

Test262 for this pair: release jsprobe.main,
`python3 -B bench/js/diff262.py BASE CAND DIR --jobs 4`, with neither
other builds nor page runs competing. Both passed 99,199/103,970;
zero changed statuses including messages, no skips. After integrating
fc5f7bbb and guarding frame loans, `blood check` passed and
`blood test pkg/engine pkg/app` passed 910/910.

## Short ordinary calls, polymorphic method sites and session handoff

The interpreter enters compiled ordinary calls directly when no boxing,
constructor, realm switch or stack growth is required. It still publishes
a real frame (including its environment, arguments, handlers and return
address). Ordinary returns without cleanup pop directly. Four inline
object slots are initialized together. A displaced INVOKE prototype slot
can now use the same four entries as own locations, guarded by a bitmask
and the existing prototype epoch. A new epoch clears all displaced
addresses before updating the stamp. The value is always reread.

`python3 -B bench/js/classic.py BASE CAND -n 13` on 1912de3e and
c7bc445f, same 8-vCPU VM, release app.main. One warmup then 16 iterations
per fresh page with the pinned fixture's own validation; same code in
node --jitless. Monotonic milliseconds per iteration excluding script
loading, unlike the cold eval in run.py. Alternating order per pair.
Spread here and below is baseline maximum minus minimum.

| kernel | baseline | candidate | spread | jitless | ratio | paired wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Richards | 4.181 | 3.425 | 1.406 | 1.688 | 2.03x | 13/13 |
| DeltaBlue | 8.375 | 6.275 | 3.075 | 3.550 | 1.77x | 13/13 |

Both are still behind. The service test
`node bench/js/equivalence.mjs BASE CAND --local` matched all 12
jobs including all five expected hits, no incorrect handoffs. Using
the same candidate binary on both sides with `REPEATS=12` and
`--bundles`, 48/48 identical, all 44 repeats hit. After removing the
first job for each library, script-stage medians (µs, cache off → on,
off spread) were React 11872 → 9842 (3859), Vue 10782 → 6654 (6119),
jQuery 10991 → 9556 (12677) and lodash 9927 → 7150 (7613). Total
time did not reliably fall. These tests cover session workers directly:
one-shot CLI jobs and the insecure recording proxy cannot reuse trees.

For a repeated CPU handoff, gzip each perf script output separately
and run `python3 bench/js/page_cpu.py browser --repeat A1.gz A2.gz A3.gz`.
It prints only the leading engine function and task categories, ranked
by median sample count with baseline range. Use the same frequency,
load and page selection for every run. Do not add the overlapping task
counts to the function counts. Keep raw samples outside the repository.

Release jsprobe.main on that pair,
`python3 -B bench/js/diff262.py BASE CAND DIR --jobs 4`:
99,199 → 99,206 passes in 103,970 variants; no lost passes. All seven
differences were Date DST offset cache cases going from limit to pass;
isolated repeats varied in both directions. No semantic gain inferred.
The warm service also passed `python3 -B tests/service/warm.py CAND
--verify --reuse`. After integrating 091e5991, `blood check` passed and
`blood test pkg/engine pkg/app` passed 995/995.

## Joining the scope and register work, 24 December (integrate, for jsperf)

b9aa8ae9 against b1fcf4e3, both `blood build jsbench.main`, cores 2-5,
`--local -n 15`, three A/B runs between two A/A runs. Most A/A ratios lie
within 0.9 to 1.1.

| Case | Speedup in three runs |
|---|---|
| bundle | 1.67, 1.34, 1.49 |
| arrays | 1.16, 1.36, 1.10 |
| loops | 0.84, 0.87, 0.82 |
| poly | 0.86, 0.89, 0.82 |
| for-of | 0.85, 0.88, 0.90 |
| leaf | 0.88, 0.92, 0.89 |
| prototype | 0.90, 0.95, 0.84 |

The other cases don't differ reliably. Merged for the library code in
`bundle`; the five slower kernels are open.

## Scopes, constants, built-ins and arrays, 24 December (jsperf)

Found by counting on 61 slow recorded pages, not by kernels: 5.1 billion
instructions, 605 million of them (12%) through the general handler. The
causes, and what replaced them:

* **Captured variables were searched by name.** The one cache was per name and
  script, so in bundled code every `e` and `t` displaced the others. The parser
  knows each binding: `SCOPED` and `SET_SCOPED` take levels and slot, `ENV`
  makes a scope as one cell of its final shape. `lexical.blood` has the rules,
  and which scopes stay by name (direct `eval`, `with`, a name declared twice).
* **Top-level names** start in the realm's scope, whatever function asks, so
  one entry per name and script is enough (`TOP`). Getters (`document`) and
  imported names are remembered too. An import used to be a native call per read.
* **Constants** went through the general handler: strings, `void 0`, `!0`.
  They are loads now, or operands (`RHS_CONST`).
* **Absent properties** and methods of strings have a cache entry. So have own
  getters, which is how bundlers export; reading a variable is all most do, so
  it happens in place.
* **Small built-ins** (`charCodeAt`, `push`, `Math.floor`, ...: quick.blood)
  are half of all calls of natives and need no frame.
* **Arrays** in `shift`, `splice`, `indexOf`, `join`, `sort` and the like are
  blocks of memory (array_dense.blood). One flag, "some prototype has indexes",
  used to keep every such path off in browsers, where a Window prototype always
  does. Kernels in the bare runner didn't show it. **Measure in the browser.**
* **Fuel** alone is tested on back edges and calls. Whoever wants a collection
  takes it away (`want_gc`).

The general handler was down to 108 million of 4.4 billion instructions after
the first four. CPU samples of all 61 pages, two alternating runs per build,
main 1ba69338 and b5835864, both plain release builds: script code without
style, layout and collection 63,389 and 57,268 against 38,266 and 43,462
(means -32%), all CPU -12%.

Tried and dropped: operators as arms of the main switch (+2.6% instructions
over all kernels), a separate path for comparisons that branch (+3%).

The five kernels the integrator found 10 to 16% slower had two causes: the
operand of `LOOP_LT` had become a call, and rarely used helpers inlined into
the dispatcher took its registers. In instructions against 1ba69338 they are
now at 1.01 (loops, for-of), 1.00 (poly, leaf) and 0.99 (prototype), bundle at
0.50. In time, three runs of `pairs.py -n 24` gave medians of 0.94, 1.04, 0.97
for loops, 0.94, 1.14, 1.02 for poly, 0.71, 1.03, 1.09 for for-of, 1.23, 1.05,
0.88 for leaf, 0.95, 1.09, 1.07 for prototype and 1.68, 1.88, 1.82 for bundle.

Test262, all 103,970 variants, `diff262.py`: 99,187 to 99,216 at b5835864,
none lost. Most gains are date cases that no longer reach the time limit.
Pages, the private page harness's A/B run in two halves: totals hold, 1,500 of 1,500 static
exports identical. One page counted as lost passes only when the time limit
cuts it off: all 21 runs that finished fail, 6 of them on the old build,
because it then asks for something the recording doesn't have.

Kernels against `node --jitless` at that commit are in history/. We are ahead
on 10 of 23 kernels and all nine bundle loads and renders. Furthest behind:
queue 2.2x, classes 1.6x, regex 1.6x, loops and map 1.5x.

## What makes scripts force style, 24 December (jsperf)

`flush_probe.py` on 61 slow recorded pages at b5835864, medians of three runs
(seven pages at a time, so the milliseconds only compare with each other):

| Read that found style out of date | passes | pages | style s | layout s |
|---|---:|---:|---:|---:|
| all | 7,277 | 61 | 154 | 75 |
| the browser's own check in each frame (`motion_waits`) | 1,485 | 60 | 40 | 0 |
| `getBoundingClientRect` | 943 | 56 | 21 | 9 |
| `getComputedStyle(x).display` | 925 | 40 | 12 | 1 |
| `clientWidth` | 423 | 32 | 12 | 6 |
| `offsetWidth` | 418 | 42 | 5 | 9 |
| `getComputedStyle(x).boxSizing` | 376 | 20 | 5 | 0 |
| `offsetHeight` | 185 | 28 | 5 | 4 |

In 2,616 passes (36%) the same place in the code had forced one before in the
same task, with a loop in between. The last change was a `style` attribute in
3,134, a class in 830, and inserted nodes in 427. Of 2,677 passes for computed
style, 1,830 were for an object from which exactly one property was read.
`resize_frames` started only 34 passes, but 2,639 layouts (15 s).

## Syntax only while it is needed, 24 December (jsperf)

Syntax trees of loaded scripts were the largest thing in the heap of many
pages, and most functions never run. `parser_lazy.blood` has the design:

* The parser still reads everything once, for early errors and for which
  variables are captured. When a function ends, its nodes go. What stays is
  where its text and its numbers begin and end.
* A function that runs is parsed again on its own, and that syntax goes when
  it is compiled. No text is read more than twice for a function that runs.
* A full collection lets all syntax of scripts go that have started, once
  there are 16 MB of it.
* Strings and names of a script become atoms when something needs them.

61 slow recorded pages, `markdown --wait-until load`, b1217e35 against the
branch, three interleaved rounds: peak memory of all pages together -9%, of the
median page -7%, 90th percentile 389 to 350 MB. Instructions in user mode -2.5%
(sum of page minima), in the kernel -11%, cycles of the median page equal.

Nothing outside the compiler may look at a function's nodes. Whatever could
lead there says `js.ast.GONE`, which traps at once. That came too late for one
case: a script that several frames load was lent to the others after it had run
in the first, and a collection in between had let its syntax go. To look for
more of the kind, build with `KEEP_BELOW` and `SYNTAX_KEPT` at 0, `lazy: true`
everywhere and `gc_min` at 512 kB. Such a build ran Test262 (99,221 of 103,970,
none lost against 99,216 without) and all recorded pages without a trap.

## Regular expressions and WebGL state, 24 December (jsperf)

The cache of compiled expressions had 8 entries. It has 512 now, up to 4 MB,
and a literal is compiled when it is first used, not when its script is parsed.
Each WebGL call copied the state of the whole context to read one field of it.
Same pages and method: instructions -8.7% in total, -2 to -3% for the median
page; memory unchanged.

## Measuring whole pages by instructions

Times on the shared machines move by a third. Three rounds with the builds
taking turns on each page, `perf stat -e instructions:u,cycles:u` around
`browser markdown`, seven pages at a time, take four minutes. Two runs of one
build then differ by up to 1.4% in total instructions and 0.4% in memory. A few
pages race a timer against loading and do 20% more work in some runs: compare
the smallest of three as well as the medians. The output has to be the same as
in some run of the other build.

## When to collect, 25 December (jsperf)

Every collection of 61 pages (`--wait-until load`), with what asked for it,
read from outside with uprobes. Collections took about 4% of all CPU time. Before
and after, one run each: 797 to 422 collections, 10.9 to 8.2 s.

* A native that waits for a collection asked again with each allocation, 818,355
  times, and each time took the fuel away, so that calls read the clock instead.
  It asks once now.
* When a script returned to the native that called it, everything allocated since
  that native began was counted as unseen, also what a collection further in had
  just been through. With natives inside natives the whole heap was marked once
  per level, 52 times in a row on one page.
* Linking a script, raising the limit of a new page and the first look at the
  size of the process are no reasons to collect any more. A process that grew
  through styles and pictures waits for a full collection.

Whole pages differ by less than the method can tell (instructions of the median
page x1.00, cycles x0.99). Of the four pages that moved most, eight more runs per
build show equal distributions, with 7 to 14% less peak memory on the two largest.

## Going into a heap and back, 25 December (jsperf)

Every task lends the page's state (`Host`, 52 kB) to the heap it runs in. That
swapped the four tables that stay with the heap, 24 kB, out and back in again.
`lend_host` trades the other 54 fields and leaves those alone. A page with 20,000
timers: 0.54 to 0.28 G cycles, 26,000 to 14,000 per task. On recorded pages, which
have far fewer tasks per second of script, the median page takes x0.99 cycles,
within the noise. With several frames, entering a document still moves a whole
`View` of 10 kB three times, twice; that is open.
