# Provisional throughput · 2026-12-24T03:41:12.120Z

befe86c77ad5c39dbb398403181296a0b0b75b79 · AMD Ryzen 9 9950X 16-Core Processor × 8 · Linux 7.0.0-44-generic

blood: blood-browser 0.1.0 · chrome: Google Chrome 151.0.7922.108 stable · shell: Google Chrome for Testing 151.0.7922.108 · node: v24.22.1 · compiler: blood 0.0.21 (#ecd70744, store vintage #84dcf744)

**Contended or unknown VM steal: discard for comparisons.**
Initial load: 3.72, 5.2, 5.8. During measurement: 14.2% steal.

16 of 40 corpus pages excluded (see gates.json); startup and service controls are separate.
- gen/background/gradient-1-auto: screenshot only; Markdown excluded (no words: blood, chrome, shell)
- gen/form/input-text: screenshot only; Markdown excluded (no words: blood, chrome, shell)
- gen/svg/shapes: screenshot only; Markdown excluded (no words: blood, chrome, shell)
- gen/site-article/1-en-1440: lab mismatch: rects
- gen/effects/transform-0-center: lab mismatch: rects
- gen/table/collapse-auto-auto: lab mismatch: visual
- gen/image/format-photo1-jpg: lab mismatch: rects
- gen/quirks/layout-none: lab mismatch: visual, rects
- gen/site-docs/0-ar-390: lab mismatch: visual
- gen/huge/table-3000: lab mismatch: visual
- gen/site-news/1-ja-390: load-time screenshot mismatch: blood
- gen/site-shop/1-zh-390: load-time screenshot mismatch: blood
- gen/script/fetch-json: load-time screenshot mismatch: blood
- apps/react/latest: load-time screenshot mismatch: blood
- apps/vue/latest: load-time screenshot mismatch: blood
- apps/svelte/latest: load-time screenshot mismatch: blood
- apps/angular/latest: load-time screenshot mismatch: blood
- apps/next/latest: load-time screenshot mismatch: blood
- apps/nuxt/latest: load-time screenshot mismatch: blood

Median / p10 / p90. Peaks in MiB. Rows marked pps show pages/s, others ms.
Warm Markdown: Blood built-in vs injected Turndown 7.2.0.

| Cell | Engine | n | ms or pages/s | CPU s/page | PSS | RSS | cgroup |
|---|---|---:|---:|---:|---:|---:|---:|
| pps corpus screenshot ×1 | blood | 3 | 116.1 / 87.6 / 125.2 | 0.00725 / 0.006577 / 0.008819 | 187 / 180.5 / 205.8 | 316.2 / 309.5 / 335.1 | 175.1 / 168.4 / 196.5 |
| pps corpus screenshot ×1 | chrome | 3 | 4.635 / 4.448 / 4.847 | 0.6244 / 0.6066 / 0.6387 | 616.7 / 615.7 / 620.7 | 1450 / 1449 / 1454 | 402.3 / 398.2 / 407.7 |
| pps corpus screenshot ×1 | shell | 3 | 10.92 / 10.02 / 10.94 | 0.1115 / 0.1067 / 0.1291 | 404.5 / 402.8 / 404.8 | 787.3 / 785.6 / 787.5 | 255.8 / 255.3 / 255.9 |
| pps corpus screenshot ×2 | blood | 3 | 60.04 / 58.78 / 179.9 | 0.02276 / 0.009845 / 0.0236 | 213.4 / 207.6 / 232.6 | 342.7 / 336.9 / 361.9 | 205 / 199 / 221.3 |
| pps corpus screenshot ×2 | chrome | 3 | 1.744 / 1.685 / 3.338 | 2.397 / 1.294 / 2.425 | 645.5 / 639.6 / 658.3 | 1725 / 1689 / 1729 | 428.1 / 420.8 / 441.6 |
| pps corpus screenshot ×2 | shell | 3 | 5.798 / 5.621 / 6.391 | 0.4628 / 0.332 / 0.4656 | 416.5 / 411.6 / 420.5 | 876.4 / 853 / 878.1 | 267.6 / 259 / 270.1 |
| pps corpus screenshot ×4 | blood | 3 | 101.5 / 88.71 / 197.6 | 0.02013 / 0.01307 / 0.02111 | 224.8 / 224.7 / 228.7 | 354.1 / 354 / 357.9 | 220.4 / 216.6 / 222.8 |
| pps corpus screenshot ×4 | chrome | 3 | 2.29 / 2.219 / 2.412 | 1.761 / 1.685 / 1.797 | 829.2 / 820.2 / 899.1 | 2390 / 2351 / 2413 | 630.3 / 625.5 / 693.8 |
| pps corpus screenshot ×4 | shell | 3 | 11.8 / 11.53 / 14.38 | 0.2136 / 0.1984 / 0.2433 | 438.4 / 433.9 / 449.8 | 1042 / 1042 / 1055 | 298.6 / 278.6 / 301.3 |
| pps corpus screenshot ×8 | blood | 3 | 45.45 / 21.86 / 54.73 | 0.05511 / 0.04604 / 0.1925 | 266 / 264.3 / 269.8 | 395.4 / 393.6 / 399.2 | 254.8 / 252.9 / 258.2 |
| pps corpus screenshot ×8 | chrome | 3 | 1.225 / 1.185 / 2.292 | 2.697 / 1.953 / 2.834 | 1345 / 1260 / 1383 | 3937 / 3842 / 3974 | 1164 / 1076 / 1209 |
| pps corpus screenshot ×8 | shell | 3 | 7.543 / 6.394 / 10.4 | 0.3819 / 0.3297 / 0.465 | 501.5 / 470 / 535.3 | 1354 / 1351 / 1455 | 363.8 / 325.7 / 394.8 |
| pps corpus screenshot ×16 | blood | 3 | 88.45 / 42.05 / 108.4 | 0.03262 / 0.02672 / 0.1136 | 313 / 304.8 / 313.3 | 442.6 / 434.4 / 443 | 301.7 / 293.7 / 302.2 |
| pps corpus screenshot ×16 | chrome | 3 | 3.243 / 3.083 / 4.076 | 1.35 / 0.9888 / 1.41 | 2012 / 1990 / 2089 | 6584 / 6508 / 6604 | 1952 / 1893 / 1954 |
| pps corpus screenshot ×16 | shell | 3 | 19.74 / 15.77 / 23.69 | 0.1651 / 0.1528 / 0.2474 | 614.4 / 601.5 / 624 | 2102 / 2080 / 2153 | 492.5 / 475.8 / 517.3 |
| pps corpus screenshot ×32 | blood | 3 | 262.6 / 233.3 / 506.8 | 0.007434 / 0.006432 / 0.01094 | 354.6 / 339.5 / 369.5 | 484.3 / 469.3 / 499.2 | 343.3 / 329.3 / 358.9 |
| pps corpus screenshot ×32 | chrome | 3 | 4.846 / 4.659 / 5.672 | 0.8973 / 0.764 / 0.9067 | 3566 / 3549 / 3588 | 11920 / 11910 / 12110 | 3523 / 3521 / 3539 |
| pps corpus screenshot ×32 | shell | 3 | 37.7 / 36.92 / 40.72 | 0.09494 / 0.09147 / 0.0986 | 857.3 / 853.8 / 882.1 | 3586 / 3566 / 3587 | 795.7 / 768.5 / 803.9 |
| pps corpus markdown ×1 | blood | 3 | 452.4 / 348.1 / 469.1 | 0.001498 / 0.001451 / 0.001588 | 373.2 / 373.2 / 373.2 | 503 / 503 / 503 | 362.2 / 361.8 / 362.5 |
| pps corpus markdown ×1 | chrome | 3 | 6.719 / 6.54 / 6.878 | 0.4654 / 0.454 / 0.4738 | 756.1 / 755.9 / 757.9 | 1583 / 1581 / 1584 | 531.7 / 530.4 / 533.6 |
| pps corpus markdown ×1 | shell | 3 | 20.82 / 20.63 / 20.89 | 0.0888 / 0.08805 / 0.08948 | 449.7 / 449.4 / 450 | 834.1 / 833.6 / 834.3 | 286.2 / 285.9 / 286.4 |
| pps corpus markdown ×2 | blood | 3 | 789.1 / 625.9 / 842.6 | 0.001547 / 0.001464 / 0.001644 | 373.3 / 373.3 / 373.3 | 503 / 503 / 503 | 362.2 / 362.2 / 362.3 |
| pps corpus markdown ×2 | chrome | 3 | 7.601 / 6.883 / 7.755 | 0.531 / 0.5139 / 0.5314 | 739.4 / 727.3 / 741.5 | 1720 / 1674 / 1737 | 522.5 / 519 / 525.8 |
| pps corpus markdown ×2 | shell | 3 | 32.32 / 30.51 / 32.64 | 0.08586 / 0.08576 / 0.08721 | 437 / 436.7 / 444.5 | 869 / 863.7 / 872.7 | 273.7 / 272.9 / 281.2 |
| pps corpus markdown ×4 | blood | 3 | 905.4 / 764.2 / 1146 | 0.001344 / 0.001338 / 0.001369 | 373.3 / 373.3 / 373.3 | 503 / 503 / 503 | 362.5 / 362.5 / 362.7 |
| pps corpus markdown ×4 | chrome | 3 | 6.94 / 6.165 / 7.453 | 0.6098 / 0.5809 / 0.6649 | 759.6 / 754 / 791.5 | 2328 / 2287 / 2332 | 569.8 / 569.3 / 588.2 |
| pps corpus markdown ×4 | shell | 3 | 39.39 / 37.89 / 39.55 | 0.08091 / 0.0797 / 0.08165 | 445 / 444.9 / 445.3 | 994.7 / 991.5 / 1006 | 281.5 / 281.3 / 281.7 |
| pps corpus markdown ×8 | blood | 3 | 871.2 / 853.9 / 909.5 | 0.001684 / 0.001678 / 0.001915 | 373.3 / 373.3 / 373.3 | 503 / 503 / 503 | 362.3 / 362.2 / 362.6 |
| pps corpus markdown ×8 | chrome | 3 | 5.707 / 5.501 / 6.195 | 0.7345 / 0.6822 / 0.7698 | 1090 / 1066 / 1134 | 3588 / 3573 / 3704 | 885.9 / 867.9 / 927.3 |
| pps corpus markdown ×8 | shell | 3 | 34.95 / 33.92 / 36.27 | 0.09757 / 0.09102 / 0.1037 | 446.4 / 446.1 / 448.7 | 1356 / 1355 / 1379 | 284.4 / 283.3 / 290.4 |
| pps corpus markdown ×16 | blood | 3 | 733.5 / 611 / 997.3 | 0.002138 / 0.002005 / 0.002898 | 373.4 / 373.4 / 373.4 | 503.1 / 503.1 / 503.1 | 362.5 / 362.2 / 362.7 |
| pps corpus markdown ×16 | chrome | 3 | 5.344 / 4.972 / 5.44 | 0.8152 / 0.7778 / 0.8474 | 1717 / 1711 / 1725 | 6314 / 6300 / 6321 | 1582 / 1557 / 1591 |
| pps corpus markdown ×16 | shell | 3 | 36.56 / 35.54 / 39.57 | 0.1155 / 0.1074 / 0.123 | 607.1 / 593.2 / 610.1 | 2165 / 2131 / 2180 | 464.2 / 446.6 / 472.4 |
| pps corpus markdown ×32 | blood | 3 | 899.7 / 428.5 / 1011 | 0.002483 / 0.001872 / 0.005719 | 61.54 / 53.68 / 311.2 | 188.2 / 179.2 / 440.2 | 51.06 / 43.45 / 300.3 |
| pps corpus markdown ×32 | chrome | 3 | 4.302 / 4.212 / 4.482 | 1.013 / 0.9669 / 1.021 | 3781 / 3660 / 3865 | 12270 / 12210 / 12330 | 3661 / 3569 / 3676 |
| pps corpus markdown ×32 | shell | 3 | 41.78 / 34.95 / 44.58 | 0.1096 / 0.1024 / 0.1347 | 938.2 / 918.8 / 958.3 | 3732 / 3717 / 3756 | 827.2 / 808.4 / 827.6 |
