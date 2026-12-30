# Memory attribution

Use the pinned Linux toolchain. The runner needs cgroup v2 with memory
accounting and per-fd resets of memory.peak. It starts as the invoking
user in a transient systemd unit with a delegated subtree and only loopback.
The default workload is the generated corpus, not recorded pages.

    blood build pkg/app -o /tmp/browser
    blood build bench/memory -o /tmp/stages
    timeout 1900 bench/memory/run --bin /tmp/browser --out /tmp/outputs --jobs 5
    timeout 1900 bench/memory/run --bin /tmp/stages --modes probe --out /tmp/stages.jsonl
    timeout 1900 bench/memory/run --modes shell --out /tmp/shell --jobs 5

The last command needs the pinned chrome-headless-shell from bench/setup.sh.
Use --only @paired to select the fixed paired-trial subset; other values are rejected. For paired timing use --jobs 1,
--bin BEFORE --against AFTER --reps 7. Launch order alternates per page
and repetition. A row is one page; the key for each action contains peak
bytes for that isolated process tree, CPU microseconds, wall ms, exit
status, stdout size and SHA-256. Time includes launching and draining
output. This measures cgroup charges, not the sum of RSS or PSS; shared
file pages already cached by another cgroup may be charged elsewhere.
Compare like for like. Both screenshot commands use a viewport; the shell
uses the built-in screenshot command and its own completion rules.

The probe adapts an earlier memory probe. Its stage readings are
cumulative process RSS in KiB, not additive. It separates load/parse,
explicit style, layout including fonts, paint and balanced PNG. Scripts
and loader work can force style and layout earlier. The probe does not
duplicate every CLI codec choice. HWM is taken before hashing styles and
geometry. Structure counters in bytes are selected vector capacities,
not live-byte accounting: DOM includes text and attributes by length,
style and layout arrays omit nested maps and temporary working state.
JS covers all heaps; DOM, style and geometry describe the main document.
Use a release CLI for peak comparisons. A successful hash of an error or
two equal timeouts is not an output match.

Area split: memory2 investigates storage lifetimes and representation.
Restyle invalidation and layout reuse policy remain with stylespeed and
relayout; bytecode execution fast paths with jsperf. No command-line or
network policy changes in the probe. Do not commit any private inputs,
logs, or per-page identifiers.

## Generated baseline, 24 December

Release app 38eb7367 and measurement tools f9386223 (same engine).
Linux, 8 vCPU. Chrome for Testing headless shell 151.0.7922.108.
Use the commands above with --jobs 5 for every run. Compare with:

    python3 -B bench/memory/compare.py /tmp/outputs --shell /tmp/shell --stages /tmp/stages.jsonl
    python3 -B bench/memory/compare.py /tmp/outputs /tmp/outputs2
    python3 -B bench/memory/compare.py /tmp/stages.jsonl /tmp/stages2.jsonl

All 1,500 generated inputs completed in each action. CLI sweep 127.34 s,
probe 24.96 s, shell 197.29 s. These sweeps overlapped builds; do not use
their times to compare speed. Cold cgroup memory.peak in MiB:

| Action | Median | p90 | Max |
|---|---:|---:|---:|
| Blood screenshot | 10.98 | 17.10 | 127.86 |
| Shell screenshot | 91.43 | 113.27 | 376.22 |
| Blood Markdown | 5.87 | 8.77 | 27.72 |
| Blood text | 5.88 | 8.76 | 26.53 |
| Blood links | 5.91 | 8.75 | 25.97 |

Median of the individual shell/Blood ratios: 8.37. Blood had no higher
peaks and missed 3× on three pages. The two browsers' rendered output
is not expected to be byte-identical; only compare outputs between builds
of Blood. Cold results aren't warm-worker measurements.

