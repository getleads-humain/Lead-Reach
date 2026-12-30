# Provisional · Production training replay

Rows for other browsers were left out.

**Production gate missed. Diagnostic only; no speed claim.**

3e483fa3711b0c33f570e497beadc5a0880c7460 · AMD EPYC × 8 · Linux 7.0.0-44-generic

Selected 20 of 240; ≥5 external scripts: 10. 20 throughput rounds. Warm fan-out 16.

**DISCARD. Incomplete or contended run.**

All spreads: median / p10 / p90 / max. Memory MiB, CPU seconds per page. Above 1 GB uses PSS or charged cgroup peak. Threshold counts include failed serial attempts. Ratios use matched passes only.

|Serial|Work|Blood wait|Shell wait|Engine|Paired / tried|Errors / wrong|ms|CPU|PSS|RSS|cgroup|>5 s / >1 GB|Worst all ms / PSS / cgroup|
|---|---|---|---|---|---:|---|---|---|---|---|---|---|---|
| cold | markdown | load | load | blood | 5 / 20 | 0 / 2 | 95.902 / 42.511 / 216.75 / 275.28 | 0.079479 / 0.027181 / 0.19534 / 0.25401 | 43.119 / 25.133 / 62.846 / 74.912 | 45.188 / 27.205 / 64.916 / 76.98 | 56.473 / 42.315 / 75.962 / 87.746 | 0 / 0 | 890.9 / 145.55 / 157.84 |
| cold | markdown | load | load | shell | 5 / 20 | 0 / 15 | 370.85 / 307.34 / 697.09 / 886.65 | 0.67385 / 0.59127 / 1.2702 / 1.5035 | 257.17 / 246.72 / 284.57 / 293.02 | 578.95 / 559.33 / 612.2 / 623.07 | 325.16 / 313.71 / 349.59 / 353.81 | 0 / 0 | 1258.4 / 381.4 / 406.93 |
| warm | markdown | load | load | blood | 5 / 20 | 0 / 2 | 54.802 / 23.733 / 131.2 / 174.7 | 0.053477 / 0.019851 / 0.1345 / 0.1797 | 89.112 / 46.246 / 107.12 / 119.11 | 102.18 / 59.063 / 120.25 / 132.24 | 102.07 / 59.995 / 120.2 / 132.2 | 0 / 0 | 765.24 / 191.63 / 205.07 |
| warm | markdown | load | load | shell | 5 / 20 | 0 / 15 | 192.35 / 115.08 / 422.25 / 514.55 | 0.35467 / 0.26351 / 0.90706 / 1.0301 | 294.09 / 272.16 / 311.27 / 319.03 | 657.32 / 608.01 / 698.51 / 706.51 | 353.68 / 340.99 / 370.23 / 378.85 | 0 / 0 | 1188.8 / 400.3 / 424.23 |
| cold | screenshot | load | load | blood | 13 / 20 | 0 / 1 | 181.32 / 109.38 / 582.84 / 870.29 | 0.16101 / 0.089643 / 0.59424 / 0.84427 | 52.572 / 43.727 / 116.13 / 136.31 | 54.641 / 45.803 / 118.19 / 138.38 | 66.336 / 58.504 / 129.52 / 149.45 | 0 / 0 | 939.79 / 155.61 / 168.23 |
| cold | screenshot | load | load | shell | 13 / 20 | 0 / 7 | 511.67 / 420.24 / 752.64 / 815.1 | 0.92154 / 0.82193 / 1.4314 / 1.67 | 284.38 / 255.6 / 310.46 / 316.58 | 610.43 / 573.59 / 636.58 / 641.13 | 347.4 / 325.87 / 367.46 / 369.29 | 0 / 0 | 1359.4 / 393.05 / 420.04 |
| warm | screenshot | load | load | blood | 13 / 20 | 0 / 2 | 143.75 / 85.954 / 441.34 / 558.66 | 0.14505 / 0.093686 / 0.45461 / 0.61883 | 112.56 / 57.34 / 157.64 / 215.62 | 124.99 / 69.579 / 170.13 / 228.11 | 125.88 / 70.313 / 169.88 / 228.48 | 0 / 0 | 870.47 / 215.62 / 228.48 |
| warm | screenshot | load | load | shell | 13 / 20 | 0 / 7 | 364.28 / 209.79 / 653.53 / 758.17 | 0.60845 / 0.38381 / 1.1941 / 1.59 | 304.94 / 279.51 / 329.11 / 340.4 | 664.05 / 625.4 / 693.17 / 715.1 | 362.71 / 344.27 / 379.58 / 408.36 | 0 / 0 | 758.17 / 351.43 / 408.36 |
| cold | markdown | default (settled) | load (finished) 16; quiet 500 ms + fonts + 2 frames 4 | blood | 9 / 20 | 0 / 0 | 300.36 / 63.898 / 977.28 / 1122.8 | 0.29191 / 0.033169 / 0.95193 / 1.0556 | 56.768 / 28.474 / 120.72 / 152.54 | 58.828 / 30.538 / 122.79 / 154.61 | 69.355 / 45.267 / 133.82 / 165.48 | 0 / 0 | 1122.8 / 152.54 / 165.48 |
| cold | markdown | default (settled) | load (finished) 16; quiet 500 ms + fonts + 2 frames 4 | shell | 9 / 20 | 0 / 11 | 665.64 / 333.85 / 1449.9 / 1807.1 | 1.3382 / 0.69624 / 2.0344 / 2.8506 | 285.38 / 249.93 / 330.24 / 385.49 | 611.8 / 563.63 / 662.62 / 723.25 | 347.92 / 315.22 / 376.11 / 410.11 | 0 / 0 | 1807.1 / 385.49 / 410.11 |
| warm | markdown | default (settled) | load (finished) 16; quiet 500 ms + fonts + 2 frames 4 | blood | 9 / 20 | 0 / 0 | 209.28 / 22.198 / 927.61 / 950.53 | 0.22361 / 0.019407 / 0.93872 / 0.95248 | 104.45 / 47.166 / 144.48 / 196.38 | 118.08 / 60.549 / 158.03 / 210.02 | 117.37 / 60.134 / 157 / 209.56 | 0 / 0 | 950.53 / 196.38 / 209.56 |
| warm | markdown | default (settled) | load (finished) 16; quiet 500 ms + fonts + 2 frames 4 | shell | 9 / 20 | 0 / 11 | 517.66 / 130.12 / 1394.6 / 1766.9 | 0.91322 / 0.32705 / 1.9605 / 2.7766 | 310.23 / 267.72 / 369.93 / 403.13 | 661.58 / 590.17 / 727.38 / 743.63 | 371.34 / 345.74 / 399.58 / 420.95 | 0 / 0 | 1766.9 / 403.13 / 431.11 |
| cold | screenshot | default (settled) | load (finished) 15; quiet 500 ms + fonts + 2 frames 5 | blood | 18 / 20 | 0 / 0 | 344.94 / 114.04 / 888.01 / 1167 | 0.33215 / 0.0947 / 0.87047 / 1.107 | 65.035 / 45.546 / 126.85 / 161.74 | 67.098 / 47.617 / 128.91 / 163.84 | 77.531 / 59.089 / 139.17 / 174.72 | 0 / 0 | 1167 / 161.74 / 174.72 |
| cold | screenshot | default (settled) | load (finished) 15; quiet 500 ms + fonts + 2 frames 5 | shell | 18 / 20 | 0 / 2 | 593.13 / 429.85 / 1553.6 / 1899.7 | 1.1326 / 0.74787 / 1.7168 / 2.8805 | 284.86 / 264.15 / 317.97 / 391.83 | 610.54 / 585.96 / 647.65 / 728.64 | 348.12 / 331.87 / 371.85 / 417.86 | 0 / 0 | 1899.7 / 391.83 / 417.86 |
| warm | screenshot | default (settled) | load (finished) 15; quiet 500 ms + fonts + 2 frames 5 | blood | 18 / 20 | 0 / 0 | 266.93 / 82.752 / 740.13 / 944.39 | 0.27364 / 0.086399 / 0.75467 / 0.96542 | 124.08 / 80.281 / 191 / 215.27 | 138.12 / 94.054 / 205.04 / 229.31 | 137.02 / 92.548 / 203.9 / 228.09 | 0 / 0 | 944.39 / 215.27 / 228.09 |
| warm | screenshot | default (settled) | load (finished) 15; quiet 500 ms + fonts + 2 frames 5 | shell | 18 / 20 | 0 / 2 | 458.27 / 318.81 / 1417.6 / 1773.3 | 0.81616 / 0.47308 / 1.5915 / 2.5165 | 325.59 / 286.01 / 380.36 / 419.32 | 685.27 / 617.37 / 744.32 / 822.32 | 371.5 / 352.84 / 410.11 / 428.45 | 0 / 0 | 1773.3 / 419.32 / 428.45 |

