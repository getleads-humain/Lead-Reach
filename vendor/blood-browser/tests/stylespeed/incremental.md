# One-shot and incremental rendering

Follow the setup in [README](README.md). These are the same six locally
recorded documents. Run in release mode, one logical CPU for the layout
probe and two for the image experiment. Build two revisions in separate
worktrees, copying the probe to the older one when needed. The renderer
does not read any benchmark data.

```sh
timeout 240 blood build stylespeed.main -o /tmp/new
timeout 300 taskset -c 3 python3 tests/stylespeed/paired.py /tmp/pages /tmp/old /tmp/new
timeout 240 taskset -c 3 python3 tests/stylespeed/run.py /tmp/pages /tmp/new 0
timeout 300 taskset -c 3 python3 tests/stylespeed/edits.py /tmp/pages /tmp/new 0
timeout 240 taskset -c 3 python3 tests/stylespeed/edits.py /tmp/pages /tmp/new 16
timeout 180 taskset -c 3 python3 tests/stylespeed/png.py /tmp/pages /tmp/new 11
timeout 400 blood build app.main -o /tmp/browser
timeout 90 taskset -c 3 python3 tests/stylespeed/geometry.py /tmp/browser
timeout 180 taskset -c 2,3 python3 tests/stylespeed/photos.py /tmp/old-browser /tmp/browser
```

The paired runner alternates order over six new processes per executable
per page. It reports medians of first-call and subsequent (18 samples)
times, not the best run. Each fresh process starts with the same set of
Liberation fonts installed. HTML and CSS are already in memory. Engine
stage times do not measure scripts, resource loading, font discovery,
container-query feedback, or painting. The old 20.49 ms Tailwind and
54.91 ms table numbers are **not** a baseline for this run: both hardware
load and features changed (including typed @property, table sizing,
fallback font metrics and shadow sheets).

## Where the time went

- After merging 72cb202 at 7a40caa, Tailwind took 136.93 ms on the
  first style pass and 105.85 ms on repeats (run.py, 3 5). SIGPROF
  found strings being cloned and destroyed; registration conversion had
  disabled sharing. Reuse now distinguishes the raw map for substitution
  from the converted map for inheritance, keyed by em, rem and line height.
  Keep only changed pre-conversion spellings, not another whole map.
  The six static fingerprints were unchanged through 8bba3d35. A second,
  interleaved comparison on those revisions gave 167.29 → 38.16 ms
  first and 132.66 → 33.55 ms repeat for Tailwind; 110.42 → 72.80
  and 89.42 → 63.61 ms for table layout. The VM varied substantially.
- SIGPROF on table layout found repeated edge resolution and grid
  construction. Reuse measured grids only where widths cannot depend
  on the containing size. Store the two older constraint results only for
  boxes laid out twice. A fitting plain line does not need inline stack
  construction. For simple words, verify face coverage and retain the same
  shaper and segment cutter.
- For parser-only runs, use `/tmp/new FILE 12 --parse`. Four alternating
  batches of twelve warm parses before/after 1f3e56b7: github 1.618 →
  1.491 ms, mdn 1.901 → 1.821, news 0.293 → 0.294, table 6.645 →
  6.115, tailwind 1.611 → 1.523, wiki 3.408 → 3.239. Profiled short
  name lookup and string copies; use bounded word loads on the name cache
  hit path and explicit text views. The cold parse numbers below also
  include first-touch costs.
- CPU profiles: `blood build --symbols stylespeed.main -o /tmp/sym`,
  then `timeout 90 taskset -c 3 env LD_PRELOAD=$PROF_DIR/libprof.so PROF_TOP=100 /tmp/sym FILE 25 /usr/share/fonts/truetype/liberation/*.ttf`
  or `FILE 180 --parse`. For allocation sites use
  `blood profile stylespeed.main --release --no-checksum --runs 1 --warmup 0 --alloc --limit 35 -- FILE 8 /usr/share/fonts/truetype/liberation/*.ttf`.

## Synchronous edits

The direct Blood loop writes the inline style of a rendered text leaf,
then immediately reads the border rect and its text child's position.
One mode alternates background colors and one changes left padding from
3 to 11 px and back. No observer log is required. With count 0 the loop
also computes independent full style/layout after **each** of three
successive mutations, comparing CSSOM, custom properties, geometry and
glyph fingerprints with pseudo entries in canonical order.