| Largest generated screenshots | Peak | Shell | Parse RSS | Style RSS | Layout RSS | Paint RSS | Encode RSS | DOM | Boxes | Lines + text | Runs |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| paragraphs-20000 | 127.86 | 231.21 | 26.31 | 27.52 | 129.26 | 129.41 | 129.48 | 13.68 | 6.32 | 4.12 | 38.31 |
| inline-elements | 126.29 | 193.65 | 30.63 | 31.93 | 107.67 | 108.89 | 109.03 | 18.28 | 18.45 | 5.61 | 11.12 |
| table-10000 | 114.97 | 376.22 | 29.15 | 30.49 | 101.70 | 104.05 | 104.18 | 18.41 | 16.96 | 4.75 | 12.09 |
| log-page | 96.57 | 174.10 | 24.09 | 25.21 | 95.97 | 98.11 | 98.27 | 12.37 | 7.11 | 3.94 | 21.87 |

The last four columns show selected backing capacities in MiB near the
end, not a division of peak. The difference between snapshots is largest
during layout, including transient measurements and font fallback passes.
JS syntax in this corpus never reached 1 MiB; it isn't a JS stress test.

## Warm sweep

    timeout 1200 bench/memory/run --warm --bin /tmp/browser --out /tmp/worker
    timeout 1200 bench/memory/run --warm --modes shell --out /tmp/tab

The generated pages are visited serially in manifest order, with the
first page repeated as a warmup. One long-lived service with one worker
(normal worker recycling) vs one shell with each document in a fresh
context. Peak is reset per operation but includes the existing service,
renderer and retained memory, not just the incremental allocations.
The shell waits for the lab load check, fonts and two frames and uses
the lab animation stop script; Blood uses the load condition. No inference
of relative *latency* from these different paths.

## Heap attribution and isolation

    blood profile stylespeed.main --alloc --heap-live --limit 24 --no-checksum --runs 1 --warmup 0 -- "$HOME/.cache/bb-lab/corpus/gen/huge/paragraphs-5000.html" 1
    python3 -B bench/memory/stress.py /tmp/scripts
    /tmp/stages file:///tmp/scripts/compiled.html

Repeat the profile with inline-elements.html. On 38eb7367, two passes
in stylespeed (not the CLI): 32.8 MiB peak live for paragraphs, 68.9 MiB
cumulative, including 19 MiB each at FontDb.shape and its short-run cache
copy. The cache holds only 32 entries at a time. On inline-elements, 124.0
MiB peak live, 271.3 MiB cumulative; raw items accounted for 40.0 MiB of
allocations, prepared items 37.5 MiB, boxes 36 MiB and per-box work 23.7
MiB. Both profiles reported zero live at exit. These are allocation
figures, not RSS. Compiler instrumentation affects timings.

## Matched generated comparison, 24 December

[Ranking by peak after the change](generated.csv), all 1,500 generated
pages, KiB. Release 765de9d0 vs a9e94d26, using the same measurement code
in both checkouts. Shell is the fixed reference above. CLI commands
(screenshot, markdown, text, links) used the same dimensions, port, seed
and load wait before and after. All **6,000** pairs had identical bytes
and both probes reported the same computed-style and geometry digests
on all **1,500** pages. Earlier individual layout, PNG and JS steps on
38eb7367 each passed 1,500/1,500 with the combined render comparison
(`tests/stylespeed/equal generated BEFORE AFTER 4`).
Not all separate visits were identical: timers-and-order can race the
third interval against a callback after animation, and eventsource-and-
websocket varied in an intermediate digest. An extra combined-render
check on the merged build without the script wait reported two changed
pages, then one on repeat (errors-are-contained). No exclusions.

| Peak cgroup charge, MiB | Cold before | Cold after | Warm before | Warm after |
|---|---:|---:|---:|---:|
| Median | 7.43 | 6.21 | 16.98 | 23.82 |
| p90 | 13.42 | 10.56 | 35.69 | 40.89 |
| Maximum | 123.95 | 82.62 | 145.32 | 114.30 |
| Pages below 3× | 3 | 2 | 21 | 18 |
| Pages above shell | 0 | 0 | 0 | 0 |

Cold sweeps took 73.98/64.94 s; probes 15.24/18.80 s. Warm sweeps took
39.13/39.58 s and matched 1,500/1,500 PNGs. The warm median increase
includes Linux file charges: median memory.stat file at response end
0.00 → 7.07 MiB vs anon 15.24 → 15.20 MiB. The tests overlapped builds.
These are neither idle timing results nor a guarantee that each page
improves. First warm sweep (before prefaulting the executables) matched
1,499/1,500, timers-and-order differed.

    python3 -B bench/memory/export.py BEFORE AFTER SHELL WARM_BEFORE WARM_AFTER WARM_SHELL PROBE_AFTER