|Serial|Work|Blood wait|Shell wait|Shell/Blood wall|CPU ratio|PSS ratio|Cgroup ratio|Blood higher ms / PSS / cgroup (pages)|
|---|---|---|---|---|---|---|---|---|
| cold | markdown | load | load | 3.6152 / 3.2087 / 8.0987 / 9.5048 | 8.5721 / 6.9428 / 29.393 / 40.178 | 6.0761 / 4.7326 / 9.8995 / 10.588 | 5.8895 / 4.7225 / 7.436 / 7.7236 | 0 / 0 / 0 |
| warm | markdown | load | load | 4.8331 / 2.2821 / 7.1805 / 8.5149 | 9.8886 / 4.8605 / 21.682 / 27.131 | 3.5787 / 2.8265 / 5.9121 / 5.9662 | 3.7073 / 3.0054 / 5.7005 / 5.7439 | 0 / 0 / 0 |
| cold | screenshot | load | load | 2.7951 / 1.3679 / 4.0692 / 4.434 | 6.303 / 2.4046 / 9.4678 / 11.351 | 5.3719 / 2.7134 / 5.8915 / 7.3793 | 5.237 / 2.8449 / 5.6989 / 6.5774 | 1 / 0 / 0 |
| warm | screenshot | load | load | 2.8477 / 1.5524 / 3.5776 / 4.6275 | 3.9437 / 2.5041 / 6.4218 / 8.6734 | 2.7116 / 2.0607 / 4.8771 / 5.3706 | 2.8924 / 2.2172 / 4.9216 / 5.2633 | 0 / 0 / 0 |
| cold | markdown | default (settled) | load (finished) 16; quiet 500 ms + fonts + 2 frames 4 | 2.946 / 1.3993 / 6.2257 / 8.2978 | 4.8312 / 2.5557 / 19.027 / 25.137 | 5.0271 / 2.7504 / 8.5452 / 8.8704 | 5.0239 / 2.8316 / 6.9642 / 7.0216 | 0 / 0 / 0 |
| warm | markdown | default (settled) | load (finished) 16; quiet 500 ms + fonts + 2 frames 4 | 2.4735 / 1.2958 / 8.4829 / 9.2342 | 4.6209 / 2.3303 / 15.395 / 17.354 | 3.0272 / 2.3881 / 5.5959 / 5.7054 | 3.0412 / 2.4668 / 5.6808 / 5.7723 | 0 / 0 / 0 |
| cold | screenshot | default (settled) | load (finished) 15; quiet 500 ms + fonts + 2 frames 5 | 2.7296 / 1.075 / 4.2012 / 4.7532 | 4.0763 / 2.0433 / 8.6498 / 10.467 | 4.4085 / 2.5296 / 5.8789 / 7.2091 | 4.4308 / 2.6415 / 5.718 / 6.5037 | 1 / 0 / 0 |
| warm | screenshot | default (settled) | load (finished) 15; quiet 500 ms + fonts + 2 frames 5 | 2.5733 / 1.0705 / 4.3893 / 5.7524 | 3.1248 / 2.1379 / 6.9091 / 9.4221 | 2.5201 / 1.8805 / 3.7587 / 5.277 | 2.6845 / 1.9351 / 3.9734 / 5.2547 | 1 / 0 / 0 |

