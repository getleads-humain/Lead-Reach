# Provisional fixed-cost diagnostics

2026-12-24T04:21:52Z · Linux 7.0.0-44-generic · 8 allowed CPU(s) · blood 0.0.21 (#ecd70744, store vintage #84dcf744)

30 rounds after warm-up; CPU steal during measurement 0.2%.

Version subprocess control (wall ms before → after): 1.009 / 0.818 / 1.240 → 1.010 / 0.816 / 1.463

Median / p10 / p90 wall ms. Separate stage runs below. Identical decoded RGBA / Markdown required.

|Page|Output|Mode|Before|After|Bytes before → after|
|---|---|---|---:|---:|---:|
| small | screenshot | cli | 8.152 / 7.381 / 9.439 | 7.596 / 6.734 / 8.627 | 19374 → 19374 |
| small | screenshot | warm | 2.719 / 2.125 / 3.168 | 2.567 / 2.058 / 3.270 | 19374 → 19374 |
| small | markdown | cli | 3.867 / 3.172 / 5.184 | 3.817 / 3.084 / 4.840 | 106 → 106 |
| small | markdown | warm | 1.071 / 0.831 / 1.517 | 1.217 / 0.842 / 2.246 | 106 → 106 |
| medium | screenshot | cli | 13.758 / 12.265 / 15.403 | 13.098 / 11.834 / 14.097 | 154626 → 154626 |
| medium | screenshot | warm | 7.472 / 5.967 / 9.186 | 6.898 / 5.669 / 8.906 | 154626 → 154626 |
| medium | markdown | cli | 5.517 / 4.979 / 7.146 | 5.684 / 4.544 / 6.612 | 7793 → 7793 |
| medium | markdown | warm | 2.205 / 1.789 / 2.690 | 2.238 / 1.873 / 2.733 | 7793 → 7793 |

## --timings medians before → after in µs (not additive)

CLI spin-up and exit include client overhead. Worker rows omit both. A dash means not recorded.

### small

| Stage | screenshot cli | screenshot warm | markdown cli | markdown warm |
|---|---:|---:|---:|---:|
| spawn | 1116 → 1090 | — → — | 818 → 884 | — → — |
| cli setup | 340 → 351 | — → — | 316 → 318 | — → — |
| io start | 814 → 822 | 84 → 82 | 659 → 720 | 60 → 55 |
| ua prepare | 462 → 490 | — → — | 412 → 436 | — → — |
| page setup | 78 → 78 | 45 → 41 | 76 → 74 | 18 → 19 |
| ua sheet | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 |
| first byte | 520 → 504 | 306 → 328 | 442 → 476 | 274 → 258 |
| event wait | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 |
| parse | 62 → 64 | 40 → 37 | 55 → 56 | 16 → 19 |
| css parse | 19 → 17 | 26 → 23 | 14 → 15 | 10 → 11 |
| realm | — → — | — → — | — → — | — → — |
| bindings | — → — | — → — | — → — | — → — |
| script | — → — | — → — | — → — | — → — |
| style | 212 → 223 | 196 → 192 | 180 → 197 | 96 → 97 |
| font index | 1813 → 1511 | 266 → 46 | — → — | — → — |
| font scan span | 1301 → 1320 | 270 → 278 | — → — | — → — |
| font decode | 464 → 495 | — → — | — → — | — → — |
| font files | 580 → 585 | — → — | — → — | — → — |
| layout | 306 → 332 | 194 → 190 | — → — | — → — |
| surface | — → — | — → — | — → — | — → — |
| image map | 0 → 0 | 0 → 0 | — → — | — → — |
| paint | 1516 → 1558 | 680 → 753 | — → — | — → — |
| encode | 399 → 406 | 198 → 211 | — → — | — → — |
| markdown | — → — | — → — | 47 → 47 | 10 → 12 |
| page close | 244 → 242 | 63 → 64 | 116 → 124 | 39 → 42 |
| io join | 11 → 10 | 56 → 56 | 8 → 7 | 38 → 38 |
| total | 7016 → 6836 | 2202 → 2114 | 1728 → 1887 | 616 → 638 |
| exit | 971 → 856 | — → — | 500 → 577 | — → — |

### medium

| Stage | screenshot cli | screenshot warm | markdown cli | markdown warm |
|---|---:|---:|---:|---:|
| spawn | 1012 → 1066 | — → — | 820 → 850 | — → — |
| cli setup | 332 → 346 | — → — | 306 → 314 | — → — |
| io start | 728 → 762 | 96 → 108 | 637 → 650 | 58 → 59 |
| ua prepare | 414 → 438 | — → — | 386 → 386 | — → — |
| page setup | 67 → 72 | 47 → 48 | 64 → 62 | 18 → 19 |
| ua sheet | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 |
| first byte | 434 → 436 | 352 → 339 | 334 → 326 | 202 → 212 |
| event wait | 224 → 186 | 249 → 244 | 140 → 140 | 149 → 180 |
| parse | 126 → 122 | 105 → 110 | 110 → 120 | 55 → 58 |
| css parse | 30 → 28 | 44 → 40 | 23 → 24 | 22 → 20 |
| realm | 494 → 487 | 376 → 362 | 452 → 439 | 238 → 246 |
| bindings | 338 → 326 | 315 → 316 | 339 → 316 | 214 → 232 |
| script | 774 → 720 | 682 → 715 | 538 → 514 | 352 → 374 |
| style | 222 → 246 | 260 → 268 | 210 → 198 | 174 → 178 |
| font index | 1540 → 1178 | 336 → 32 | — → — | — → — |
| font scan span | 1142 → 1048 | 337 → 318 | — → — | — → — |
| font decode | 360 → 354 | — → — | — → — | — → — |
| font files | 516 → 513 | — → — | — → — | — → — |
| layout | 856 → 866 | 578 → 622 | — → — | — → — |
| surface | — → — | — → — | — → — | — → — |
| image map | 3 → 3 | 3 → 3 | — → — | — → — |
| paint | 2246 → 2312 | 1669 → 1592 | — → — | — → — |
| encode | 2116 → 2190 | 1248 → 1168 | — → — | — → — |
| markdown | — → — | — → — | 62 → 60 | 48 → 58 |
| page close | 310 → 325 | 166 → 172 | 146 → 146 | 68 → 69 |
| io join | 11 → 9 | 138 → 129 | 9 → 8 | 52 → 56 |
| total | 11327 → 11065 | 6898 → 6402 | 3108 → 2992 | 1658 → 1693 |
| exit | 1031 → 974 | — → — | 596 → 548 | — → — |
