# Provisional throughput · 2026-12-24T03:21:40.800Z

ac2996a768865160d06c9185f74a45f911ef8671 · AMD Ryzen 9 9950X 16-Core Processor × 8 · Linux 7.0.0-44-generic

blood: blood-browser 0.1.0 · chrome: Google Chrome 151.0.7922.108 stable · shell: Google Chrome for Testing 151.0.7922.108 · node: v24.22.1 · compiler: blood 0.0.21 (#ecd70744, store vintage #84dcf744)

**Contended or unknown VM steal: discard for comparisons.**
Initial load: 3.54, 4.47, 4.71. During measurement: 9.4% steal.

27 of 40 corpus pages excluded (see gates.json); startup and service controls are separate.
- gen/background/gradient-1-auto: screenshot only; Markdown excluded (no words: blood, chrome, shell)
- gen/form/input-text: screenshot only; Markdown excluded (no words: blood, chrome, shell)
- gen/svg/shapes: screenshot only; Markdown excluded (no words: blood, chrome, shell)
- gen/text/font-liberation-sans-16: lab mismatch: rects
- gen/site-article/1-en-1440: lab mismatch: rects
- gen/effects/transform-0-center: lab mismatch: rects
- gen/table/collapse-auto-auto: lab mismatch: visual, rects
- gen/i18n/en-article: lab mismatch: rects
- gen/image/format-photo1-jpg: lab mismatch: rects
- gen/quirks/layout-none: lab mismatch: visual, rects
- gen/site-news/1-ja-390: lab mismatch: rects
- gen/site-docs/0-ar-390: lab mismatch: visual, rects
- gen/site-shop/1-zh-390: lab mismatch: rects
- gen/site-dashboard/2-en-768: lab mismatch: rects
- gen/site-gallery/0-en-1280: lab mismatch: rects
- gen/site-chat/0-en-1280: lab mismatch: rects
- gen/script/fetch-json: lab mismatch: rects
- gen/huge/table-3000: lab mismatch: visual
- apps/react/latest: lab mismatch: rects
- apps/vue/latest: lab mismatch: rects
- apps/svelte/latest: lab mismatch: rects
- apps/angular/latest: lab mismatch: rects
- apps/nuxt/latest: lab mismatch: rects
- gen/box/border-solid-5: load-time screenshot mismatch: chrome, shell
- gen/position/fixed-0: load-time screenshot mismatch: chrome, shell
- gen/selector/p-first-child: load-time screenshot mismatch: chrome, shell
- gen/cascade/rules-0: load-time screenshot mismatch: chrome, shell
- gen/huge/paragraphs-1000: load-time screenshot mismatch: chrome, shell
- gen/huge/grid-10000: load-time screenshot mismatch: chrome, shell
- apps/next/latest: load-time screenshot mismatch: blood, chrome, shell

Median / p10 / p90. Peaks in MiB. Rows marked pps show pages/s, others ms.
Warm Markdown: Blood built-in vs injected Turndown 7.2.0.

| Cell | Engine | n | ms or pages/s | CPU s/page | PSS | RSS | cgroup |
|---|---|---:|---:|---:|---:|---:|---:|
| pps corpus screenshot ×1 | blood | 3 | 104 / 98.08 / 119.1 | 0.007149 / 0.006199 / 0.007361 | 100.6 / 99.67 / 104.6 | 231.5 / 230.5 / 235.5 | 89.3 / 87.66 / 93.17 |
| pps corpus screenshot ×1 | chrome | 3 | 3.859 / 3.853 / 4.014 | 0.7247 / 0.7179 / 0.7566 | 500.1 / 498.2 / 521.8 | 1330 / 1325 / 1353 | 304.1 / 295.7 / 308.6 |
| pps corpus screenshot ×1 | shell | 3 | 7.975 / 7.959 / 9.453 | 0.1859 / 0.1542 / 0.2021 | 233.4 / 233.4 / 233.8 | 574.9 / 574.8 / 575.3 | 215.2 / 215.1 / 215.3 |
| pps corpus screenshot ×2 | blood | 3 | 203.8 / 183.2 / 223.9 | 0.006627 / 0.005766 / 0.006946 | 110.4 / 110.4 / 110.5 | 241.3 / 241.2 / 241.3 | 99.49 / 99.48 / 100.2 |
| pps corpus screenshot ×2 | chrome | 3 | 4.897 / 4.798 / 5.161 | 0.752 / 0.7315 / 0.7732 | 564.2 / 548.1 / 565 | 1595 / 1592 / 1636 | 362 / 346.5 / 368.4 |
| pps corpus screenshot ×2 | shell | 3 | 19.46 / 17.03 / 19.64 | 0.1193 / 0.1073 / 0.1202 | 253.7 / 245.2 / 253.9 | 672.2 / 654.7 / 672.3 | 231.4 / 227.6 / 234.5 |
| pps corpus screenshot ×4 | blood | 3 | 262.8 / 227.2 / 323.5 | 0.005365 / 0.005197 / 0.005912 | 111.1 / 110.6 / 116.4 | 242 / 241.5 / 247.2 | 100.2 / 99.66 / 105.9 |
| pps corpus screenshot ×4 | chrome | 3 | 4.67 / 4.559 / 4.792 | 0.8399 / 0.8315 / 0.8754 | 759.9 / 753.6 / 776.2 | 2344 / 2291 / 2358 | 573.6 / 548.3 / 575.6 |
| pps corpus screenshot ×4 | shell | 3 | 27.23 / 27.13 / 28.01 | 0.1071 / 0.1058 / 0.114 | 266.6 / 257.8 / 275.5 | 834.1 / 824.8 / 841.1 | 258.9 / 251.1 / 259.3 |
| pps corpus screenshot ×8 | blood | 3 | 379.6 / 321.8 / 391.9 | 0.005599 / 0.005356 / 0.006337 | 129 / 125.4 / 131.2 | 260 / 256.3 / 262.1 | 117.6 / 113.6 / 119.9 |
| pps corpus screenshot ×8 | chrome | 3 | 4.955 / 4.295 / 5.38 | 0.8627 / 0.8119 / 1.024 | 1107 / 1103 / 1114 | 3599 / 3597 / 3659 | 943.8 / 939.9 / 959.8 |
| pps corpus screenshot ×8 | shell | 3 | 35.81 / 35.75 / 36.14 | 0.09997 / 0.09403 / 0.1016 | 313.8 / 310 / 321.5 | 1167 / 1167 / 1173 | 308.7 / 304.5 / 320.6 |
| pps corpus screenshot ×16 | blood | 3 | 444.1 / 423.1 / 546.8 | 0.004937 / 0.004435 / 0.005417 | 134.4 / 134 / 136.7 | 265.4 / 265 / 267.7 | 125.3 / 122.7 / 129.4 |
| pps corpus screenshot ×16 | chrome | 3 | 5.339 / 5.119 / 5.414 | 0.7933 / 0.7928 / 0.8293 | 1766 / 1721 / 1773 | 6224 / 6212 / 6262 | 1595 / 1573 / 1614 |
| pps corpus screenshot ×16 | shell | 3 | 33.51 / 32.39 / 38.94 | 0.1086 / 0.09687 / 0.1127 | 412 / 410.9 / 413.2 | 1888 / 1878 / 1891 | 418.1 / 414.6 / 420.5 |
| pps corpus screenshot ×32 | blood | 3 | 655.7 / 618.9 / 706.2 | 0.004092 / 0.004085 / 0.00456 | 138.3 / 136.5 / 139.5 | 269.3 / 267.5 / 270.5 | 127.8 / 126 / 128.7 |
| pps corpus screenshot ×32 | chrome | 3 | 6.13 / 5.881 / 6.834 | 0.6778 / 0.6269 / 0.7161 | 3215 / 3210 / 3309 | 11630 / 11490 / 11720 | 3198 / 3161 / 3307 |
| pps corpus screenshot ×32 | shell | 3 | 51.74 / 45.73 / 54 | 0.07646 / 0.07222 / 0.08538 | 619 / 617.1 / 663.2 | 3288 / 3286 / 3307 | 667 / 655.2 / 711.9 |
| pps corpus markdown ×1 | blood | 3 | 435.8 / 370.8 / 475 | 0.001558 / 0.001397 / 0.001652 | 129.4 / 129.4 / 129.5 | 260.5 / 260.5 / 260.5 | 118.3 / 118.3 / 118.3 |
| pps corpus markdown ×1 | chrome | 3 | 8.746 / 8.243 / 8.777 | 0.3705 / 0.3704 / 0.3993 | 572.1 / 569.9 / 575.4 | 1381 / 1377 / 1384 | 351.1 / 351 / 354.5 |
| pps corpus markdown ×1 | shell | 3 | 29.59 / 29.3 / 30.73 | 0.07083 / 0.0696 / 0.07145 | 238.9 / 237.2 / 239.3 | 574.6 / 573 / 575.2 | 222.3 / 222 / 223.3 |
| pps corpus markdown ×2 | blood | 3 | 752.7 / 664.9 / 880.2 | 0.001335 / 0.00133 / 0.001444 | 120.4 / 120.4 / 127.7 | 251.5 / 251.4 / 258.7 | 109.5 / 109.4 / 116.3 |
| pps corpus markdown ×2 | chrome | 3 | 8.194 / 7.802 / 9.134 | 0.4731 / 0.4128 / 0.4916 | 602.2 / 598.1 / 606.6 | 1662 / 1648 / 1664 | 393.2 / 390.3 / 394.8 |
| pps corpus markdown ×2 | shell | 3 | 51.19 / 46.24 / 56.77 | 0.06095 / 0.05811 / 0.06822 | 250.6 / 248.7 / 253.7 | 664.7 / 663.6 / 667.1 | 228.6 / 226.2 / 233.6 |
| pps corpus markdown ×4 | blood | 3 | 799.3 / 755.9 / 1275 | 0.001266 / 0.001199 / 0.001513 | 120.5 / 120.5 / 120.5 | 251.5 / 251.5 / 251.5 | 109.6 / 108.9 / 109.6 |
| pps corpus markdown ×4 | chrome | 3 | 8.488 / 7.411 / 8.792 | 0.4891 / 0.4742 / 0.5617 | 750 / 738.9 / 757.3 | 2278 / 2272 / 2325 | 554.4 / 543.4 / 566.8 |
| pps corpus markdown ×4 | shell | 3 | 65.96 / 60.39 / 67.01 | 0.05901 / 0.05775 / 0.06394 | 263.9 / 263.8 / 268.4 | 817.8 / 813 / 827.5 | 249.9 / 245.8 / 252.4 |
| pps corpus markdown ×8 | blood | 3 | 640 / 623.8 / 664.7 | 0.002169 / 0.001555 / 0.002575 | 120.6 / 120.6 / 120.6 | 251.7 / 251.6 / 251.7 | 109.7 / 109.5 / 109.7 |
| pps corpus markdown ×8 | chrome | 3 | 4.851 / 3.473 / 6.47 | 0.8718 / 0.6534 / 1.29 | 1065 / 1058 / 1079 | 3613 / 3601 / 3628 | 863.7 / 855.3 / 883 |
| pps corpus markdown ×8 | shell | 3 | 36.26 / 29.62 / 52.95 | 0.1231 / 0.08329 / 0.1492 | 307.2 / 307.1 / 316.5 | 1193 / 1161 / 1201 | 304.9 / 292.8 / 307.8 |
| pps corpus markdown ×16 | blood | 3 | 558.3 / 360.1 / 766 | 0.002256 / 0.00191 / 0.003983 | 120.9 / 120.9 / 120.9 | 251.9 / 251.9 / 251.9 | 109.9 / 109.8 / 109.9 |
| pps corpus markdown ×16 | chrome | 3 | 2.833 / 2.587 / 3.703 | 1.47 / 1.152 / 1.64 | 1799 / 1781 / 1807 | 6336 / 6265 / 6354 | 1686 / 1651 / 1692 |
| pps corpus markdown ×16 | shell | 3 | 35.86 / 35.71 / 36.13 | 0.1166 / 0.1164 / 0.1184 | 419.9 / 414.5 / 429.9 | 1933 / 1911 / 1977 | 417.8 / 406.9 / 431.2 |
| pps corpus markdown ×32 | blood | 3 | 501.2 / 232.7 / 651.9 | 0.002941 / 0.002249 / 0.008418 | 121.1 / 121.1 / 121.2 | 252.2 / 252.1 / 252.2 | 110 / 109.9 / 110.1 |
| pps corpus markdown ×32 | chrome | 3 | 3.09 / 2.887 / 3.329 | 1.371 / 1.276 / 1.426 | 3345 / 3332 / 3378 | 11780 / 11780 / 11930 | 3292 / 3250 / 3302 |
| pps corpus markdown ×32 | shell | 3 | 33.31 / 23.14 / 36.74 | 0.1286 / 0.1124 / 0.1938 | 641.4 / 612.5 / 642.3 | 3453 / 3373 / 3455 | 651.7 / 645.8 / 668.6 |