The fast paths require one version step, no outstanding resource or
stylesheet invalidation and no selector capable of observing the changed
attribute outside the subtree. Fall back for unsupported shadow or
container dependencies. A leaf paint-only edit can rebind the style
indices in the existing tree. For geometry-only edits reuse measured
glyphs and break data, but rerun all constraints: a changed cell can
resize every column. The first reflow primes the cache; a one-shot
screenshot doesn't retain it. Replaced elements, generated content,
font changes, text mutations and structural changes use the general
layout path. This is not arbitrary incremental layout.

## Results (2026-12-24, Linux x86-64, Blood 0.0.21 release)

Paired results in ms, **1b3fe7de → e9c0c2f3**. The baseline already
includes the first registration cache and single-edit restyle changes
from this branch. Other features landed between the earlier
measurements and this comparison. Both builds used the same six files
and produced identical style and geometry hashes on all six. This table
is about individual stages, not total browser time.

| Input | HTML | Author sheets + index | First style | First layout | Repeat style | Repeat layout |
|---|---:|---:|---:|---:|---:|---:|
| GitHub | 3.60 → 3.39 | 26.28 → 23.76 | 8.78 → 8.13 | 4.89 → 4.47 | 8.17 → 6.59 | 2.95 → 2.56 |
| MDN | 3.51 → 3.73 | 3.87 → 3.78 | 16.92 → 15.97 | 7.75 → 7.62 | 16.48 → 15.00 | 5.12 → 4.91 |
| News | 0.90 → 0.88 | 0.70 → 0.68 | 1.02 → 0.89 | 1.98 → 1.97 | 0.59 → 0.77 | 1.01 → 1.04 |
| Table | 12.92 → 12.02 | 0.90 → 0.88 | 12.54 → 7.52 | 82.62 → 55.81 | 12.01 → 7.50 | 67.10 → 45.39 |
| Tailwind | 4.16 → 4.44 | 39.61 → 40.31 | 40.58 → 34.39 | 6.24 → 6.96 | 40.37 → 28.80 | 4.99 → 3.78 |
| Wikipedia | 6.01 → 5.59 | 11.46 → 11.64 | 25.84 → 24.36 | 28.10 → 22.94 | 25.22 → 22.35 | 22.99 → 19.17 |

Time per write/read pair in ms, medians after one priming write, 16
iterations. Both reads
consume the geometry, even for the paint-only write. The two padding
values were observed on every page. The verification runs matched full
recomputation for 6 pages × 2 modes × 3 edits, **36/36**.

| Input | Background: restyle | Rebind + read | Padding: restyle | Reflow + read |
|---|---:|---:|---:|---:|
| GitHub | 0.0054 | 0.0004 | 0.0324 | 1.063 |
| MDN | 0.0074 | 0.0002 | 0.0515 | 2.023 |
| News | 0.0046 | 0.0003 | 0.0141 | 0.278 |
| Table | 0.0042 | 0.0005 | 0.0546 | 29.593 |
| Tailwind | 0.1441 | 0.0024 | 0.2931 | 2.724 |
| Wikipedia | 0.2900 | 0.0043 | 0.5096 | 5.963 |

For context, before the single-edit hint (3e37ccc, 8 iterations), the
padding loop on the then-current layout cost 17.01 + 14.85 ms on wiki and
10.58 + 57.24 on table. On 8bba3d35, with the same features and 12
iterations, those were 0.51 + 6.95 and 0.06 + 31.26 respectively.
The separate JS smoke test writes 30 distinct padding widths alternating
with 30 color writes in a document with 1,000 other paragraphs. All 30
offsetWidth and bounding-rect widths matched the expected values. A final
CLI run reported 1.08 ms style and 21.02 ms layout in aggregate, not per
write. This includes initial work in the CLI job.

## PNG: median time in ms / encoded bytes

Same 1280×720 opaque viewport for each encoder, 11 calls after a warm-up,
excluding input clones. Decode and check dimensions and every RGBA byte
on the first result for each encoder. All 18 round trips matched. The
first column is the general image package. The second is the previous
paint package's fixed-Huffman encoder. The third is the new RGB-aware
Up filter plus level-1 dynamic DEFLATE. The latter trades bytes for
latency versus the general encoder, but beats fixed Huffman on both here.

