# Cold rendering, stage totals and memory

The probe starts after loading the font files. One parsed document, new CSS
engine, style once, layout once, 1280×720 viewport, Liberation faces, static
HTML, no network. Separate setup columns for HTML, built-in UA sheet plus
index, and author sheets plus combined index. Times are elapsed milliseconds.
These aren't CLI wall times; see [bench/fixed](../../bench/fixed/README.md)
for spawn, I/O, font discovery, JS initialization and full screenshot timing.

## Replaying recordings

Run from the repo root, **offline**. Use just one selector command. The
directory must be new and outside git. Don't share the inputs or individual
results of recordings you don't own.

```sh
export PATH="$HOME/.blood/bin:$PATH"
timeout 240 blood build --symbols stylespeed.main -o /tmp/after
# Use the same probe source for both builds.
timeout 90 python3 tests/stylespeed/corpus.py sites "${BB_LAB:-$HOME/.cache/bb-lab}/sites" /tmp/set30
# Local fallback, NOT a sample of the sites archive:
timeout 90 python3 tests/stylespeed/corpus.py docs /usr/share/doc /tmp/set30
timeout 360 taskset -c 3 python3 tests/stylespeed/stages.py /tmp/set30 /tmp/before /tmp/after --rounds 6 --verify
```

The selector keeps the first 30 usable documents in archive order. In the
fallback it takes one distinct installed document per package, largest
first within the package, then a second, etc. UTF-8 input; only available
directly linked CSS is inlined, up to 16 MiB per document. No scripts,
imports, external fonts or images, rendering of frames, or browser loading
policy. This is a pipeline profile, not a site fidelity score.

Each round starts a fresh process for each build, alternating order. Sum
page medians per stage rather than taking the median across the corpus:
slow pages should count proportionately. RSS is GNU time peak resident KiB
for the whole child, not cumulative allocation volume. PNG output (including
its bytes) is checked every round; --verify also compares computed-style and
geometry fingerprints, including glyphs, in separate untimed processes. An
error, timeout or mismatch fails the run. The script prints only aggregates.

## Optimization series

- Stage the UA sheet from its source at compile time. Engines own independent
  clones; no shared mutable user, author or shadow state. For a deferred
  engine the two cache misses (UaCache.parse, Engine.prepare_ua)
  should also use css.builtin_sheet() when the branches come together.
- Profiled selector visits. Long tag buckets could send every anchor to
  sibling-relative matches for names absent from the document. Use the same
  conservative positive-name check as for universal candidates. At most
  2,048 tag refs per large full-document walk, reset with every walk.
  Reject unrelated primary language subtags before allocating subtag lists.
  Don't repeatedly sort all matched rules for each pseudo and each phase.
- CSS dense property indexes now take one byte per property. A set
  membership bit guarantees the key exists, so indexes beyond 255 can be
  recovered in the uncommon large-block case. Visit the existing set bits
  in dependency order at computation time.
- The layout shaper compares short text against the existing text arena;
  no per-miss copy for cache verification. Skip the FontDb run cache when
  layout already caches those results. Reuse the shaper's coverage filters
  in ASCII setup. Reuse the summed advance of a single unbroken word.
- When every fragment is a whole run in order, move the run arena wholesale.
  Split, reordered, elided and retained runs still use the general emitter.
  For auto-height text cells the auto table algorithm has already installed
  fixed edges. Try the normal single-line formatter directly; constraints,
  percentage edges, fixed tables and non-fitting lines take the general path.
- Repeated opaque scanlines already have all-zero Up residuals. Skip packing
  them. A SIMD unchanged-block variant didn't win on the local 30; not kept.
