# Author sheet costs and first-pass rendering

Compare the same engine, not old numbers from the previous review: CSS,
layout and paint changed on main. Before: 0059baf8 with only the --sheets
probe from 22efaad8. After: 29c065d7. Release builds with symbols,
Liberation fonts, 1280×720. The timing scripts are in this directory.

```sh
timeout 240 blood build --symbols stylespeed.main -o /tmp/after
timeout 240 taskset -c 3 python3 tests/stylespeed/sheets.py /tmp/pages /tmp/before /tmp/after --pairs 14 --repeat 6
timeout 280 taskset -c 3 python3 tests/stylespeed/paired.py /tmp/pages /tmp/before /tmp/after 14
timeout 180 taskset -c 3 python3 tests/stylespeed/stages.py /tmp/pages /tmp/before /tmp/after --rounds 6 --verify
timeout 190 taskset -c 3 python3 tests/stylespeed/edits.py /tmp/pages /tmp/after 0
```

The --sheets probe extracts the style texts once. Each iteration constructs
a new engine before starting the timer and destroys it after stopping it.
Parse includes all author sheets, index includes set_sheets with registration,
conditions, layer order, selector filters and declaration-block deduplication.
The paired probe times extraction too. Don't add medians from different
runs. Numbers on this shared machine vary considerably under load.

## What changed

- Tailwind has 5,721 parsed style rules in the recorded input. The first
  push to a Blood vector allocates room for at least four entries. Most
  selectors here have just one compound; most rules have one selector and
  one declaration. Reserve one when the parser knows this, including the
  longhand expansion and the first reference in class/id buckets.
- Move the original tokenizer source into the sheet, and the final rule
  context into its output rule. Keep the clone when declarations are
  interrupted by nested rules. Avoid decoding property names twice and
  doing two keyword lookups on each function.
- Evaluate repeated media and supports conditions once per reindex, in
  separate bounded caches. Reuse the last rank inside a layer. Compute
  style attribute dependencies and scope flags as selectors are built.
  Hash subject and ancestor names in the same pass for non-leaves.
- Layout keeps break decisions on segments and at the two inline boundaries
  that need them rather than an extra array for every byte of page text.
  Cut simple alphanumeric runs directly at single spaces and allocate split
  glyph spans in bulk. No persistent page or font cache was added.
- Experiments not kept: token links for matching brackets and lazy slot
  assignment in rowspan-free tables. Neither clearly won on the probe.
- The subsequent bench integration (4da6a15f) uses the compiled UA sheet
  in both deferred-engine cache misses. The sparse PNG encoder keeps
  the run budget when retrying after encountering transparency.

## Author parse and index (ms, medians)

|Input|Rules|First parse|First index|Repeat parse|Repeat index|
|---|---:|---:|---:|---:|---:|
|GitHub-like|3,686|18.10 → 15.67|5.01 → 3.34|11.91 → 10.82|4.86 → 3.24|
|MDN|563|2.08 → 1.78|0.51 → 0.38|1.71 → 1.58|0.46 → 0.33|
|News|98|0.53 → 0.41|0.20 → 0.12|0.29 → 0.24|0.12 → 0.07|
|10,000 rows|2|0.11 → 0.11|0.04 → 0.04|0.005 → 0.004|0.026 → 0.025|
|Tailwind|5,721|27.24 → 20.56|7.98 → 3.41|14.74 → 11.28|7.51 → 3.35|
|Wikipedia|1,236|7.49 → 6.21|2.56 → 1.41|5.32 → 5.00|2.07 → 1.50|

The repeated columns still construct new sheets and a new engine each
pass; only the allocator, file data and process are warm. SIGPROF on 86
iterations of --sheets showed reindex and recursive inline-dependency
checks accounting for 7% and 5% respectively, with allocator/libc and
string destruction prominent. These percentages include teardown, unlike
the probe's split timers.

## Whole static pass (ms, medians)

|Input|Author incl. extraction|First style|First layout|Repeat style|Repeat layout|
|---|---:|---:|---:|---:|---:|
|GitHub-like|26.41 → 23.61|10.53 → 10.38|4.72 → 5.06|9.84 → 9.69|3.59 → 3.42|
|MDN|3.87 → 2.98|16.28 → 14.85|13.43 → 15.65|15.67 → 14.77|10.94 → 10.49|
|News|0.82 → 0.77|1.07 → 1.11|1.78 → 1.84|0.78 → 0.75|0.90 → 0.88|
|10,000 rows|0.87 → 0.89|9.73 → 8.53|58.77 → 52.64|9.06 → 8.70|40.93 → 37.40|
|Tailwind|31.46 → 22.56|24.59 → 25.65|4.87 → 4.91|27.02 → 22.18|3.94 → 3.28|
|Wikipedia|12.40 → 9.36|22.61 → 20.27|22.46 → 20.94|19.82 → 18.94|16.57 → 16.35|

## Verification and limits

Six pages: no fingerprint or PNG mismatches. All 36 edit vs full
recomputation checks matched. On a separate ten-round stages.py pass on
Tailwind alone, peak RSS fell from 55,040 to 47,872 KiB; the six-page
median and maximum fell from 39,296 / 56,640 to 37,856 / 56,064 KiB.
On the 30 installed documents from [the previous run](cold.md), a two-round
--verify check likewise reported zero differences. The local sample's
median / maximum peak was 22,144 / 71,680 → 22,048 / 70,720 KiB.

CPU scheduling noise is substantial. In the six-round screenshot probe,
the sum of the six page medians across stages was effectively flat at
410.0 → 409.0 ms: the measured combined sheet/index cost fell from 75.7
to 63.8 ms, but paint went from 92.1 to 99.7 and encoding from 14.4 to
17.0, neither modified in this comparison. The first-pass gains in the
table and Wikipedia cases above still leave both above the latency goals.

## Integration check

After merging bcb57150, compared 4da6a15f against a detached copy of it
with the 0059baf8..29c065d7 CSS and layout changes removed (retain the
deferred engine's prepare_ua call). All six style and geometry hashes
and PNG byte fingerprints still matched. Repeated the 36 incremental
edit checks on this merge. The earlier first-pass numbers deliberately
exclude the concurrent changes to flex layout, line breaking and startup.