Only generated inputs are accepted by the exporter. It checks every input
against the generated manifest. Blank cells denote failures, not zeroes.

## Interpreting script-heavy inputs

The probe splits `heap` (capacity) from `heap_used` (length, including
unswept garbage and free cells). `heap_words` is measured in **bytes**;
together with `string_bytes` and `buffers` it sums to `heap_used`.
`syntax_used` is likewise the length-based estimate, including name and
key arrays. `syntax_nodes` and `syntax_refs` are subsets. The collector's
accounting (`last_gc_live`, `debt`, `metadata`) overlaps those totals,
and collection can have happened long before the snapshot. No collection
is triggered to obtain these counters. `preloads`, `pending_scripts` and
`src_css` describe the main document and aren't part of `net`. `decoded`
includes raster frame surfaces. None of the counters include malloc
fragmentation, committed stack pages or the executable itself.

Unit lifetime test (generated by stress.py above), release before and
after 6e438b2f, retained syntax bytes reported by the probe:

| Fixture | Before | After |
|---|---:|---:|
| All functions called | 23,024,324 | 2,040,192 |
| One cold sibling per unit | 23,536,364 | 23,532,792 |

The second case deliberately keeps its tree: uncompiled functions still
need it. Never send a retired tree to an external-script reuse cache.
The reuse path must skip fully compiled non-module units, or mark a
unit as reserved for reuse **before** its first compile. Otherwise the
next page can try compiling from empty vectors.

## Alternating trials

    timeout 700 bench/memory/run --bin BEFORE --against AFTER --jobs 1 --reps 7 --modes screenshot,markdown --out /tmp/paired --only @paired
    python3 -B bench/memory/timing.py /tmp/paired

The same named `@paired` selection is applied to both warm and cold trials. It is the fixed trusted regular expression shown in the historical command (site fixtures whose variant begins `0-`, plus the listed representative IDs); it never compiles operator input. Other `--only` values use the restricted literal filter grammar below. Compare the sums of per-page medians, plus the 10th percentile, median
and 90th percentile of after/before for the individual pages. Lower is
better. Sums of peaks aren't a throughput or concurrency estimate. The
script reports no timing ratio if even one trial in the group failed or
had mismatched bytes. In particular use it for the output commands,
not the shell or probe.

## Recorded real pages

The replay driver and score comparison for recorded real pages needed a
private recorded page set and harness. Neither is published, so those
scripts are not included here; the generated-page commands above are the
reproducible part.

## Subdocuments and script lifetimes, 24 December

Release app d81ca6e7 vs 2dd1ad14. Repeat in order before, after, after,
before, before, after:

    timeout 40 node tests/page/frame-pressure.mjs BIN 12 12000 5000 1024

Both returned [12,5000] on every run with 12 external requests.
RSS in KiB was 230004, 231316, 231204 before and 124428, 124496,
124320 after. Elapsed seconds were 0.79, 0.79, 0.76 and 0.66, 0.64,
0.63 respectively. Only the syntax of a successful external classic
script is shared inside a page. Each frame has its own global declaration
checks, name cache, object shapes, heap and bytecode. The byte comparison
is on decoded script source, not a URL, script ID or hash. A navigation
drops the table. The `frame_syntax` probe counter is a subset of
`syntax_used`, not additional storage.

The ordinary group from the alternating command above matched on all 252
repetitions per mode. Sums of page medians for screenshots: CPU 805.87 →
738.51 ms, wall 1098.77 → 1001.88 ms, individual CPU ratios p10/50/90
0.831/0.928/1.014. Markdown: CPU 256.63 → 228.57 ms, wall 641.83 →
623.42 ms, CPU ratios 0.791/0.890/1.015. The four large pages also
matched on all 28 repetitions per mode; screenshot CPU 979.77 → 948.63
ms, sum of median peaks 445.82 → 303.41 MiB. Not every ratio was below
one, and these generated cases do not establish production parity.

