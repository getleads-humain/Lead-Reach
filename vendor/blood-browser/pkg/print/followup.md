# Print follow-up — Linux release

## 64530ce2, 24 December

All sixteen physical page margin boxes now accept labels and page counters.
The focused verifier also checks their coordinates on an asymmetrically
inset page at scale 1.5. These are clipped, single horizontal lines, not
arbitrary CSS layout inside margins.

`timeout 320 env KEEP_PDF=1 node pkg/print/verify.mjs /tmp/b27 --compare`:
60/60 validated; counts matched on 59/60, 95 sheets versus 94 in Chrome.
Mean visual 96.37%, text 99.19%; 19/60 visual, 51/60 text and 16/60
both at 99%. The perspective case reached 99.27% visual and 100% text
on the preceding 99ccbb92 run. The extra sheet in the wiki layout is
still open. 16,058 bytes and 44.79 ms per sheet; 97.88 s end to end
while another build was running. Compare quality, not throughput, across
these runs; there were other engine changes from main.

`timeout 210 python3 -B pkg/print/robust.py /tmp/b27 500`: 416 PDFs,
84 BadJob, no worker traps or timeouts (9.68 s). Before reuse of sampled
shadows, one 96-page stress job hit the two-second worker cutoff twice.
The same shadow was being sampled at every cut until the pixel budget
was exhausted. Reusing the image object for equal paths, colors and
blur radii keeps the shadow on later sheets. That file went from
1,174,597 to 230,637 bytes. Only small path descriptions and PDF object
references are retained, never extra copies of the raster surface.

## 196351af

