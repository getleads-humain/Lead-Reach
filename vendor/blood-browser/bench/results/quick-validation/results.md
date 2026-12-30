# Provisional quick run · 2026-12-24T04:42:47.894Z

f7a1f67352cb073ff360e58e9d0caff7548f5c3b · AMD Ryzen 9 9950X 16-Core Processor × 8 · Linux 7.0.0-44-generic

blood: blood-browser 0.1.0 · chrome: Google Chrome 151.0.7922.108 stable · shell: Google Chrome for Testing 151.0.7922.108 · node: v24.22.1 · compiler: blood 0.0.21 (#ecd70744, store vintage #84dcf744)

**Contended or unknown VM steal: discard for comparisons.**
Initial load: 3.69, 5.48, 5.08. During measurement: 10.6% steal.

0 of 3 corpus pages excluded (see gates.json); startup and service controls are separate.
- gen/script/create-elements: screenshot only; Markdown excluded (pair: blood/chrome; pair: blood/shell; visible text: chrome; visible text: shell)

Median / p10 / p90. Peaks in MiB. Rows marked pps show pages/s, others ms.
Warm Markdown: Blood built-in vs injected Turndown 7.2.0.

| Cell | Engine | n | ms or pages/s | CPU s/page | PSS | RSS | cgroup |
|---|---|---:|---:|---:|---:|---:|---:|
| cold small | blood | 3 | 24.93 / 23.44 / 26.05 | 0.01179 / 0.0115 / 0.01744 | 19.87 / 18.62 / 20.03 | 21.94 / 20.69 / 22.1 | 5.898 / 5.895 / 5.927 |
| cold small | chrome | 3 | 1901 / 1872 / 1924 | 5.735 / 5.415 / 5.914 | 471.3 / 468.4 / 480.2 | 1265 / 1257 / 1276 | 230.7 / 228.5 / 237.1 |
| cold small | shell | 3 | 302.5 / 249.6 / 329 | 0.6331 / 0.4829 / 0.6928 | 223 / 221.9 / 225 | 554.3 / 552.8 / 556.6 | 162.4 / 162.4 / 162.7 |
| screenshot small | blood | 3 | 7.323 / 6.896 / 14.02 | 0.005162 / 0.004512 / 0.01125 | 49.65 / 46.86 / 49.76 | 180.5 / 177 / 180.6 | 35.47 / 32.92 / 36 |
| screenshot small | chrome | 3 | 291.5 / 274.5 / 345.5 | 0.9572 / 0.91 / 1.087 | 489.9 / 489.4 / 495.4 | 1300 / 1299 / 1311 | 261 / 260.6 / 263.4 |
| screenshot small | shell | 3 | 102.8 / 89.19 / 119.8 | 0.1796 / 0.1549 / 0.2203 | 206.4 / 206.2 / 206.5 | 551.9 / 551.7 / 551.9 | 169.7 / 169.6 / 169.9 |
| screenshot gen/text/font-liberation-sans-16 | blood | 3 | 15.6 / 12.16 / 18.14 | 0.01298 / 0.009843 / 0.01299 | 58.44 / 55.89 / 62.2 | 190.5 / 187.9 / 195.1 | 44.78 / 43.21 / 49.91 |
| screenshot gen/text/font-liberation-sans-16 | chrome | 3 | 257.7 / 226.2 / 351.7 | 0.7521 / 0.6694 / 1.031 | 495.7 / 492.9 / 496.4 | 1313 / 1307 / 1314 | 265.8 / 263.2 / 266.6 |
| screenshot gen/text/font-liberation-sans-16 | shell | 3 | 104.3 / 97.67 / 119.8 | 0.1462 / 0.1257 / 0.182 | 210.8 / 209.3 / 210.9 | 558.7 / 557.3 / 558.9 | 172.2 / 172.1 / 172.5 |
| screenshot gen/site-article/1-en-1440 | blood | 3 | 22.19 / 21.88 / 24.36 | 0.02135 / 0.0213 / 0.02316 | 77.88 / 72.94 / 79.32 | 212.1 / 206.5 / 213.3 | 65.93 / 61.62 / 67.57 |
| screenshot gen/site-article/1-en-1440 | chrome | 3 | 284.6 / 264.2 / 288 | 0.8224 / 0.7679 / 0.8376 | 518.3 / 513 / 524.3 | 1344 / 1337 / 1351 | 293.5 / 293.4 / 294 |
| screenshot gen/site-article/1-en-1440 | shell | 3 | 128.3 / 123.4 / 136.7 | 0.1837 / 0.1731 / 0.2008 | 233 / 232.9 / 233.3 | 584.2 / 584.2 / 585.6 | 194.6 / 193.9 / 196.3 |
| screenshot gen/script/create-elements | blood | 3 | 11.67 / 9.13 / 12.4 | 0.007006 / 0.006452 / 0.00993 | 77.3 / 76.6 / 79.58 | 213.8 / 212.3 / 216.9 | 64.15 / 63.3 / 66.34 |
| screenshot gen/script/create-elements | chrome | 3 | 231.7 / 191.3 / 250.6 | 0.6938 / 0.5933 / 0.734 | 495.3 / 495 / 496.7 | 1310 / 1305 / 1315 | 265.6 / 264.9 / 267.2 |
| screenshot gen/script/create-elements | shell | 3 | 96.05 / 83.32 / 98.8 | 0.1346 / 0.1112 / 0.1548 | 212.6 / 212.6 / 212.7 | 560.3 / 560.3 / 560.4 | 172.4 / 172.4 / 172.5 |
| pps corpus screenshot ×1 | blood | 3 | 76.56 / 64.82 / 80.08 | 0.01144 / 0.01069 / 0.01219 | 110.3 / 102.9 / 111.8 | 248.2 / 240.7 / 250.2 | 96.96 / 91.3 / 98.89 |
| pps corpus screenshot ×1 | chrome | 3 | 4.212 / 4.157 / 4.249 | 0.6823 / 0.6667 / 0.7207 | 521.7 / 512.4 / 522.2 | 1346 / 1335 / 1347 | 292.1 / 291.4 / 295.9 |
| pps corpus screenshot ×1 | shell | 3 | 10.02 / 9.718 / 10.36 | 0.1301 / 0.1281 / 0.1369 | 226.6 / 226.6 / 230.4 | 577.9 / 577.9 / 581.7 | 194.6 / 194.6 / 194.9 |
| pps corpus screenshot ×4 | blood | 3 | 156.2 / 137.2 / 185.4 | 0.00967 / 0.009107 / 0.01029 | 127 / 122.3 / 129.1 | 266.6 / 261.8 / 268.7 | 113.8 / 109.5 / 117.1 |
| pps corpus screenshot ×4 | chrome | 3 | 4.423 / 3.958 / 4.827 | 0.8883 / 0.8712 / 0.985 | 734.8 / 710.1 / 754.3 | 2292 / 2263 / 2330 | 519.1 / 499.3 / 539.9 |
| pps corpus screenshot ×4 | shell | 3 | 22.8 / 20.21 / 23.86 | 0.1165 / 0.115 / 0.1364 | 264.6 / 263.9 / 284.1 | 845.6 / 826.4 / 853.6 | 231.3 / 228.3 / 247.8 |
| markdown small | blood | 3 | 2.998 / 2.749 / 8.941 | 0.001572 / 0.001533 / 0.00183 | 98.28 / 98.28 / 98.28 | 237.8 / 237.8 / 237.8 | 84.88 / 84.73 / 85.28 |
| markdown small | chrome | 3 | 194.4 / 165.2 / 195.8 | 0.519 / 0.4671 / 0.5845 | 509.2 / 505.1 / 513.4 | 1314 / 1309 / 1328 | 280.3 / 277.8 / 300.8 |
| markdown small | shell | 3 | 50 / 45.07 / 101.6 | 0.08428 / 0.07912 / 0.09857 | 215 / 211.4 / 215.6 | 559.4 / 555.1 / 560.9 | 169.5 / 169.5 / 169.6 |
| markdown gen/text/font-liberation-sans-16 | blood | 3 | 6.335 / 4.309 / 6.999 | 0.001939 / 0.001814 / 0.002525 | 98.29 / 98.29 / 98.29 | 238.1 / 237.9 / 238.1 | 85.13 / 84.94 / 85.13 |
| markdown gen/text/font-liberation-sans-16 | chrome | 3 | 182.1 / 171.3 / 200.2 | 0.5498 / 0.5303 / 0.613 | 514.8 / 510.4 / 516 | 1322 / 1314 / 1325 | 278.2 / 276.5 / 281.9 |
| markdown gen/text/font-liberation-sans-16 | shell | 3 | 58.37 / 52.2 / 62.65 | 0.1126 / 0.09817 / 0.1217 | 215.6 / 213.1 / 217.6 | 561.6 / 558 / 564.8 | 172.1 / 170.5 / 172.1 |
| markdown gen/site-article/1-en-1440 | blood | 3 | 5.465 / 4.336 / 5.777 | 0.002488 / 0.002418 / 0.002766 | 98.42 / 98.36 / 98.42 | 238.3 / 238.2 / 238.3 | 85.13 / 85.05 / 85.24 |
| markdown gen/site-article/1-en-1440 | chrome | 3 | 232.9 / 202.4 / 251.1 | 0.6524 / 0.6039 / 0.653 | 523 / 514.2 / 525.7 | 1343 / 1326 / 1345 | 288.7 / 280.7 / 291.5 |
| markdown gen/site-article/1-en-1440 | shell | 3 | 70.3 / 65.63 / 71.43 | 0.1352 / 0.129 / 0.1393 | 222.9 / 221.6 / 224 | 569.6 / 568 / 571.6 | 184.3 / 178 / 184.4 |
| pps corpus markdown ×1 | blood | 3 | 277.8 / 233.8 / 279.3 | 0.001963 / 0.001899 / 0.002251 | 98.43 / 98.43 / 98.43 | 238.5 / 238.5 / 238.5 | 85.5 / 85.32 / 85.69 |
| pps corpus markdown ×1 | chrome | 3 | 5.345 / 4.189 / 5.524 | 0.6083 / 0.5674 / 0.6766 | 517.8 / 517.5 / 528.7 | 1332 / 1324 / 1355 | 289.9 / 287.6 / 300.9 |
| pps corpus markdown ×1 | shell | 3 | 19.57 / 16.32 / 20.01 | 0.1108 / 0.102 / 0.1272 | 229.4 / 226.4 / 231.1 | 577.2 / 577.1 / 579 | 184.7 / 184.4 / 186.6 |
| pps corpus markdown ×4 | blood | 3 | 676 / 375.6 / 738.9 | 0.0017 / 0.001649 / 0.003483 | 98.46 / 98.44 / 98.46 | 238.7 / 238.6 / 238.7 | 85.98 / 85.62 / 86.01 |
| pps corpus markdown ×4 | chrome | 3 | 5.987 / 5.157 / 6.096 | 0.7402 / 0.7261 / 0.8185 | 752.3 / 695.5 / 763.8 | 2295 / 2255 / 2304 | 540.7 / 499.1 / 550.4 |
| pps corpus markdown ×4 | shell | 3 | 34.9 / 33.11 / 37.55 | 0.09902 / 0.09685 / 0.1029 | 250.8 / 242.5 / 255.6 | 809.5 / 793 / 817.8 | 221.6 / 220.1 / 227.8 |

## Blood diagnostics only (not gated) · µs

| Page | Stage | n | Median / p10 / p90 |
|---|---|---:|---:|
| small | page setup | 3 | 93 / 86.6 / 117.8 |
| small | first byte | 3 | 1567 / 1408 / 1628 |
| small | event wait | 3 | 1 / 0.2 / 1 |
| small | parse | 3 | 104 / 100.8 / 115.2 |
| small | ua sheet | 3 | 0 / 0 / 4 |
| small | style | 3 | 537 / 309 / 703.4 |
| small | surface | 3 | 990 / 749.2 / 992.4 |
| small | font scan span | 3 | 2346 / 2331 / 2380 |
| small | font decode | 3 | 1073 / 1020 / 1173 |
| small | font index | 3 | 1910 / 1697 / 2538 |
| small | layout | 3 | 381 / 339.4 / 564.2 |
| small | font files | 3 | 619 / 584.6 / 637.4 |
| small | image map | 3 | 0 / 0 / 0 |
| small | paint | 3 | 689 / 677 / 719.4 |
| small | encode | 3 | 527 / 428.6 / 581.4 |
| small | page close | 3 | 426 / 375.6 / 509.2 |
| small | ua prepare | 3 | 596 / 523.2 / 652.8 |
| small | io start | 3 | 1115 / 1057 / 1218 |
| small | io join | 3 | 12 / 10.4 / 125.6 |
| small | total | 3 | 9094 / 9021 / 9632 |
| small | cli setup | 3 | 492 / 454.4 / 612 |
| small | CLI wall (incl. timings JSON) | 3 | 16910 / 15740 / 17940 |
| gen/text/font-liberation-sans-16 | page setup | 3 | 117 / 77 / 169.8 |
| gen/text/font-liberation-sans-16 | first byte | 3 | 5720 / 3822 / 7414 |
| gen/text/font-liberation-sans-16 | event wait | 3 | 3 / 2.2 / 4.6 |
| gen/text/font-liberation-sans-16 | parse | 3 | 132 / 112.8 / 146.4 |
| gen/text/font-liberation-sans-16 | css parse | 3 | 68 / 60.8 / 113.6 |
| gen/text/font-liberation-sans-16 | ua sheet | 3 | 4 / 1.6 / 6.4 |
| gen/text/font-liberation-sans-16 | style | 3 | 384 / 313.6 / 460 |
| gen/text/font-liberation-sans-16 | surface | 3 | 867 / 769.4 / 1014 |
| gen/text/font-liberation-sans-16 | font scan span | 3 | 5147 / 2292 / 5428 |
| gen/text/font-liberation-sans-16 | font decode | 3 | 710 / 682 / 889.2 |
| gen/text/font-liberation-sans-16 | font index | 3 | 3899 / 1787 / 4718 |
| gen/text/font-liberation-sans-16 | layout | 3 | 901 / 714.6 / 1355 |
| gen/text/font-liberation-sans-16 | font files | 3 | 2108 / 1209 / 5732 |
| gen/text/font-liberation-sans-16 | image map | 3 | 0 / 0 / 0.8 |
| gen/text/font-liberation-sans-16 | paint | 3 | 4695 / 3792 / 12870 |
| gen/text/font-liberation-sans-16 | encode | 3 | 3226 / 2370 / 3364 |
| gen/text/font-liberation-sans-16 | page close | 3 | 1112 / 622.4 / 1606 |
| gen/text/font-liberation-sans-16 | ua prepare | 3 | 675 / 579 / 878.2 |
| gen/text/font-liberation-sans-16 | io start | 3 | 1417 / 1359 / 2086 |
| gen/text/font-liberation-sans-16 | io join | 3 | 475 / 347 / 1307 |
| gen/text/font-liberation-sans-16 | total | 3 | 26950 / 18820 / 41350 |
| gen/text/font-liberation-sans-16 | cli setup | 3 | 542 / 448.4 / 543.6 |
| gen/text/font-liberation-sans-16 | CLI wall (incl. timings JSON) | 3 | 41340 / 31430 / 56400 |