The extra stress.py cases isolate two hypotheses. On a469ed9a plus the
earlier lifetime changes vs a trial of discarding syntax on pre-entry
failure and growing a trailing array in place, three probe pairs matched
per fixture on style and geometry. Repeated lexical conflicts: syntax
23,009,184 → 2,052,864 bytes, median peak 49,324 → 31,172 KiB. Source
ranges and the script record remain available for coverage. The dense
array trial only reduced heap length from 40,954,009 to 40,700,329 bytes
and increased median peak 61,460 → 62,500 KiB. Not adopting that change.

Across the seven full repetitions (summing actual times in each trial,
not per-page medians), ordinary screenshot CPU ranged 803.9–827.9 ms on
A vs 726.1–755.0 on B; Markdown 248.8–260.3 vs 223.4–241.1. Large-page
screenshot CPU was noisier: 902.0–1028.6 vs 892.3–987.4. The full
scripts-on CLI sweep matched 6,000/6,000 byte pairs. Cold screenshot
maxima 123.70 → 80.31 MiB. No inference of script scheduling equivalence
on real pages from those numbers.

### Repetition gate

Before promoting a candidate, run the static comparison:

    timeout 1100 bench/memory/run --static --bin BEFORE --against AFTER --jobs 4 --modes screenshot,markdown,text,links,snapshot --out /tmp/paired-static
    python3 -B bench/memory/compare.py /tmp/paired-static --top 1

Static means --no-js and no wait for a page script. The fifth action is
a caller-side inspection: compare title and HTML plus rectangles and 22
computed properties of each element, after pausing animations at time
zero. Only the four ordinary CLI commands compare raw stdout; for
inspection we compare the serialized data, not timing metadata.

Static on the same d81ca6e7 / 2dd1ad14 pair: 1,500 of 1,500 matched
for each of the four commands and for the inspection. Zero errors.

The pool can be configured with a much larger limit than the JS budget.
An idle worker can retain enough resident memory after an expensive page
to affect the next page's scripts. The pool now finishes the previous
response as usual, then retires a worker keeping more than a quarter of
the interpreter's page budget or half the configured supervisor limit,
whichever is smaller. This does not cap or abort the current job. Ordinary
pages still use a warm worker and cached system fonts. The active-job
limits and the configurable maximum page count are unchanged.

Layout's between-task loans handle large inline scripts and other eligible
units outside the external-script pool. A unit with such a loan must not
release its arena on its own final compile: another frame may not yet
have compiled that function. Both kinds of pages keep their own function
metadata and source for coverage.

## Integrated frame sharing

Release fc5f7bbb vs 053d9c95, same commands and alternating trial order
as above. This baseline **already has** the between-task loans.

* The frame-pressure fixture returned [12,5000] on all six launches.
  RSS A 145576/148844/147456 KiB (A/A range 3268), B
  126824/127528/127100. Wall A 0.85/0.85/0.81 s (range 0.04), B
  0.66/0.65/0.68.
* All 560 output pairs in the alternating timing set matched. Ordinary
  screenshot CPU, sum of per-page medians, 924.17 → 853.59 ms
  (p10/50/90 ratios 0.834/0.914/1.025); Markdown 290.62 → 250.99 ms
  (0.763/0.875/0.939). Individual trial sums on A ranged 907.9–962.7
  and 283.7–308.9 ms respectively. The four large screenshot cases
  were close on CPU, 1081.03 → 1071.14 ms (A range 1023.5–1169.5),
  but had much smaller peaks (median page ratio 0.679).
* The static combined CLI comparison in the earlier private harness was
  byte-identical across all 1,500 generated inputs; it compares PNG,
  HTML, text and Markdown in one invocation with page scripts off.
  Separate --static links and snapshot checks also matched 1,500/1,500,
  including rectangles and the 22-property sample.
* For a warm control, run `bench/memory/run --warm --bin BIN --out FILE`
  with `--only @paired`, A B A B A B. All 120 pairs matched.
  For the 36 ordinary pages, total screenshot CPU by run in ms was
  816.2/632.6/740.9 (A/A spread 183.6) versus 777.7/649.9/681.9.
  Wall ms were 1060.3/757.3/916.1 (spread 303.0) versus
  916.9/780.4/818.6. Don't infer a throughput guarantee from this spread.
