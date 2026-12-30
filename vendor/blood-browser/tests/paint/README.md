# Paint comparisons

From the repository root with Blood on PATH:

```sh
timeout 200 blood test pkg/paint --release
timeout 300 blood build paint.probe.main -o /tmp/paintprobe
timeout 120 python3 tests/paint/compare.py /tmp/paintprobe /tmp/paint-shots
```

The Python driver needs Pillow, fontconfig and Google Chrome. Run only on
these trusted local fixtures. It takes fresh headless screenshots, stores
both PNGs and the absolute RGB difference in the output directory, and counts
a pixel once if **any channel differs by more than 16** (0..255). Both renders
are 360×240 at device scale 1, white backdrop, no scrollbars. The Blood probe
runs html.parse, the CSS engine with inline and embedded styles, layout.run
and paint.render_with. Only one system font (fc-match Arial) is registered.
No image, font metrics or layout data from Chrome are used by Blood.

Measured with Google Chrome 151.0.7922.108 and Liberation Sans on Linux.
Visible pixel counts (of 86,400) from the previous report, a fresh run
before the paint changes, and this branch with updated layout:

| Fixture | 7c69321 | Before LCD, 211881e layout | After, c3229b4 | After % |
|---|---:|---:|---:|---:|
| borders | 406 | 406 | 406 | 0.470% |
| controls | 636 | 724 | 635 | 0.735% |
| effects | 21 | 21 | 21 | 0.024% |
| filters | — | — | 0 | 0.000% |
| gradients | 0 | 0 | 0 | 0.000% |
| lists | 3,879 | 3,818 | 2,470 | 2.859% |
| servers | 748 | 748 | 748 | 0.866% |
| stack | 87 | 87 | 87 | 0.101% |
| svg | 981 | 981 | 981 | 1.135% |
| table | 13,318 | 830 | 0 | 0.000% |
| text | 7,604 | 6,727 | 3,491 | 4.041% |

The layout worker fixed the collapsed grid dimensions and later its
column distribution. On the *same* layout, closing the double-border
junctions reduced the table difference from 830 to 796. RGB subpixel
coverage on the opaque root surface and the corrected marker gap cut the
list difference to 2,758 before the newer layout landed. Glyph hinting,
fractional origin choices and the summary line still differ. The new
filter fixture covers linear channel transfer, luminance-to-alpha and
horizontal-only blur, **not** full SVG filter graphs.

The same command builds a separate 1280×720 article fixture (18 cards,
39 boxes, 54 shaped runs). At c3229b4: mean of 40 paints after one warm-up,
excluding parsing, CSS, layout and encoding: **1.39 ms** (1.00 ms in the
pre-LCD run; RGB masks cost more). Mean of ten encodes of that opaque
bitmap: image.png_encode 11.52 ms / 101,084 bytes; paint.png_encode
2.61 ms / 179,409 bytes including cloning the input for the consuming API.
This is one synthetic workload, not a live-page or end-to-end speed claim.

### Scaled decode

```sh
timeout 90 /tmp/paintprobe --decode tests/corpus/assets/{alpha.png,photo1.jpg,photo1.webp,progressive.jpg} /tmp/paint-shots/article.png
```

Reads files once; prints median ns of 11 decodes for a 128×96 request
after one warm-up, then a pixel checksum. In paired runs on the same
inputs before and after packed reduction and opaque alpha skipping,
checksums matched on all five. Alpha PNG 47 → 41 µs, JPEG 1.45 → 1.44 ms,
WebP 0.76 → 0.67 ms, progressive JPEG 1.88 → 1.81 ms, article PNG
2.97 → 1.53 ms. Small deltas may be noise. The article PNG here was the
one from before the LCD change. JPEG scaling was already in place; the
renderer still decodes synchronously on first visible use if not prepared.

### Broad filter layers

`timeout 120 node tests/paint/blur.mjs BEFORE AFTER` renders two local
workloads at 1280 × 720, compares each with a fresh Chrome capture using
the lab visual score, and prints median paint milliseconds for five
captures per release binary. This measures the paint stage rather than
PNG encoding, startup or script delays.

| Workload | ce41b6f3 | b6fed4dc | Visual, both |
|---|---:|---:|---:|
| Three oversized overlapping layers, 80px blur | 291.15 ms | 179.33 ms | 1.00000 |
| Twelve translated layers, 32px blur | 988.95 ms | 125.59 ms | 1.00000 |

These are single-machine measurements, not guaranteed timings. The
first run shared the VM with diagnostics. A perfect score means the
thresholds were met, not that every channel was identical. An odd-sized
surface test in `pkg/raster/wide_blur_tests.blood` also compares the
reduced-grid blur directly against the previous full-resolution algorithm.

### Responsive and SVG resources

`timeout 30 node tests/paint/resources.mjs BINARY` runs a self-contained
origin on loopback. Compare the selected sources and natural dimensions
of three lazy and two detached images against Chrome, and verify that
two symbols use just one SVG document request. The same picture appears
three more times, with both 1x and 2x descriptors. Chrome uses the
density-corrected size for object-fit:none and the file size as the cap
for scale-down. The enlarged case went from 97.35% at `c85ae6f3` to
99.96% at `225bd7b6`. The loader accepts only same-origin SVG
documents for external use instances; this isn't a general external
resource graph. Local clip and mask cases live in the paint unit tests.
