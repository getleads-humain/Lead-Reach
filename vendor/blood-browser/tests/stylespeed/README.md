# Style and layout probe

See [author-sheet parsing, indexing and layout](author.md) for the latest round.
See [cold rendering, offline stage totals and RSS](cold.md) for the previous measurements.
See [one-shot, edit-loop, image and PNG results](incremental.md) for the previous round.
From the repository root, with Blood on PATH, Python 3 (beautifulsoup4,
playwright), curl, Google Chrome and fonts-liberation:

```sh
timeout 240 python3 tests/stylespeed/record.py /tmp/pages
timeout 240 blood build stylespeed.main -o /tmp/probe
timeout 240 python3 tests/stylespeed/run.py /tmp/pages /tmp/probe 0 > /tmp/check
timeout 240 taskset -c 3 python3 tests/stylespeed/run.py /tmp/pages /tmp/probe 3 5
timeout 240 python3 tests/stylespeed/run.py /tmp/pages chrome 7
timeout 240 blood profile stylespeed.main --release --no-checksum --sample --lines -- /tmp/pages/wiki.html 20 /usr/share/fonts/truetype/liberation/*.ttf
# repeat with --alloc instead of --sample --lines
```

Record only once. Don't commit pages. This is a sample, not a replay of
all resources: up to five stylesheets per page (on GitHub, light theme,
primitives, global, GitHub and repository), inlined in place. No JS,
subresources, web fonts or intrinsic image dimensions. Synthetic table
includes zebra stripes to measure structural matching. Chrome reads the
same HTML via set_content in a fresh JS-disabled context with requests
blocked. We sum durations of devtools.timeline UpdateLayoutTree and Layout
events through Page.getLayoutMetrics, taking medians after a warmup.

Blood prints counts of style records and boxes then milliseconds:
cold HTML parse, UA setup, author sheet parse/index, first style and
layout, repeated full style_all and layout.run. The last two reuse the
document, engine and font database, not results. No teardown or paint.
3 5 means five fresh processes, three additional iterations each. Use
zero iterations instead to fingerprint all 475 CSSOM names plus custom
properties per element and pseudo, and geometry including line fragments
and glyphs; diff /tmp/check against a fresh run after each change. These
are regression checks, not a claim that both browsers compute the same
layout or support the same CSS.

## Measurements, 2026-12-24

Linux x86-64 VM, Blood 0.0.21 release, one pinned logical CPU. Before:
211881e plus the probe only. After: 7baadb0 (same engine revisions plus
the speed work). Both used the same recordings, runner at 447149f.
For a checkout without the probe, copy tests/stylespeed and add
"tests/stylespeed" to workspace.blood. Capture names: github = python/cpython,
mdn = CSS display, news = Hacker News, tailwind = Tailwind display docs,
wiki = English Wikipedia Blood, table = 10,000 rows, three cells each.

Median ms, style / layout. Chrome 151.0.7922.108 ran unpinned; its two
columns are trace totals, not repeated calls on an already-parsed page.
They can include several updates. Compare **first** as well as repeat.
Chrome also has more complete CSS, font fallback and a different treatment
of unavailable resources. This is not a browser speed ratio.

| Input | First before | First after | Repeat before | Repeat after | Chrome UpdateLayoutTree / Layout |
|---|---:|---:|---:|---:|---:|
| github | 29.20 / 4.89 | 6.64 / 3.62 | 28.72 / 3.72 | 5.39 / 2.28 | 26.46 / 38.80 |
| mdn | 266.75 / 11.78 | 7.39 / 6.12 | 208.44 / 7.95 | 6.41 / 3.81 | 20.70 / 63.35 |
| news | 2.70 / 2.58 | 0.49 / 1.62 | 2.04 / 1.20 | 0.41 / 0.78 | 6.98 / 18.58 |
| table | 340.16 / 86.87 | 5.38 / 67.93 | 327.22 / 66.68 | 5.43 / 54.91 | 149.71 / 312.64 |
| tailwind | 850.65 / 10.90 | 22.19 / 4.53 | 754.20 / 7.31 | 20.49 / 2.82 | 61.01 / 63.73 |
| wiki | 64.90 / 26.02 | 16.63 / 17.90 | 59.16 / 19.90 | 15.36 / 14.00 | 57.07 / 168.80 |

Setup, median ms, before → after. Small differences are within run noise.

