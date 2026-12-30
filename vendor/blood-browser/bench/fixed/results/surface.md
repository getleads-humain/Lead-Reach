# Provisional fixed-cost diagnostics

2026-12-24T04:34:29Z · Linux 7.0.0-44-generic · 8 allowed CPU(s) · blood 0.0.21 (#ecd70744, store vintage #84dcf744)

30 rounds after warm-up; CPU steal during measurement 0.8%.

Version subprocess control (wall ms before → after): 1.034 / 0.883 / 1.254 → 1.037 / 0.904 / 1.239

Median / p10 / p90 wall ms. Separate stage runs below. Identical decoded RGBA / Markdown required.

|Page|Output|Mode|Before|After|Bytes before → after|
|---|---|---|---:|---:|---:|
| small | screenshot | cli | 8.724 / 8.041 / 9.784 | 8.102 / 7.508 / 9.762 | 19374 → 19374 |
| small | screenshot | warm | 2.881 / 2.277 / 3.239 | 2.601 / 2.214 / 3.221 | 19374 → 19374 |
| small | markdown | cli | 3.925 / 3.431 / 4.348 | 4.071 / 3.455 / 4.579 | 106 → 106 |
| small | markdown | warm | 0.943 / 0.817 / 1.208 | 0.971 / 0.779 / 1.356 | 106 → 106 |
| medium | screenshot | cli | 18.086 / 15.717 / 24.040 | 16.697 / 14.091 / 20.410 | 154626 → 154626 |
| medium | screenshot | warm | 8.307 / 7.232 / 10.066 | 8.312 / 7.450 / 11.147 | 154626 → 154626 |
| medium | markdown | cli | 6.955 / 6.122 / 7.602 | 7.398 / 6.467 / 7.977 | 7793 → 7793 |
| medium | markdown | warm | 3.193 / 2.725 / 3.908 | 3.400 / 2.812 / 4.371 | 7793 → 7793 |

## --timings medians before → after in µs (not additive)

CLI spin-up and exit include client overhead. Worker rows omit both. A dash means not recorded.

### small

| Stage | screenshot cli | screenshot warm | markdown cli | markdown warm |
|---|---:|---:|---:|---:|
| spawn | 1122 → 1061 | — → — | 1035 → 954 | — → — |
| cli setup | 340 → 370 | — → — | 360 → 366 | — → — |
| io start | 843 → 830 | 90 → 101 | 860 → 804 | 61 → 54 |
| ua prepare | 502 → 460 | — → — | 531 → 472 | — → — |
| page setup | 82 → 78 | 50 → 48 | 80 → 79 | 22 → 21 |
| ua sheet | 0 → 1 | 0 → 0 | 0 → 2 | 0 → 0 |
| first byte | 467 → 476 | 322 → 325 | 514 → 451 | 252 → 210 |
| event wait | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 |
| parse | 61 → 61 | 39 → 42 | 59 → 70 | 18 → 19 |
| css parse | 19 → 18 | 26 → 27 | 16 → 16 | 11 → 11 |
| realm | — → — | — → — | — → — | — → — |
| bindings | — → — | — → — | — → — | — → — |
| script | — → — | — → — | — → — | — → — |
| style | 223 → 219 | 218 → 212 | 206 → 192 | 110 → 108 |
| font index | 1818 → 646 | 298 → 76 | — → — | — → — |
| font scan span | 1332 → 1532 | 305 → 315 | — → — | — → — |
| font decode | 476 → 427 | — → — | — → — | — → — |
| font files | 601 → 604 | — → — | — → — | — → — |
| layout | 299 → 308 | 224 → 222 | — → — | — → — |
| surface | — → 1093 | — → — | — → — | — → — |
| image map | 0 → 0 | 0 → 0 | — → — | — → — |
| paint | 1667 → 680 | 882 → 802 | — → — | — → — |
| encode | 413 → 464 | 220 → 212 | — → — | — → — |
| markdown | — → — | — → — | 46 → 52 | 12 → 13 |
| page close | 236 → 217 | 70 → 69 | 130 → 134 | 40 → 41 |
| io join | 10 → 8 | 72 → 64 | 8 → 8 | 42 → 36 |
| total | 6814 → 5897 | 2702 → 2334 | 2042 → 1950 | 602 → 538 |
| exit | 782 → 896 | — → — | 575 → 644 | — → — |

### medium

| Stage | screenshot cli | screenshot warm | markdown cli | markdown warm |
|---|---:|---:|---:|---:|
| spawn | 1272 → 1244 | — → — | 1233 → 1240 | — → — |
| cli setup | 394 → 378 | — → — | 370 → 448 | — → — |
| io start | 941 → 898 | 94 → 102 | 870 → 949 | 87 → 84 |
| ua prepare | 552 → 523 | — → — | 516 → 558 | — → — |
| page setup | 93 → 91 | 54 → 56 | 84 → 92 | 34 → 40 |
| ua sheet | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 |
| first byte | 563 → 574 | 351 → 330 | 496 → 556 | 296 → 282 |
| event wait | 280 → 302 | 234 → 249 | 198 → 329 | 212 → 188 |
| parse | 158 → 152 | 104 → 105 | 158 → 172 | 95 → 104 |
| css parse | 39 → 38 | 44 → 44 | 33 → 35 | 38 → 37 |
| realm | 610 → 584 | 382 → 360 | 624 → 628 | 388 → 372 |
| bindings | 444 → 430 | 292 → 289 | 476 → 456 | 336 → 326 |
| script | 1002 → 972 | 728 → 676 | 753 → 734 | 550 → 544 |
| style | 284 → 298 | 259 → 287 | 282 → 273 | 285 → 282 |
| font index | 1970 → 604 | 328 → 50 | — → — | — → — |
| font scan span | 1427 → 1502 | 334 → 370 | — → — | — → — |
| font decode | 490 → 460 | — → — | — → — | — → — |
| font files | 644 → 658 | — → — | — → — | — → — |
| layout | 1148 → 1000 | 660 → 617 | — → — | — → — |
| surface | — → 1084 | — → — | — → — | — → — |
| image map | 4 → 3 | 4 → 4 | — → — | — → — |
| paint | 2808 → 1592 | 2096 → 2002 | — → — | — → — |
| encode | 2450 → 2550 | 1520 → 1586 | — → — | — → — |
| markdown | — → — | — → — | 92 → 94 | 82 → 83 |
| page close | 408 → 382 | 198 → 190 | 196 → 190 | 96 → 92 |
| io join | 11 → 12 | 149 → 163 | 10 → 12 | 85 → 83 |
| total | 14100 → 12696 | 8308 → 7640 | 4171 → 4454 | 2464 → 2438 |
| exit | 1102 → 1352 | — → — | 746 → 926 | — → — |
