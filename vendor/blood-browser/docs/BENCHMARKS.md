# Browser benchmarks

Version 0.1.1, 25 December 2026, against headless
Chromium (`chrome-headless-shell` 151.0.7922.108). Everything ran on one
machine per table, without a network. The numbers on the website and in the
README come from these runs. Revisions such as `3e483fa3` in the raw files are
from the development repository, which isn't public.

**In short:** small pages and automation are far faster than in headless
Chromium. Real pages with all their scripts are about twice as fast.

**The rule for repeats** was set before the first number: a run in which
other programs took more than 1% of the processor time doesn't count and is
repeated. The first undisturbed run counts, whatever it shows.

## Public crawl and Puppeteer script

`bench/demo.sh` runs the public scripts and site of the
[Lightpanda demo repository](https://github.com/lightpanda-io/demo),
unchanged. 8 cores of an AMD EPYC, median of three rounds, a new browser for
each. [Raw](../bench/results/final/demo/raw.jsonl),
[spreads](../bench/results/final/demo/results.md).

| | Blood Browser | Headless Chromium |
|---|---:|---:|
| Puppeteer script, 100 runs, its own timer | 0.58 s | 4.42 s |
| The same, whole command | 0.80 s | 4.51 s |
| Memory for it (PSS) | 31.5 MiB | 264 MiB |
| Crawl of 933 pages, one at a time | 3.77 s | 14.49 s |
| Processor time for the crawl | 1.27 s | 21.18 s |
| Memory for the crawl (PSS) | 27.9 MiB | 964 MiB |

On a second machine with 16 cores the
[order was the same](../bench/results/final-demo-16-cores/results.md): 0.61 s
for the script and 5.09 s for the crawl. Headless Chromium failed all three
rounds of 100 runs there, because the script waits only 100 ms for a price.

## Real pages

240 pages of the live web, recorded once and replayed offline, eight at a
time, scripts on. The recordings contain other people's pages, so they aren't
in this repository, and these two tables can't be repeated from it.

**Markdown.** Six cores for the browser, two for the recordings, median of
three rounds. Blood Browser writes the Markdown; Chromium only hands over its
HTML, so it has less to do. [Raw totals](../bench/results/final/pages).

| | Blood Browser | Headless Chromium | Factor |
|---|---:|---:|---:|
| Pages a second, scripts on | 22.9 | 10.7 | 2.1 |
| Pages a second, scripts off | 334 | 35.7 | 9.4 |
| Peak memory, scripts on | 1.9 GB | 2.8 GB | 1.5 |

**HTML.** Both hand over the page's HTML after the load event. Another, slower
machine, so compare the columns and not the two tables.
[Raw totals](../bench/results/final/pages/html.jsonl).

| | Blood Browser | Headless Chromium | Factor |
|---|---:|---:|---:|
| Pages a second | 8.60 (7.21 to 8.97) | 4.67 (4.34 to 5.07) | 1.8 |
| Processor time for a page | 0.63 s | 1.21 s | 1.9 |
| Peak memory | 2.1 GB | 2.7 GB | 1.2 |
| Failed pages, each round | 0 | 1 | |

## Our own test pages

`bench/final.sh`, 16 cores of an AMD EPYC, 20 repetitions.
[Raw](../bench/results/final/full/raw.jsonl),
[all cells](../bench/results/final/full/results.md),
[machine](../bench/results/final-full/host.txt).

| Median | Blood Browser | Headless Chromium |
|---|---:|---:|
| Start to picture, small page | 20 ms | 144 ms |
| Memory for that (PSS) | 16.5 MiB | 187 MiB |
| A picture in a running browser, 32 pages | 5.2 ms | 74 ms |
| Pictures a second, 16 at once | 501 | 55 |
| Markdown a second, 16 at once | 1,506 | 66 |
| New context, page and a shop's checkout over CDP | 5.9 ms | 32 ms |
| A session and the same checkout over WebDriver | 18 ms | 185 ms |

- **These are small pages.** They show the fixed costs, not what a heavy site
  takes. The real pages above are closer to daily use.
- **8 of 40 pages were left out**, all named in
  [gates.json](../bench/results/final/full/gates.json). On seven of them our
  picture at the load event differs from Chrome's: six framework apps and a
  page that fetches data draw a moment later in ours. One photo came out
  differently when Chrome repeated it.
- Chromium's Markdown is made by Turndown inside the page, ours by the browser.
- [A second machine](../bench/results/final-full-8-cores/results.md), slower
  and with 8 cores, says the same: 32 against 258 ms from start to picture.

## Size on disk

The measured program is one file of 26.4 MB, 13.2 MB as a download. The
published one is 26.9 MB: it's the same code, linked so that it also runs on
older Linux systems. The unpacked `chrome-headless-shell-linux64`
151.0.7922.108 takes 273 MB, 120 MB as a download.

## Running

Linux x86-64, recent systemd and cgroup v2 with resettable memory.peak
(kernel ≥6.12), sudo, Node 24, npm, unzip, curl, Blood on PATH and Google
Chrome 151.0.7922.108. From the repository root:

```sh
bench/setup.sh  # once, online: lab fonts, framework apps, matching shell, Turndown, release build
blood build app.main -o out/blood-browser  # again after source changes
bench/run.sh --quick
bench/run.sh --profile
bench/run.sh --full
bench/run.sh --latency  # 20 reps, full page list, no saturation sweep
bench/run.sh --audit   # untimed 40-ID lab + viewport + Markdown checks
bench/run.sh --verify  # untimed 40-ID lab check only
bench/run.sh --stress  # untimed warm control through concurrency 32
node --test bench/test.mjs
```

The runner uses sudo only to ask systemd for an isolated transient service
running **as you**, with loopback only and a delegated cgroup. The driver
and lab server stay outside browser cgroups. One-minute load > half the
vCPU count, >1% steal or >15% non-idle ticks over 2.5 seconds rejects a timing run.
Look under out/bench for raw.jsonl, gates.json and results.md (regenerate
with `node bench/report.mjs DIR`); quick appends medians to bench/history.jsonl.
Full and latency-only use 20 measured repetitions. Never use quick for final figures.

Cold control timing is wall time immediately before process launch
(including the small shell exec trampoline) to seeing a complete PNG file,
not browser teardown. Rotate browser order every repetition. Require lab
visual ≥99% against installed Chrome, matching dimensions, white blank,
expected text and title (added after the first smoke runs), and comparable nontrivial ink coverage on small; require byte stability
per browser. These two fixed static controls are not corpus passes.
CPU is the change in cgroup cpu.stat usage_usec, memory.peak is reset
on the same open descriptor before each cell (includes charged page cache,
not all resident mappings). PSS and RSS are maxima of tree sums over
smaps_rollup walks targeting 5 ms intervals; a walk can take longer and
short-lived peaks can be missed. RSS double counts shared memory.

## Workloads

- Full: 40 IDs in [pages.mjs](../bench/pages.mjs) chosen in advance by
  subject. Includes malformed HTML, large layouts, local images, CJK,
  RTL, scripts, React, Vue, Svelte, Angular, Next and Nuxt. Quick: first
  three (text, article, scripted DOM), small startup rather than both,
  warm latency and throughput at 1 and 4 (one or more waves), three repetitions, 119 s hard
  limit. A timeout is a failed run, not a smaller sample.
- The unmodified `tests/run compare` gates each corpus ID by content
  hash. Save its full verdict as compare.json, including the reference
  Chrome version and font fingerprint. Match exact IDs because the lab
  CLI accepts substring filters. No score override for missing bindings,
  script errors, timeouts, etc. Lab full-page/settling settings still
  apply to this **untimed** check.
- All timing uses one instance of the lab server, no Internet, each
  fixture's viewport, DPR 1, PNG or UTF-8 Markdown, load (not network
  idle or additional waits). In a second untimed gate check the actual
  warm load-time view of **both** Chromes and Blood against the lab
  reference's viewport crop (visual ≥99%). Require nonempty Markdown
  and nonempty rendered reference text. Parse each output with the
  pinned CommonMark parser; keep labels and code but not destinations,
  list numbering or image metadata. Normalize NFC, retain letters,
  marks and numbers, and require ≥95% lab trigram Dice similarity for
  every pair and each against rendered text. This extra sanity check isn't
  an assessment of Markdown quality. It can conservatively exclude
  different interpretations of a page from the Markdown workload. A page
  with no words still contributes a screenshot if it passes both visual
  gates. No empty result contributes to Markdown latency or throughput. An app still loading data at
  load can fail even if it eventually renders. Never substitute timing
  results from the comparison job.