| Input | HTML | UA | Sheets + index | Computed records | Boxes |
|---|---:|---:|---:|---:|---:|
| github | 3.34 → 3.07 | 0.29 → 0.21 | 20.93 → 20.22 | 2053 → 398 | 2981 |
| mdn | 3.66 → 3.28 | 0.25 → 0.20 | 2.55 → 3.04 | 17437 → 874 | 4156 |
| news | 0.70 → 0.65 | 0.23 → 0.29 | 0.51 → 0.50 | 633 → 66 | 1204 |
| table | 11.22 → 11.10 | 0.25 → 0.26 | 0.69 → 0.58 | 20007 → 11 | 70005 |
| tailwind | 3.18 → 3.08 | 0.23 → 0.20 | 26.79 → 24.44 | 11623 → 1933 | 3053 |
| wiki | 4.48 → 4.42 | 0.23 → 0.22 | 9.31 → 7.86 | 4640 → 1468 | 8884 |

The recorded-page timings exclude streaming, resource discovery and page
adapter work. They do not reproduce live-page timings.
All six before/after fingerprint pairs matched, including custom values,
box edges, text, lines and runs. New layout features from main change the
geometry baseline; don't compare across different feature revisions.

## Profiling and decisions

- On this VM perf_event_paranoid=4 prevents PC sampling. For the Blood
  fallback, run `sh tools/prof/build.sh` in the Blood source tree, export
  `PROF_DIR=$HOME/blood-src/target/prof` and add `--sampler sigprof`.
  It reports symbols, not lines; --alloc provides line-level sites.
  Disable stdout checksums only for profiling: timing output varies.
- On the wiki capture after the first sharing change, matching and collection
  accounted for 20.5% and 5.7% of sampled CPU. Saturated ancestor filters
  sent selectors for absent classes through the full matcher. The table
  spent quadratic time counting preceding elements. Initial allocation
  sites included growing 1008-byte styles and repeatedly tokenizing
  variables. Tailwind copied large registered-property maps even for
  pseudos with no local declarations.
- Recheck actual hits, cascade attributes, parent style and any attr()
  dependency before sharing. All new caches live for a walk or layout run;
  they do not depend on correct cross-document invalidation.
- UA setup was about 0.2 ms so the sheet remains readable source. Layout
  already memoizes intrinsic sizes and measures before line breaking. No
  threads were added: avoid extra memory and synchronization without a
  demonstrated small-machine win. Large-table layout and Tailwind cascade
  remain the clearest misses; wiki first-pass times still exceed 15 ms.

## After merging later features

Reran the same command at 1df69c1 after merging 3835134. This time the
fingerprints matched a separate build of 3835134 on **6/6** pages.
That main already includes earlier speed commits. The new fallback
metrics and layout features change geometry relative to the earlier
table; use the feature-matched comparisons above to measure gains.

| Input | First style / layout | Repeat style / layout |
|---|---:|---:|
| github | 7.14 / 3.89 | 6.67 / 2.70 |
| mdn | 8.46 / 6.15 | 6.40 / 3.63 |
| news | 0.53 / 1.66 | 0.43 / 0.77 |
| table | 8.70 / 69.57 | 8.76 / 50.92 |
| tailwind | 26.16 / 5.22 | 24.35 / 3.40 |
| wiki | 16.31 / 18.56 | 15.50 / 15.24 |

## Differential gates

Use identical harness sources on both engine revisions. The probe now visits
every custom property using CSSOM order on both sides. The previous internal
map order depended on how removals and inherited copies were represented:
changing only this order changed the Tailwind digest. The canonical comparison
still includes each property name *and* computed value, and hashes geometry
and glyphs separately.

```sh
timeout 60 node tests/corpus/generate.mjs
timeout 800 python3 tests/stylespeed/verify.py "${BB_LAB:-$HOME/.cache/bb-lab}/corpus/gen" /tmp/oldprobe /tmp/newprobe
timeout 900 tests/stylespeed/equal generated /tmp/old /tmp/new 3
```

The verify probe checks static HTML with inline CSS. The equal gate uses
the actual application, compares decoded pixels and dimensions, serialized
HTML, text, Markdown and link targets/text, and fails on any error or
difference. It runs in a loopback-only namespace and never prints URLs or
page contents. Generated pages include script execution; timer and network
completion order may vary even between two runs of a single build. Do not waive mismatches as timing noise without controls.

