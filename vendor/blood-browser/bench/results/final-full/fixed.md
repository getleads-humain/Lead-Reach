# Provisional fixed-cost diagnostics

2026-12-25T13:37:57Z · Linux 7.0.0-44-generic · 16 allowed CPU(s) · blood 0.0.21 (#ecd70744, store vintage #84dcf744)

30 rounds after warm-up; CPU steal during measurement 0.0%.

Version subprocess control (wall ms): 0.737 / 0.638 / 0.985

Blood CLI and service: default wait. Median / p10 / p90 wall ms. Separate stage runs below. Identical decoded RGBA / Markdown required.

|Page|Output|Mode|Wall|Bytes|
|---|---|---|---:|---:|
| small | screenshot | cli | 8.349 / 7.743 / 9.620 | 19497 |
| small | screenshot | warm | 2.374 / 1.938 / 2.831 | 19497 |
| small | markdown | cli | 2.579 / 2.424 / 2.909 | 106 |
| small | markdown | warm | 0.320 / 0.302 / 0.375 | 106 |
| medium | screenshot | cli | 13.658 / 12.762 / 14.393 | 154859 |
| medium | screenshot | warm | 5.629 / 5.111 / 5.990 | 154859 |
| medium | markdown | cli | 4.256 / 3.964 / 4.867 | 7793 |
| medium | markdown | warm | 1.283 / 1.200 / 1.607 | 7793 |

## --timings medians in µs (not additive)

CLI spin-up and exit include client overhead. Worker rows omit both. A dash means not recorded.

### small

| Stage | screenshot cli | screenshot warm | markdown cli | markdown warm |
|---|---:|---:|---:|---:|
| spawn | 864 | — | 749 | — |
| cli setup | 168 | — | 152 | — |
| io start | 427 | 18 | 372 | 13 |
| ua prepare | 113 | — | 122 | — |
| page setup | 65 | 17 | 60 | 13 |
| ua sheet | 0 | 0 | 0 | 0 |
| first byte | 244 | 64 | 240 | 46 |
| event wait | 0 | 0 | 0 | 0 |
| parse | 33 | 11 | 26 | 6 |
| css parse | 30 | 7 | 24 | 3 |
| realm | — | — | — | — |
| bindings | — | — | — | — |
| script | — | — | — | — |
| style | 182 | 94 | 164 | 72 |
| font index | 1556 | 110 | — | — |
| font scan span | 1099 | 113 | — | — |
| font decode | 393 | — | — | — |
| font files | 485 | — | — | — |
| layout | 217 | 110 | — | — |
| surface | — | — | — | — |
| image map | 0 | 0 | — | — |
| paint | 2352 | 1126 | — | — |
| encode | 354 | 130 | — | — |
| markdown | — | — | 23 | 4 |
| page close | 230 | 37 | 186 | 19 |
| io join | 72 | — | 55 | — |
| total | 6425 | 1773 | 1318 | 199 |
| exit | 626 | — | 455 | — |

### medium

| Stage | screenshot cli | screenshot warm | markdown cli | markdown warm |
|---|---:|---:|---:|---:|
| spawn | 936 | — | 801 | — |
| cli setup | 190 | — | 158 | — |
| io start | 478 | 35 | 397 | 26 |
| ua prepare | 124 | — | 121 | — |
| page setup | 71 | 22 | 62 | 13 |
| ua sheet | 0 | 0 | 0 | 0 |
| first byte | 310 | 109 | 230 | 103 |
| event wait | 25 | 56 | 0 | 28 |
| parse | 109 | 46 | 96 | 47 |
| css parse | 36 | 13 | 27 | 12 |
| realm | 472 | 227 | 440 | 210 |
| bindings | 388 | 245 | 368 | 217 |
| script | 976 | 592 | 583 | 344 |
| style | 272 | 174 | 227 | 148 |
| font index | 1551 | 151 | — | — |
| font scan span | 1140 | 157 | — | — |
| font decode | 376 | — | — | — |
| font files | 502 | — | — | — |
| layout | 790 | 316 | — | — |
| surface | — | — | — | — |
| image map | 6 | 2 | — | — |
| paint | 3216 | 2000 | — | — |
| encode | 1524 | 1000 | — | — |
| markdown | — | — | 66 | 47 |
| page close | 374 | 89 | 202 | 57 |
| io join | 131 | — | 70 | — |
| total | 11395 | 5080 | 2732 | 1163 |
| exit | 900 | — | 579 | — |