- Local SIGPROF samples across the 30 (four processes per page, --stages;
  run a symbol build with the Blood profiler's libprof.so and PROF_TOP=200)
  showed box creation, inline preparation, segment cutting and run emission
  in layout, and rasterization and ink bounds in paint. This is a more
  text-heavy mix than the six; don't extrapolate these weights to live sites.
  A second parent Bloom filter and more speculative arena reservations didn't
  show repeatable gains and were dropped.
- Reuse registration conversions across font sizes only when all typed
  conversions are known to be independent of font and line height. Otherwise
  keep the per-unit key. No cross-document cache.

## Matched build and commands (2026-12-24)

After: a846785b. Before: the same tree with just this round of engine
optimizations removed. Both include the intervening integration through
c4299717 and the container-binding adaptation. Don't compare the absolute
fingerprints to last round: upstream CSS/layout and UA changes affected
four pages even without this work.

```sh
# In a disposable detached worktree at the after commit:
timeout 240 blood build --symbols stylespeed.main -o /tmp/after
git diff b3f863b5 a846785b -- pkg | git apply -R
git diff 8a9c9b32 89bba678 -- pkg/{css,fonts,layout,paint} | git apply -R
timeout 240 blood build --symbols stylespeed.main -o /tmp/before
# Back in the checkout with the updated scripts:
timeout 240 taskset -c 3 python3 tests/stylespeed/paired.py /tmp/pages /tmp/before /tmp/after 24
timeout 90 taskset -c 3 python3 tests/stylespeed/paired.py bench/fixed /tmp/before /tmp/after 30
timeout 300 taskset -c 3 python3 tests/stylespeed/edits.py /tmp/pages /tmp/after 0
for dir in /tmp/pages /tmp/set30; do
  timeout 340 taskset -c 3 python3 tests/stylespeed/stages.py "$dir" /tmp/before /tmp/after --rounds 8 --verify
done
```

The six recorded/generated inputs are the ones in [the original
probe](README.md). For each build take 24 first measurements and 72 warm
measurements (three repeats per fresh process). Medians on this shared VM
vary even for unchanged code, including HTML parsing. Don't use small
differences as evidence of improvement. The stage totals below use a
separate eight-round sample and the screenshot code path.

## Stage totals (ms)

**No sites archive was mounted on this VM.** The selector was
smoke-tested with synthetic archive data, but the 30 here are installed
offline HTML documents (4,847,765 bytes), not a sites result. No
recorded site was revisited. Rerun with recordings to establish
which stage dominates real sites.

|stage|six before|six after|30 local before|30 local after|
|---|---:|---:|---:|---:|
|Layout|108.06|105.77|371.61|339.50|
|Paint|91.61|90.02|238.58|231.91|
|PNG|13.95|13.82|100.80|99.27|
|HTML|31.38|32.45|99.70|96.42|
|Style|84.09|82.25|63.79|55.94|
|UA|3.44|1.27|16.23|5.33|
|Author/index|77.38|80.32|10.08|11.11|
|Sum|409.91|405.89|900.80|839.47|
|Median peak KiB|39424|39360|22272|22208|
|Largest peak KiB|57088|56448|71488|71552|

Six and 30 both reported zero failures and zero differences. All 36 edit
comparisons (two modes, three changes, six inputs) matched independent full
recomputations. No claim of an RSS reduction across the board: the largest
local document peak rose by 64 KiB, under 0.1%. These are fresh process
peaks, not a long-lived service soak. New match filters, registration keys
and run lookups live only for one walk; no new persistent document cache.

## Per-page medians, ms (before → after)

|page|first style|first layout|warm style|warm layout|
|---|---:|---:|---:|---:|
|GitHub-like|9.41 → 9.45|4.60 → 4.43|8.92 → 9.18|2.80 → 2.93|
|MDN|16.07 → 15.44|15.51 → 15.86|15.70 → 15.97|12.00 → 11.52|
|News|0.99 → 0.86|2.12 → 1.91|0.82 → 0.75|1.14 → 1.04|
|10,000 rows|8.44 → 8.55|63.05 → 56.07|8.31 → 8.55|43.80 → 40.40|
|Tailwind|26.97 → 23.98|5.58 → 5.06|27.46 → 24.51|3.86 → 3.91|
|Wikipedia|22.88 → 21.28|24.91 → 21.39|22.70 → 19.25|19.81 → 17.98|

|page|HTML|UA/index|author/index|
|---|---:|---:|---:|
|GitHub-like|3.98 → 4.03|0.49 → 0.20|27.47 → 26.65|
|MDN|3.89 → 3.52|0.48 → 0.19|4.17 → 4.07|
|News|0.89 → 0.91|0.74 → 0.22|0.81 → 0.88|
|10,000 rows|13.59 → 13.00|0.61 → 0.23|0.86 → 0.90|
|Tailwind|3.99 → 3.91|0.50 → 0.20|33.17 → 34.66|
|Wikipedia|5.76 → 5.66|0.55 → 0.21|12.59 → 11.82|

For bench/fixed/small.html (30 fresh pairs), UA/index 0.704 → 0.232,
subsequent sheets/index 0.060 → 0.134, first style 0.106 → 0.122,
first layout 0.357 → 0.309. This captures engine setup, not the
one-shot browser process. The probe still constructs both indexes.

**Remaining costs.** The target of 15 ms per Wikipedia stage isn't met.
On Tailwind, even just parsing and indexing author sheets costs more than
matching and computation; remeasure after the
inherited-variable changes. The large table still builds and measures all
70,005 boxes; the geometry API needs them, including offscreen rows.