| Input | image.png_encode | paint.png_encode | paint.png_balanced |
|---|---:|---:|---:|
| GitHub | 8.88 / 50,192 | 2.27 / 98,526 | 1.75 / 61,803 |
| MDN | 9.01 / 32,365 | 1.92 / 71,612 | 1.24 / 38,012 |
| News | 14.72 / 140,154 | 5.26 / 221,963 | 3.01 / 182,176 |
| Table | 15.81 / 73,118 | 3.54 / 124,141 | 1.79 / 93,443 |
| Tailwind | 14.89 / 116,403 | 4.43 / 188,973 | 2.48 / 136,680 |
| Wikipedia | 12.68 / 156,101 | 4.08 / 239,725 | 2.16 / 191,294 |

CLI and CDP route ordinary PNGs up to 64 MiB of RGBA through this path,
trying the app's run encoder first on nearly solid opaque captures. Tall
images keep their existing bounded handling. Transparent pixels retain
RGBA with a single conversion back to straight alpha.

## Visible images

CLI and CDP schedule up to two scoped CPU tasks on multi-worker pools,
borrowing immutable files. Jobs are deduplicated and bounded to 32 files,
16 megapixels total, 8 megapixels per file. A result only replaces a lazy
decode if the draw requests that exact target resolution. Jobs join before
the paint walk; this is not asynchronous display or background loading.
The visibility check covers viewport, object fit, overflow, hidden and
zero opacity, not arbitrary occlusion. Complex transforms, masks, uncertain
clips, small files, nested frames and banded output can still decode
synchronously when drawn. The paint unit test counted one job for one
visible, one offscreen, one clipped and one transparent image across two
draws with a shared cache.

Two-CPU CLI photo test (median of seven, ms, base build bf06ea9c versus
8e432800, with intervening upstream changes): all decoded screenshots
matched. Paint includes the scheduler and decoder. There is **no
consistent isolated paint win** on this VM: four-photo paint improved
35.94 → 29.85 ms in an earlier run before changing encoders and merging
other features, but not in this final pair.

| Visible | Paint | Encode | Bytes |
|---|---:|---:|---:|
| None (below fold) | 2.46 → 2.58 | 9.32 → 0.63 | 3,670 → 6,662 |
| One | 9.73 → 9.38 | 12.49 → 4.42 | 49,281 → 54,477 |
| Four | 32.52 → 33.08 | 25.33 → 9.36 | 483,551 → 558,387 |

Remaining costs: Tailwind still copies some large custom-property maps
and parses many declarations. Table reflows still visit all cells. The
first screenshot and comparable wiki stages are not yet under 15 ms each.

## Integration check after merging animation, font and layout work

Repeated the commands above at 6de71e95 against main 355ff609. That main
already has the earlier table, parser, scheduler and reflow changes. This
comparison checks the remaining delta, **not** the whole optimization.
All six static hashes matched this newer main; all 36 incremental checks
and 18 PNG comparisons passed again. Motion samples and first-letter
splits now explicitly invalidate the relevant reuse paths.

| Input | First style / layout on main | First style / layout here | Repeat style / layout here | Padding restyle / reflow here |
|---|---:|---:|---:|---:|
| GitHub | 9.73 / 4.15 | 8.83 / 3.99 | 8.05 / 2.71 | 0.025 / 1.03 |
| MDN | 17.79 / 7.25 | 16.91 / 7.13 | 14.89 / 5.09 | 0.042 / 1.88 |
| News | 0.92 / 2.18 | 0.79 / 1.87 | 0.69 / 0.89 | 0.024 / 0.48 |
| Table | 15.27 / 71.47 | 10.09 / 66.85 | 9.72 / 53.94 | 0.060 / 27.57 |
| Tailwind | 36.47 / 5.43 | 32.46 / 6.50 | 30.89 / 4.69 | 0.229 / 2.05 |
| Wikipedia | 23.56 / 25.32 | 24.77 / 23.03 | 20.19 / 19.47 | 0.482 / 6.12 |

Here, repeated Tailwind style was 39.52 → 30.89 ms; repeated table
layout was 52.67 → 53.94 ms. Don't interpret the latter as a win over
a build that already includes the grid reuse. See [measurements.tsv](measurements.tsv)
for cold HTML, sheets, all repeat values, edit modes and encoded byte counts.
