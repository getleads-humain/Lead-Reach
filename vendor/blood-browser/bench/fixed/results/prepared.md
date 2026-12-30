# Provisional fixed-cost diagnostics

2026-12-24T02:31:16Z · Linux 7.0.0-44-generic · 8 allowed CPU(s) · blood 0.0.21 (#ecd70744, store vintage #84dcf744)

30 rounds after warm-up; CPU steal during measurement 13.8%.
**Contended VM. Diagnostic only; not a speed claim.**

Version subprocess control (wall ms before → after): 1.387 / 1.102 / 2.016 → 1.324 / 1.021 / 1.891

Median / p10 / p90 wall ms. Separate stage runs below. Identical decoded RGBA / Markdown required.

|Page|Output|Mode|Before|After|Bytes before → after|
|---|---|---|---:|---:|---:|
| small | screenshot | cli | 25.332 / 20.700 / 34.245 | 18.527 / 13.931 / 27.545 | 14727 → 26328 |
| small | screenshot | warm | 14.844 / 10.252 / 16.872 | 7.175 / 5.183 / 9.202 | 14727 → 26328 |
| small | markdown | cli | 6.683 / 4.912 / 8.309 | 6.159 / 4.655 / 8.747 | 106 → 106 |
| small | markdown | warm | 2.762 / 1.709 / 5.024 | 2.636 / 1.784 / 5.546 | 106 → 106 |
| medium | screenshot | cli | 37.784 / 26.096 / 76.502 | 26.549 / 19.596 / 46.724 | 158544 → 168263 |
| medium | screenshot | warm | 19.404 / 17.287 / 22.124 | 10.156 / 8.732 / 12.767 | 158544 → 168263 |
| medium | markdown | cli | 10.584 / 8.321 / 15.011 | 10.783 / 8.968 / 13.006 | 7793 → 7793 |
| medium | markdown | warm | 7.851 / 5.079 / 14.402 | 7.798 / 5.952 / 15.249 | 7793 → 7793 |

## After: --timings medians in µs (not additive)

CLI spin-up and exit include client overhead. Worker rows omit both. A dash means not recorded.

### small

| Stage | screenshot cli | screenshot warm | markdown cli | markdown warm |
|---|---:|---:|---:|---:|
| spawn | 1692 | — | 1526 | — |
| cli setup | 426 | — | 414 | — |
| io start | 698 | 138 | 652 | 99 |
| page setup | 525 | 385 | 482 | 325 |
| ua sheet | 414 | 340 | 386 | 282 |
| first byte | 912 | 850 | 754 | 432 |
| event wait | 0 | 0 | 0 | 0 |
| parse | 74 | 52 | 67 | 50 |
| css parse | 26 | 22 | 25 | 20 |
| realm | — | — | — | — |
| bindings | — | — | — | — |
| script | — | — | — | — |
| style | 152 | 136 | 157 | 119 |
| font index | 2490 | 1280 | — | — |
| font scan span | 1758 | 1290 | — | — |
| font decode | 728 | — | — | — |
| font files | 898 | — | — | — |
| layout | 400 | 282 | — | — |
| image map | 0 | 1 | — | — |
| paint | 2261 | 994 | — | — |
| encode | 714 | 293 | — | — |
| markdown | — | — | 44 | 34 |
| page close | 282 | 168 | 114 | 108 |
| io join | 16 | 16 | 136 | 12 |
| total | 10490 | 5191 | 2826 | 1430 |
| exit | 1442 | — | 1120 | — |

### medium

| Stage | screenshot cli | screenshot warm | markdown cli | markdown warm |
|---|---:|---:|---:|---:|
| spawn | 1584 | — | 2002 | — |
| cli setup | 411 | — | 520 | — |
| io start | 658 | 122 | 1006 | 170 |
| page setup | 510 | 370 | 579 | 500 |
| ua sheet | 412 | 328 | 480 | 433 |
| first byte | 898 | 470 | 1030 | 872 |
| event wait | 624 | 376 | 620 | 642 |
| parse | 173 | 118 | 194 | 166 |
| css parse | 54 | 40 | 56 | 61 |
| realm | 852 | 661 | 1012 | 1027 |
| bindings | 554 | 364 | 664 | 446 |
| script | 820 | 568 | 1000 | 664 |
| style | 206 | 199 | 244 | 285 |
| font index | 2474 | 1238 | — | — |
| font scan span | 1807 | 1218 | — | — |
| font decode | 655 | — | — | — |
| font files | 788 | — | — | — |
| layout | 976 | 551 | — | — |
| image map | 7 | 6 | — | — |
| paint | 3628 | 2360 | — | — |
| encode | 2212 | 1252 | — | — |
| markdown | — | — | 108 | 100 |
| page close | 576 | 426 | 352 | 384 |
| io join | 82 | 84 | 216 | 132 |
| total | 16712 | 9536 | 7922 | 7858 |
| exit | 1584 | — | 1912 | — |
