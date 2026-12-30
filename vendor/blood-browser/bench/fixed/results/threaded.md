# Provisional fixed-cost diagnostics

2026-12-24T02:28:11Z · Linux 7.0.0-44-generic · 8 allowed CPU(s) · blood 0.0.21 (#ecd70744, store vintage #84dcf744)

30 rounds after warm-up; CPU steal during measurement 11.2%.
**Contended VM. Diagnostic only; not a speed claim.**

Version subprocess control (wall ms before → after): 3.989 / 2.751 / 8.291 → 3.798 / 3.066 / 6.215

Median / p10 / p90 wall ms. Separate stage runs below. Identical decoded RGBA / Markdown required.

|Page|Output|Mode|Before|After|Bytes before → after|
|---|---|---|---:|---:|---:|
| small | screenshot | cli | 39.401 / 32.171 / 50.289 | 26.485 / 19.323 / 37.300 | 14727 → 26328 |
| small | screenshot | warm | 27.562 / 20.330 / 36.958 | 14.434 / 10.249 / 22.832 | 14727 → 26328 |
| small | markdown | cli | 14.524 / 9.891 / 19.773 | 12.700 / 9.226 / 16.040 | 106 → 106 |
| small | markdown | warm | 5.334 / 2.722 / 7.000 | 5.376 / 2.374 / 9.847 | 106 → 106 |
| medium | screenshot | cli | 42.498 / 31.994 / 54.067 | 36.806 / 26.234 / 48.589 | 158544 → 168263 |
| medium | screenshot | warm | 32.046 / 24.618 / 36.658 | 19.356 / 15.499 / 25.866 | 158544 → 168263 |
| medium | markdown | cli | 11.489 / 9.610 / 16.731 | 11.573 / 8.841 / 15.859 | 7793 → 7793 |
| medium | markdown | warm | 8.137 / 5.332 / 11.478 | 7.085 / 5.452 / 10.619 | 7793 → 7793 |

## After: --timings medians in µs (not additive)

CLI spin-up and exit include client overhead. Worker rows omit both. A dash means not recorded.

### small

| Stage | screenshot cli | screenshot warm | markdown cli | markdown warm |
|---|---:|---:|---:|---:|
| spawn | 2564 | — | 2690 | — |
| cli setup | 690 | — | 689 | — |
| io start | 1222 | 252 | 1782 | 223 |
| page setup | 767 | 658 | 795 | 657 |
| ua sheet | 595 | 580 | 656 | 585 |
| first byte | 2472 | 2695 | 3529 | 2723 |
| event wait | 2 | 2 | 2 | 1 |
| parse | 133 | 101 | 138 | 102 |
| css parse | 60 | 50 | 56 | 52 |
| realm | — | — | — | — |
| bindings | — | — | — | — |
| script | — | — | — | — |
| style | 354 | 280 | 312 | 278 |
| font index | 4074 | 1823 | — | — |
| font scan span | 2424 | 1856 | — | — |
| font decode | 1505 | — | — | — |
| font files | 1502 | — | — | — |
| layout | 698 | 436 | — | — |
| image map | 2 | 1 | — | — |
| paint | 3072 | 1493 | — | — |
| encode | 1684 | 604 | — | — |
| markdown | — | — | 93 | 62 |
| page close | 551 | 336 | 228 | 238 |
| io join | 78 | 50 | 324 | 257 |
| total | 18297 | 11102 | 7858 | 5115 |
| exit | 2426 | — | 2120 | — |

### medium

| Stage | screenshot cli | screenshot warm | markdown cli | markdown warm |
|---|---:|---:|---:|---:|
| spawn | 1822 | — | 1590 | — |
| cli setup | 492 | — | 393 | — |
| io start | 1072 | 166 | 830 | 130 |
| page setup | 527 | 466 | 496 | 404 |
| ua sheet | 414 | 403 | 398 | 360 |
| first byte | 1628 | 1094 | 1236 | 964 |
| event wait | 3546 | 3248 | 1836 | 1536 |
| parse | 199 | 150 | 180 | 144 |
| css parse | 80 | 70 | 64 | 50 |
| realm | 1038 | 862 | 916 | 797 |
| bindings | 635 | 412 | 526 | 388 |
| script | 1002 | 680 | 776 | 573 |
| style | 301 | 278 | 245 | 222 |
| font index | 2731 | 1482 | — | — |
| font scan span | 1932 | 1408 | — | — |
| font decode | 776 | — | — | — |
| font files | 1008 | — | — | — |
| layout | 1209 | 640 | — | — |
| image map | 8 | 8 | — | — |
| paint | 4011 | 2819 | — | — |
| encode | 2680 | 1595 | — | — |
| markdown | — | — | 102 | 102 |
| page close | 690 | 568 | 312 | 266 |
| io join | 280 | 322 | 174 | 143 |
| total | 24647 | 16458 | 8228 | 6032 |
| exit | 1679 | — | 1362 | — |