|Warm work|Blood wait|Shell wait|Mix / selected|Engine|Pages / missing / wrong|pages/s|CPU|Browser CPU %|Host busy %|Batch PSS|Batch RSS|Batch cgroup|Blood/shell pps medians|Saturated|
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| markdown | load | load | 5 / 20 | blood | 700 / 0 / 0 | 78.5 / 73.137 / 82.987 / 84.048 | 0.065239 / 0.063349 / 0.068022 / 0.074617 | 64.623 / 61.92 / 66.853 / 68.087 | 88.649 / 85.885 / 91.717 / 91.957 | 1061 / 917.33 / 1072.5 / 1073.6 | 1449.1 / 1304 / 1460.6 / 1461.7 | 1079 / 937.99 / 1091 / 1092.6 | 6.71 | no |
| markdown | load | load | 5 / 20 | shell | 700 / 0 / 0 | 11.699 / 11.309 / 12.212 / 12.437 | 0.46532 / 0.45078 / 0.49175 / 0.49431 | 69.461 / 66.259 / 70.099 / 70.163 | 90.81 / 89.932 / 91.928 / 93.17 | 1011.3 / 973.16 / 1074.3 / 1083.4 | 3167.1 / 2941.1 / 3394 / 3461.7 | 1226.4 / 1183.1 / 1272.1 / 1281.7 | 6.71 | no |
| screenshot | load | load | 13 / 20 | blood | 0 / 0 / 0 | — | — | — | — | — | — | — | invalid | no |
| screenshot | load | load | 13 / 20 | shell | 0 / 0 / 0 | — | — | — | — | — | — | — | invalid | no |
| markdown | default (settled) | load (finished) 5; quiet 500 ms + fonts + 2 frames 4 | 9 / 20 | blood | 720 / 0 / 0 | 16.117 / 13.632 / 18.848 / 19.953 | 0.37506 / 0.31489 / 0.41733 / 0.43724 | 73.417 / 69.032 / 76.416 / 77.627 | 90.708 / 85.819 / 94.417 / 94.905 | 2080.2 / 1810.1 / 2173.4 / 2191 | 2470 / 2199.9 / 2563.3 / 2580.9 | 2108.8 / 1831.5 / 2196 / 2212.7 | 2.7966 | no |
| markdown | default (settled) | load (finished) 5; quiet 500 ms + fonts + 2 frames 4 | 9 / 20 | shell | 720 / 0 / 0 | 5.763 / 5.0639 / 6.5896 / 7.1078 | 0.90547 / 0.76613 / 1.0556 / 1.195 | 65.089 / 62.882 / 66.748 / 67.061 | 86.085 / 83.84 / 87.186 / 88.404 | 1433.3 / 1383.7 / 1495 / 1515.3 | 3567 / 3415 / 4007.9 / 4035.1 | 1552.3 / 1490.6 / 1604.8 / 1631.4 | 2.7966 | no |
| screenshot | default (settled) | load (finished) 13; quiet 500 ms + fonts + 2 frames 5 | 18 / 20 | blood | 0 / 0 / 0 | — | — | — | — | — | — | — | invalid | no |
| screenshot | default (settled) | load (finished) 13; quiet 500 ms + fonts + 2 frames 5 | 18 / 20 | shell | 0 / 0 / 0 | — | — | — | — | — | — | — | invalid | no |