For a synthetic synchronous geometry and computed-style loop, run
`timeout 180 python3 tests/stylespeed/turns.py BEFORE AFTER`. It includes
insertions, class, ID and attribute changes, repeated writes and detached
edits. It compares all 211 observations, HTML, Markdown, text and the
PNG before printing timings. The script timer includes work forced by
the reads; don't add it to style or layout. Pass `repeat` after the job
count to the equal gate for reverse-order controls on all mismatches.
A repeated mismatch still fails.

### Synchronous read regression (synthetic only)

Linux x86-64, release, one pinned CPU, seven alternating invocations
(`taskset -c 3 python3 tests/stylespeed/turns.py … --rounds 7 --elements 400`).
Times in ms, medians. The same 211 observations and all output comparisons
matched at every step. Compare within each pair of engine bases.

| revision | style | layout | script | total |
|---|---:|---:|---:|---:|
| 9bfc0be2, integrated before | 14.09 | 21.74 | 37.32 | 50.54 |
| local mutation batches | 2.69 | 11.00 | 14.69 | 28.37 |
| plus transition comparison and sparse blurs | 2.37 | 10.59 | 14.01 | 27.11 |
| plus sparse custom properties and zero-alpha culling | 2.97 | 11.87 | 16.37 | 30.09 |
| 79a12584 after intervening merges | 2.35 | 8.71 | 12.19 | 23.68 |
| 0d6cd408 IDs, attributes, positions and sheet recycling | 2.60 | 9.54 | 13.32 | 23.72 |

This loop benefits mostly from batching multiple attribute writes to one
leaf, and no work for detached or redundant writes. It doesn't load new
sheets or have many custom properties. No gain from the last changes is
apparent on this particular loop. The transition cache is per update and
the dependency masks are conservative, not a way to skip the equality
checks at the end of the loop.

The last row was the initial experiment, not the shipped engine. The broader
invalidation and rule-loan changes were rolled back together; passing
static and synthetic checks is not sufficient to enable them.

### Initial selective invalidation experiment (historical)

`timeout 180 taskset -c 3 python3 tests/stylespeed/deps.py BEFORE AFTER --pairs 8 --lists 200`
checks 170 synchronous observations per case and also compares all render
outputs including the screenshot. The synthetic sources are self-contained.
Use d81ca6e7 and the experiment at 4e396b5f. On this 8-vCPU Linux VM, one
pinned CPU, release builds. Three consecutive invocations of the command
above gave these medians of the nested style timer, with the baseline
spread (maximum minus minimum of the three run medians). An earlier
single invocation measured appreciably higher times on both builds.

| Synthetic case | Before ms | A/A spread ms | Trial ms |
|---|---:|---:|---:|
| Class changes across +, ~, filtered nth and :has | 8.866 | 0.553 | 1.321 |
| Numeric root custom property followed by a consumer | 4.912 | 0.090 | 0.553 |
| Building a sheet before adopting it | 6.754 | 0.685 | 0.935 |

These are **not production speedups**. This initial experiment did not
qualify. It was disabled by default; see the later comparison below.
Switching `Engine.set_selective_updates` rebuilds the dependency index.
It does not enable ID, positional tree-edit or sheet
ownership experiments. Test both sides of any change to the selector
filters: avoiding work when a name occurs only on the subject and still
updating siblings or ancestors after removed as well as added names.

The scripts-off gate here runs both the render and links commands with scripts disabled
and no injected evaluation, at each generated fixture's viewport and
capture extent. It compares all render payload bytes including encoded
PNG, decoded pixels and raw links output.

```sh
timeout 1200 tests/stylespeed/equal generated-static BEFORE AFTER 4
```

### Transition work during restyle

`tests/stylespeed/deps.py BEFORE AFTER --case motion --pairs 5 --lists 200`
starts delayed width transitions, then alternates inherited color writes
with reads of style, geometry and the running effects. The delay keeps the
observations independent of the sampling time. The motion timer is nested
in style and includes other post-cascade work; do not sum the two.
This synthetic test isolates the scaling cost, not the production verdict.

For a fixed-base comparison, use release builds d3a4ab63 and 8451ba8c.
On one pinned CPU (`taskset -c 3`), three invocations with `--pairs 7
--lists 200` gave these medians of the nested style timer. A/A spread is
the range of the three baseline medians, in ms.

| Write/read case | Before ms | A/A spread ms | Trial ms |
|---|---:|---:|---:|
| Inherited color during active transitions | 300.296 | 16.489 | 233.679 |
| Relational class | 14.267 | 1.656 | 14.809 |
| Root measurement | 5.292 | 0.469 | 6.341 |
| Constructed sheet | 9.899 | 1.611 | 9.338 |

