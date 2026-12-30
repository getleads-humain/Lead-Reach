# Provisional fixed-cost diagnostics

2026-12-24T03:08:46Z · Linux 7.0.0-44-generic · 8 allowed CPU(s) · blood 0.0.21 (#ecd70744, store vintage #84dcf744)

30 rounds after warm-up; CPU steal during measurement 26.7%.
**Contended VM. Diagnostic only; not a speed claim.**

Version subprocess control (wall ms before → after): 4.232 / 2.105 / 7.844 → 3.764 / 2.335 / 7.258

Median / p10 / p90 wall ms. Separate stage runs below. Identical decoded RGBA / Markdown required.

|Page|Output|Mode|Before|After|Bytes before → after|
|---|---|---|---:|---:|---:|
| small | screenshot | cli | 44.328 / 28.682 / 69.846 | 39.183 / 26.149 / 64.662 | 22693 → 19411 |
| small | screenshot | warm | 23.378 / 15.481 / 39.314 | 21.256 / 12.402 / 34.425 | 22693 → 19411 |
| small | markdown | cli | 24.019 / 14.934 / 31.955 | 23.350 / 14.937 / 35.646 | 106 → 106 |
| small | markdown | warm | 13.155 / 5.302 / 21.154 | 8.182 / 4.634 / 18.254 | 106 → 106 |
| medium | screenshot | cli | 64.603 / 40.551 / 108.233 | 54.926 / 39.481 / 134.585 | 139180 → 139180 |
| medium | screenshot | warm | 32.764 / 24.328 / 52.526 | 27.033 / 19.415 / 46.067 | 139180 → 139180 |
| medium | markdown | cli | 44.966 / 22.861 / 65.689 | 37.202 / 24.343 / 53.349 | 7793 → 7793 |
| medium | markdown | warm | 18.046 / 13.295 / 24.400 | 14.347 / 10.230 / 24.379 | 7793 → 7793 |

## --timings medians before → after in µs (not additive)

CLI spin-up and exit include client overhead. Worker rows omit both. A dash means not recorded.

### small

| Stage | screenshot cli | screenshot warm | markdown cli | markdown warm |
|---|---:|---:|---:|---:|
| spawn | 4069 → 3775 | — → — | 3143 → 4652 | — → — |
| cli setup | 913 → 745 | — → — | 799 → 805 | — → — |
| io start | 3260 → 3190 | 218 → 185 | 3164 → 4820 | 260 → 336 |
| ua prepare | — → 687 | — → — | — → 668 | — → — |
| page setup | 1273 → 152 | 551 → 76 | 1049 → 149 | 760 → 101 |
| ua sheet | 1130 → 0 | 462 → 0 | 876 → 0 | 598 → 0 |
| first byte | 3327 → 3534 | 1548 → 1144 | 3628 → 2830 | 2440 → 1428 |
| event wait | 1 → 2 | 0 → 0 | 2 → 83 | 1 → 2 |
| parse | 134 → 132 | 70 → 60 | 114 → 106 | 88 → 82 |
| css parse | 46 → 45 | 26 → 35 | 37 → 46 | 40 → 50 |
| realm | — → — | — → — | — → — | — → — |
| bindings | — → — | — → — | — → — | — → — |
| script | — → — | — → — | — → — | — → — |
| style | 376 → 396 | 203 → 284 | 360 → 382 | 270 → 328 |
| font index | 4581 → 4592 | 1950 → 552 | — → — | — → — |
| font scan span | 3112 → 3144 | 1904 → 571 | — → — | — → — |
| font decode | 1284 → 1268 | — → — | — → — | — → — |
| font files | 1725 → 1776 | — → — | — → — | — → — |
| layout | 546 → 607 | 312 → 283 | — → — | — → — |
| image map | 1 → 1 | 0 → 0 | — → — | — → — |
| paint | 3479 → 2964 | 1632 → 1344 | — → — | — → — |
| encode | 1174 → 1225 | 437 → 362 | — → — | — → — |
| markdown | — → — | — → — | 86 → 84 | 47 → 61 |
| page close | 986 → 1727 | 312 → 173 | 470 → 339 | 222 → 118 |
| io join | 544 → 1081 | 32 → 391 | 990 → 1254 | 408 → 908 |
| total | 25604 → 24512 | 9153 → 6682 | 11941 → 13394 | 6615 → 4468 |
| exit | 5278 → 4629 | — → — | 4318 → 4382 | — → — |

### medium

| Stage | screenshot cli | screenshot warm | markdown cli | markdown warm |
|---|---:|---:|---:|---:|
| spawn | 2842 → 4087 | — → — | 3776 → 5096 | — → — |
| cli setup | 632 → 814 | — → — | 887 → 837 | — → — |
| io start | 2743 → 4396 | 283 → 233 | 2448 → 4312 | 284 → 314 |
| ua prepare | — → 642 | — → — | — → 664 | — → — |
| page setup | 980 → 162 | 718 → 95 | 1211 → 147 | 678 → 98 |
| ua sheet | 714 → 0 | 627 → 0 | 930 → 0 | 592 → 0 |
| first byte | 2922 → 2610 | 1614 → 1191 | 2838 → 2870 | 1928 → 1870 |
| event wait | 1985 → 3872 | 2134 → 1682 | 2374 → 2236 | 1373 → 1078 |
| parse | 254 → 266 | 192 → 240 | 261 → 286 | 195 → 214 |
| css parse | 90 → 87 | 70 → 86 | 95 → 80 | 74 → 83 |
| realm | 1760 → 1020 | 1120 → 606 | 1550 → 1038 | 1244 → 646 |
| bindings | 682 → 780 | 456 → 512 | 872 → 1120 | 530 → 516 |
| script | 1802 → 1798 | 1195 → 1240 | 1706 → 1708 | 940 → 936 |
| style | 411 → 411 | 336 → 450 | 500 → 429 | 480 → 450 |
| font index | 5173 → 5370 | 1853 → 656 | — → — | — → — |
| font scan span | 4292 → 3798 | 2228 → 1274 | — → — | — → — |
| font decode | 1342 → 1114 | — → — | — → — | — → — |
| font files | 1890 → 2279 | — → — | — → — | — → — |
| layout | 1898 → 1664 | 730 → 756 | — → — | — → — |
| image map | 10 → 12 | 10 → 8 | — → — | — → — |
| paint | 6100 → 7505 | 3167 → 3174 | — → — | — → — |
| encode | 4941 → 5034 | 1972 → 2018 | — → — | — → — |
| markdown | — → — | — → — | 127 → 120 | 130 → 132 |
| page close | 2356 → 976 | 1252 → 619 | 712 → 846 | 1058 → 480 |
| io join | 1264 → 646 | 838 → 1394 | 1278 → 1328 | 764 → 746 |
| total | 49657 → 50886 | 23615 → 17864 | 19235 → 19328 | 12798 → 9901 |
| exit | 7200 → 5198 | — → — | 4778 → 4641 | — → — |
