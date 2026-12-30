# Provisional fixed-cost diagnostics

2026-12-24T02:33:39Z · Linux 7.0.0-44-generic · 1 allowed CPU(s) · blood 0.0.21 (#ecd70744, store vintage #84dcf744)

30 rounds after warm-up; CPU steal during measurement 6.3%.
**Contended VM. Diagnostic only; not a speed claim.**

Version subprocess control (wall ms before → after): 1.677 / 1.220 / 3.173 → 2.010 / 1.263 / 3.836

Median / p10 / p90 wall ms. Separate stage runs below. Identical decoded RGBA / Markdown required.

|Page|Output|Mode|Before|After|Bytes before → after|
|---|---|---|---:|---:|---:|
| small | screenshot | cli | 28.900 / 22.016 / 41.689 | 19.545 / 14.395 / 28.374 | 14727 → 26328 |
| small | screenshot | warm | 18.075 / 15.619 / 21.669 | 8.446 / 6.815 / 15.154 | 14727 → 26328 |
| small | markdown | cli | 11.389 / 9.241 / 14.401 | 9.873 / 7.700 / 12.900 | 106 → 106 |
| small | markdown | warm | 3.193 / 2.332 / 3.844 | 2.965 / 2.124 / 5.401 | 106 → 106 |
| medium | screenshot | cli | 35.728 / 30.567 / 43.041 | 27.456 / 23.565 / 33.842 | 158544 → 168263 |
| medium | screenshot | warm | 40.672 / 28.449 / 50.802 | 25.442 / 17.365 / 33.874 | 158544 → 168263 |
| medium | markdown | cli | 15.325 / 9.744 / 19.930 | 13.222 / 8.709 / 19.465 | 7793 → 7793 |
| medium | markdown | warm | 6.835 / 4.232 / 9.033 | 6.903 / 4.573 / 8.791 | 7793 → 7793 |

## After: --timings medians in µs (not additive)

CLI spin-up and exit include client overhead. Worker rows omit both. A dash means not recorded.

### small

| Stage | screenshot cli | screenshot warm | markdown cli | markdown warm |
|---|---:|---:|---:|---:|
| spawn | 2238 | — | 2509 | — |
| cli setup | 588 | — | 628 | — |
| io start | 1268 | 154 | 1313 | 90 |
| page setup | 671 | 561 | 697 | 372 |
| ua sheet | 555 | 477 | 546 | 300 |
| first byte | 1174 | 686 | 1300 | 364 |
| event wait | 2 | 0 | 2 | 0 |
| parse | 99 | 68 | 108 | 60 |
| css parse | 41 | 31 | 38 | 20 |
| realm | — | — | — | — |
| bindings | — | — | — | — |
| script | — | — | — | — |
| style | 236 | 159 | 262 | 122 |
| font index | 2324 | 218 | — | — |
| font scan span | 2105 | 1562 | — | — |
| font decode | 847 | — | — | — |
| font files | 888 | — | — | — |
| layout | 484 | 352 | — | — |
| image map | 1 | 1 | — | — |
| paint | 2457 | 1254 | — | — |
| encode | 938 | 511 | — | — |
| markdown | — | — | 82 | 41 |
| page close | 849 | 296 | 420 | 157 |
| io join | 26 | 292 | 246 | 38 |
| total | 13828 | 7276 | 5106 | 1268 |
| exit | 1427 | — | 1429 | — |

### medium

| Stage | screenshot cli | screenshot warm | markdown cli | markdown warm |
|---|---:|---:|---:|---:|
| spawn | 2590 | — | 2162 | — |
| cli setup | 663 | — | 560 | — |
| io start | 1214 | 326 | 1150 | 176 |
| page setup | 676 | 787 | 610 | 634 |
| ua sheet | 540 | 664 | 460 | 549 |
| first byte | 1159 | 955 | 1098 | 843 |
| event wait | 1318 | 1578 | 389 | 259 |
| parse | 248 | 250 | 248 | 210 |
| css parse | 66 | 80 | 58 | 53 |
| realm | 1538 | 1328 | 1130 | 1090 |
| bindings | 891 | 602 | 775 | 608 |
| script | 1421 | 1068 | 1100 | 933 |
| style | 325 | 407 | 311 | 313 |
| font index | 1210 | 68 | — | — |
| font scan span | 2560 | 2014 | — | — |
| font decode | 1094 | — | — | — |
| font files | 1395 | — | — | — |
| layout | 1762 | 1114 | — | — |
| image map | 11 | 12 | — | — |
| paint | 5652 | 4268 | — | — |
| encode | 4488 | 3094 | — | — |
| markdown | — | — | 142 | 140 |
| page close | 2274 | 2248 | 738 | 666 |
| io join | 34 | 236 | 162 | 98 |
| total | 31513 | 24199 | 8508 | 7079 |
| exit | 2165 | — | 1452 | — |