load screenshot pool warm-up failed (missing / wrong): blood 0 / 0; shell 0 / 1. No timing.

default screenshot pool warm-up failed (missing / wrong): blood 0 / 0; shell 0 / 1. No timing.

Distinct serial pages across both waits and outputs, blood: 0 over 5 s or timed out; 0 over 1 GB; 0 errors.

Distinct serial pages across both waits and outputs, shell: 0 over 5 s or timed out; 0 over 1 GB; 0 errors.

## Blood CLI · separate tail stress group · all attempts, not speed comparisons

Distinct pages: 16 over 5 s or timed out; 1 over 1 GB; 3 errors.

|Operation|Wait|Attempts|Errors / wrong|ms|CPU|PSS|RSS|cgroup|>5 s / >1 GB|
|---|---|---|---|---|---|---|---|---|
| markdown | default (settled) | 40 | 2 / 2 | 3577.4 / 1161.8 / 10703 / 24159 | 3.2009 / 1.0428 / 8.8833 / 21.819 | 253.72 / 142.39 / 646.21 / 1203.5 | 255.78 / 144.45 / 648.28 / 1205.6 | 267.14 / 154.92 / 659.45 / 1219 | 14 / 1 |
| screenshot | default (settled) | 40 | 3 / 6 | 4047.7 / 1478 / 12434 / 24064 | 3.8749 / 1.3434 / 10.151 / 15.522 | 271.52 / 157.71 / 634.89 / 1260.2 | 273.6 / 159.73 / 636.99 / 1262.2 | 285.01 / 170.32 / 648.93 / 1275.5 | 16 / 1 |

speed · production scorer (networkidle): content 237/240 (previous 240, lost 3), visual 231/240 (previous 172, lost 0), errors 0.

slow · production scorer (networkidle): content 35/40 (previous 18, lost 1), visual 32/40 (previous 9, lost 1), errors 0.
