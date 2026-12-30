# Provisional fixed-cost diagnostics

2026-12-24T03:52:07Z · Linux 7.0.0-44-generic · 8 allowed CPU(s) · blood 0.0.21 (#ecd70744, store vintage #84dcf744)

30 rounds after warm-up; CPU steal during measurement 0.8%.

Version subprocess control (wall ms): 1.208 / 1.070 / 1.347

Median / p10 / p90 wall ms. Separate stage runs below. Identical decoded RGBA / Markdown required.

|Page|Output|Mode|Wall|Bytes|
|---|---|---|---:|---:|
| small | screenshot | cli | 11.501 / 10.661 / 12.530 | 21377 |
| small | screenshot | warm | 3.565 / 2.971 / 3.977 | 21377 |
| small | markdown | cli | 4.375 / 3.800 / 5.127 | 106 |
| small | markdown | warm | 1.120 / 0.884 / 1.406 | 106 |
| medium | screenshot | cli | 18.923 / 17.367 / 20.271 | 153321 |
| medium | screenshot | warm | 9.904 / 8.201 / 12.598 | 153321 |
| medium | markdown | cli | 7.992 / 7.017 / 9.523 | 7793 |
| medium | markdown | warm | 2.774 / 2.409 / 3.300 | 7793 |

## --timings medians in µs (not additive)

CLI spin-up and exit include client overhead. Worker rows omit both. A dash means not recorded.

### small

| Stage | screenshot cli | screenshot warm | markdown cli | markdown warm |
|---|---:|---:|---:|---:|
| spawn | 1468 | — | 1226 | — |
| cli setup | 423 | — | 328 | — |
| io start | 973 | 94 | 803 | 58 |
| ua prepare | 513 | — | 451 | — |
| page setup | 92 | 50 | 84 | 18 |
| ua sheet | 0 | 0 | 0 | 0 |
| first byte | 698 | 459 | 600 | 344 |
| event wait | 0 | 0 | 0 | 0 |
| parse | 64 | 47 | 64 | 15 |
| css parse | 23 | 27 | 18 | 9 |
| realm | — | — | — | — |
| bindings | — | — | — | — |
| script | — | — | — | — |
| style | 248 | 233 | 240 | 86 |
| font index | 2242 | 406 | — | — |
| font scan span | 1568 | 413 | — | — |
| font decode | 620 | — | — | — |
| font files | 770 | — | — | — |
| layout | 422 | 250 | — | — |
| image map | 0 | 0 | — | — |
| paint | 2277 | 1112 | — | — |
| encode | 601 | 294 | — | — |
| markdown | — | — | 51 | 10 |
| page close | 336 | 84 | 159 | 41 |
| io join | 14 | 74 | 10 | 46 |
| total | 9005 | 3388 | 2226 | 676 |
| exit | 1282 | — | 655 | — |

### medium

| Stage | screenshot cli | screenshot warm | markdown cli | markdown warm |
|---|---:|---:|---:|---:|
| spawn | 1443 | — | 1470 | — |
| cli setup | 409 | — | 432 | — |
| io start | 960 | 95 | 972 | 66 |
| ua prepare | 516 | — | 526 | — |
| page setup | 92 | 56 | 93 | 19 |
| ua sheet | 0 | 0 | 0 | 0 |
| first byte | 670 | 370 | 724 | 234 |
| event wait | 394 | 312 | 296 | 198 |
| parse | 156 | 108 | 160 | 62 |
| css parse | 43 | 44 | 37 | 19 |
| realm | 640 | 428 | 606 | 299 |
| bindings | 484 | 292 | 500 | 301 |
| script | 1118 | 737 | 807 | 474 |
| style | 309 | 274 | 311 | 178 |
| font index | 2142 | 393 | — | — |
| font scan span | 1506 | 402 | — | — |
| font decode | 550 | — | — | — |
| font files | 739 | — | — | — |
| layout | 1243 | 692 | — | — |
| image map | 5 | 4 | — | — |
| paint | 3592 | 2282 | — | — |
| encode | 3164 | 1287 | — | — |
| markdown | — | — | 97 | 66 |
| page close | 494 | 208 | 256 | 79 |
| io join | 16 | 181 | 44 | 67 |
| total | 16530 | 7942 | 4785 | 1992 |
| exit | 1572 | — | 1114 | — |