Run with the commands in [README](README.md#reproduce) and Chrome 151.0.7922.108.
All 60/60 generated documents passed qpdf, pdftoppm and pdftotext.
Blood produced 95 sheets vs 94 from Chrome. Page counts matched
on 59/60. Per Blood sheet: 16014 bytes, 35.46 ms. Shared VM, not a
controlled performance measurement.

| Revision | Mean visual | Mean text | Visual ≥99% | Text ≥99% | Both |
|---|---:|---:|---:|---:|---:|
| `3ab340d3` (before PDF fixes) | 96.26% | 98.00% | 18 | 48 | 15 |
| `196351af` | 96.34% | 98.91% | 17 | 50 | 15 |

The generated sample does not systematically exercise print-specific features.
Both revisions include unrelated changes from main. The focused checks in
[verify.mjs](verify.mjs) test actual annotations, selected-page numbering,
page margin labels, repeating fixed content, heading links, background
suppression, retained foreignObject text and text-overflow extraction.

The baseline rerun used the old verifier's checks with the same current
grayscale/slight Chrome driver. End-to-end verifier elapsed time was
73.88 s → 83.62 s. The datetime-local control dropped just below the
visual gate (99.02% → 98.98%). Text similarity on the calendar page
rose from 58.93% to 100%, and on the chat page from 86.49% to 99.45%.
One page-count mismatch remains: the wiki template has a table-like list
and staggered column content, and Blood still uses four sheets to Chrome's
three. Poppler reported Type 3 glyph warnings on Chrome references.
The previous oversized ToUnicode entry on the chat PDF no longer appears.

`timeout 220 python3 -B pkg/print/robust.py "$BIN" 500`: 412 PDFs and
88 rejected jobs (BadJob), no observed worker traps or timeouts, 8.53 s.
This is a fixed set of hostile fixtures, not a guarantee against arbitrary input.

| Document | Blood pages | Chrome pages | B/page | ms/page | Visual % | Text % |
|---|---:|---:|---:|---:|---:|---:|
| gen/text/weight-100 | 1 | 1 | 14890 | 35.96 | 98.35 | 100.00 |
| gen/text/decoration-line-through-dotted | 1 | 1 | 14643 | 26.49 | 98.83 | 100.00 |
| gen/box/border-outset-5 | 1 | 1 | 6061 | 49.15 | 98.68 | 100.00 |
| gen/box/size-0-min-width-300px-width-100px | 1 | 1 | 5702 | 44.71 | 99.45 | 100.00 |
| gen/position/float-right-8-clear-none | 1 | 1 | 11192 | 47.46 | 96.69 | 100.00 |
| gen/position/sticky-2 | 1 | 1 | 8742 | 19.54 | 97.38 | 100.00 |
| gen/flex/justify-space-around-row-reverse | 1 | 1 | 4553 | 31.91 | 99.78 | 100.00 |
| gen/flex/flex-0-1-300px | 1 | 1 | 6321 | 28.52 | 99.39 | 95.31 |
| gen/grid/columns-auto-auto-auto-n5 | 1 | 1 | 4907 | 29.07 | 99.80 | 100.00 |
| gen/grid/case-9 | 1 | 1 | 5283 | 28.16 | 99.69 | 100.00 |
| gen/background/gradient-7-60px-40px | 1 | 1 | 19798 | 42.98 | 99.74 | 100.00 |
| gen/background/image-100-30-no-repeat | 1 | 1 | 1539 | 59.04 | 99.41 | 100.00 |
| gen/color/rgba-20-120-200-5 | 1 | 1 | 4127 | 36.00 | 99.79 | 100.00 |
| gen/color/currentcolor | 1 | 1 | 4067 | 28.17 | 99.75 | 100.00 |
| gen/effects/transform-7-0-0 | 1 | 1 | 9134 | 58.44 | 98.36 | 83.64 |
| gen/effects/clip-path-5 | 1 | 1 | 6696 | 48.80 | 99.43 | 94.44 |
| gen/table/separate-auto-300px | 1 | 1 | 10983 | 47.49 | 97.69 | 100.00 |
| gen/table/spans-2 | 1 | 1 | 6667 | 63.42 | 94.02 | 98.84 |
| gen/i18n/vi-article | 1 | 1 | 15551 | 48.29 | 97.46 | 100.00 |
| gen/i18n/hy-article | 1 | 1 | 19132 | 43.76 | 94.92 | 100.00 |
| gen/encoding/shift-jis | 1 | 1 | 6509 | 82.17 | 99.77 | 100.00 |
| gen/encoding/windows-1256 | 1 | 1 | 5445 | 21.60 | 99.88 | 100.00 |
| gen/form/input-datetime-local | 1 | 1 | 6741 | 25.23 | 98.98 | 98.11 |
| gen/form/sign-up-stacked-de | 1 | 1 | 13986 | 34.59 | 95.62 | 100.00 |
| gen/svg/filters | 1 | 1 | 1696 | 36.74 | 98.69 | 100.00 |
| gen/svg/art-11 | 1 | 1 | 2263 | 32.43 | 99.85 | 100.00 |
| gen/image/format-gray-png | 1 | 1 | 10685 | 35.56 | 99.12 | 100.00 |
| gen/image/object-fit-cover-0-0 | 1 | 1 | 7307 | 23.27 | 99.71 | 100.00 |
| gen/selector/p-nth-child-2-of-y | 1 | 1 | 7732 | 36.00 | 98.67 | 100.00 |
| gen/selector/root-p-y | 1 | 1 | 7711 | 21.75 | 98.67 | 100.00 |
| gen/cascade/rules-9 | 1 | 1 | 11299 | 56.90 | 98.69 | 100.00 |
| gen/cascade/values-9 | 1 | 1 | 7692 | 46.03 | 98.67 | 100.00 |
| gen/quirks/heights-and-boxes-html401-loose | 1 | 1 | 8444 | 101.15 | 99.63 | 100.00 |
| gen/quirks/element-4 | 1 | 1 | 5444 | 38.01 | 99.85 | 100.00 |
| gen/site-news/2-th-1280 | 5 | 5 | 23825 | 8.52 | 87.84 | 96.42 |
| gen/site-article/2-he-1280 | 3 | 3 | 21591 | 27.36 | 89.59 | 99.13 |
| gen/site-docs/2-en-1440 | 2 | 2 | 18931 | 28.53 | 93.06 | 100.00 |
| gen/site-shop/2-fr-1280 | 3 | 3 | 38279 | 31.34 | 96.19 | 100.00 |
| gen/site-product/2-ja-1280 | 2 | 2 | 30152 | 35.62 | 96.37 | 100.00 |
| gen/site-dashboard/2-en-768 | 2 | 2 | 12840 | 31.51 | 93.62 | 97.83 |
| gen/site-landing/2-ko-1280 | 3 | 3 | 9159 | 38.06 | 96.98 | 100.00 |
| gen/site-pricing/2-zh-1280 | 2 | 2 | 22478 | 77.89 | 95.57 | 99.37 |
| gen/site-wiki/2-en-768 | 4 | 3 | 17193 | 13.33 | 63.10 | 99.53 |
| gen/site-forum/2-ru-390 | 3 | 3 | 31425 | 30.12 | 92.38 | 99.68 |
| gen/site-search/2-ar-1280 | 2 | 2 | 22324 | 39.06 | 92.30 | 100.00 |
| gen/site-email/2-en-768 | 3 | 3 | 12163 | 17.31 | 89.87 | 100.00 |
| gen/site-profile/2-hi-390 | 2 | 2 | 54358 | 33.72 | 87.40 | 77.02 |
| gen/site-invoice/2-de-1440 | 1 | 1 | 22831 | 36.08 | 94.87 | 100.00 |
| gen/site-gallery/2-th-768 | 3 | 3 | 12322 | 23.35 | 98.16 | 98.46 |
| gen/site-kanban/2-he-390 | 1 | 1 | 28605 | 45.49 | 97.86 | 98.24 |
| gen/site-calendar/2-en-1440 | 1 | 1 | 17358 | 74.42 | 96.89 | 100.00 |
| gen/site-chat/2-fr-1280 | 1 | 1 | 27720 | 82.85 | 93.67 | 99.45 |
| gen/site-login/2-ja-390 | 1 | 1 | 24081 | 207.92 | 98.71 | 100.00 |
| gen/site-resume/2-en-1440 | 1 | 1 | 20827 | 33.20 | 94.57 | 100.00 |
| gen/site-recipe/2-ko-1280 | 2 | 2 | 14190 | 38.48 | 95.54 | 99.60 |
| gen/site-gov/2-zh-1280 | 2 | 2 | 18776 | 41.95 | 97.69 | 100.00 |
| gen/site-changelog/2-en-1440 | 3 | 3 | 13200 | 19.75 | 94.84 | 100.00 |
| gen/site-api/2-ru-1280 | 5 | 5 | 11229 | 17.27 | 94.75 | 100.00 |
| gen/site-jobs/2-ar-1280 | 2 | 2 | 17556 | 20.08 | 95.18 | 100.00 |
| gen/site-notfound/2-en-768 | 2 | 2 | 7634 | 20.89 | 98.81 | 99.36 |