- The blank and small static startup controls are separate from the
  40 IDs. Also exercise the service on the small control (against
  Chrome, same warm checks). If **zero** corpus IDs qualify, throughput
  rows explicitly say **control only**, not a corpus result. In measured
  cells a changed byte stream or error aborts the run; no replacing slow
  observations or keeping just the fast successful ones.
- Cold is new processes with hot OS and font caches. After the initial
  smoke, use a throwaway profile per Chromium executable for the run,
  incognito for cold so no HTTP state survives. Chrome and shell both
  support headless --screenshot here. No personal profile or disabling
  the Chrome sandbox. See raw.jsonl for exact launch arguments (paths
  parameterized; replace the control URL for the other input).
- Warm: one running service with eight workers, one running Chrome
  and one shell. Blood uses POST /v1/screenshot or /v1/markdown with no
  session. Chrome uses CDP on a persistent websocket; every request
  creates a new context and target, sets the same lab fonts and viewport,
  matches load by navigation loader ID, then captureScreenshot
  (optimizeForSpeed) or Runtime.evaluate with Turndown 7.2.0 injected,
  removing style/script/noscript. Includes conversion, transfer to the
  Node client and closing the context. Fresh page caches on both sides;
  do not flush OS, executable or font caches. Blood Markdown may skip
  visual resources; Chrome loads normally. Both produce the full body,
  not a readability distillation.
- Per-page warm latency at one outstanding request; full throughput
  separately at 1/2/4/8/16/32 closed-loop clients, both tasks. One
  preflight per page and an extra untimed batch for each throughput
  concurrency; then 20 paired rounds per cell. Every batch rotates the
  same mixed corpus order for all three engines and repeats the whole
  mix until it has at least twice as many pages as clients. Throughput
  is completed pages / batch wall time including ramp and drain. CPU
  per page is whole-tree CPU seconds / batch size. Linear interpolation
  between adjacent sorted values at q(n−1). Discard high-steal runs
  (>1% over timing phase); quick and latency-only retain those diagnostics
  with a warning. The full command also exits nonzero in this case.
  A fast idle check cannot guarantee lack of contention during a run.