Only the active transition case demonstrates a win. The root case was
slower; the selective invalidation experiments above were **off** on
both sides. Do not extrapolate these figures to whole pages.

### Mixed batches and transition sites

Release fc5f7bbb vs 822e98ac on the same VM, three invocations each of
the following, timed in ms as above. These are synthetic inputs only.

```sh
timeout 165 taskset -c 3 python3 tests/stylespeed/deps.py BEFORE AFTER --pairs 7 --lists 200
timeout 165 taskset -c 3 python3 tests/stylespeed/turns.py BEFORE AFTER --rounds 7
```

| Write/read case | Before ms | A/A spread ms | After ms |
|---|---:|---:|---:|
| Inherited color during active transitions | 380.181 | 32.941 | 159.058 |
| Relational class | 12.052 | 3.951 | 2.044 |
| Root measurement | 7.027 | 0.957 | 0.828 |
| Constructed sheet | 8.794 | 2.138 | 1.223 |
| Mixed turns | 3.38 | 0.28 | 3.19 |

The mixed-turn result is within baseline variation. The transition index
stores only IDs for the current document and style pass; effects and
their cancellation order still belong to the animation code. When an
existing transition loses its rule, cancel it before rejecting unlisted
properties.

Selective updates now default on. To isolate them in a test engine call
`set_selective_updates(false)`. The journal checks every connected target
in a mixed attribute batch, not just the first one. A filtered position or
sibling dependency can require restyling the parent, and a dependency
inside `:has()` can require a full walk. Direct writes of unused root
measurements require a unique top-level element. Constructed sheets still
expose edits to script before adoption. Those builds did not include ID, structural position or rule reuse; see the later comparison below.

### Mixed structure, IDs and rules

Compare a0613c66 to e1bfd79a, both release, same VM. With pinned CPU 3,
three invocations per case, these are medians of nested style time and
the baseline range across invocations (ms). Compare within a row only.
The render payload and all synchronous observations must match before
the harness will print timings.

```sh
for c in mixed ids rules; do
  timeout 190 taskset -c 3 python3 tests/stylespeed/deps.py BEFORE AFTER --case "$c" --pairs 5 --lists 200
done
timeout 165 taskset -c 3 python3 tests/stylespeed/turns.py BEFORE AFTER --rounds 7
```

| Case | Baseline | A/A spread | Trial |
|---|---:|---:|---:|
| Insert/remove with class and style changes, filtered nth | 9.096 | 2.118 | 1.755 |
| Unrelated then related IDs, sibling and ancestor reads | 202.239 | 28.059 | 13.912 |
| Toggle an active sheet beside 500 rules, then edit CSSOM | 28.692 | 2.164 | 16.258 |
| Existing synchronous read loop | 3.03 | 0.61 | 2.90 |

Large changes are confined to the targeted controls. The existing loop
does not show a gain beyond noise. These synthetic checks do not replace
production qualification.

### Why a style pass was made, and why it was wide

`--timings --json` has three or more numbers for every kind of style pass: `why CAUSE #us`, `#n` (passes) and how many
elements were matched because of a whole subtree (`#whole`), a name in a changed rule (`#name`), a changed list of children
(`#place`), what they inherit (`#heir`), and for themselves (`#itself`). An element that kept its rules isn't counted. `CAUSE` is what the
log held (`attr`, `state`, `text`, `kids`, `sheets`, `unlogged`), `frame` for animations, `anew` for a new start and nothing for a first pass. After `|` stands
what made whole subtrees part of it:

| Word | Meaning |
|---|---|
| `added` | a subtree came or moved |
| `place`, `places` | rules on order or emptiness whose subject has no name: near something with a name, or anywhere |
| `inside`, `beside` | the changed name decides for unnamed elements below, or for siblings: `.a *`, `.a ~ *` |
| `unnamed` | a `:has()` or `:focus-within` decides for unnamed elements |
| `shadow`, `host`, `turned`, `meaning` | shadow trees, automatic direction, and attributes like `dir` and `lang` |

Nothing of the page is in these words. `Engine.restyle` promises the values of a new start. Two randomized tests in
`pkg/css/restyle_fuzz_tests.blood` compare them, with sheets, shadow trees, containers, layers, registered properties, animations and slots given
back; `pkg/engine/web/motion_restyle_tests.blood` does it for transitions. A new shortcut needs a case there that fails without it.
