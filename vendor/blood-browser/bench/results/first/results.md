# Provisional quick run · 2026-12-24T01:12:08.904Z

3b7cfb1361789b8f09106e7ea423f88f8d6b9353 · AMD Ryzen 9 9950X 16-Core Processor × 8 · Linux 7.0.0-44-generic

blood: blood-browser 0.1.0 · chrome: Google Chrome 151.0.7922.108 stable · shell: Google Chrome for Testing 151.0.7922.108 · node: v24.22.1 · compiler: blood 0.0.21 (#ecd70744, store vintage #84dcf744)

**Contended or unknown VM steal: discard for comparisons.**
Initial load: 3.91, 3.86, 2.63. During measurement: unknown steal.

0 of 0 corpus pages excluded (see gates.json); startup and service controls are separate.
**No eligible corpus pages. Control diagnostics only.**

Median / p10 / p90. Peaks in MiB. Rows marked pps show pages/s, others ms.

| Cell | Engine | n | ms or pages/s | CPU s/page | PSS | RSS | cgroup |
|---|---|---:|---:|---:|---:|---:|---:|
| cold blank | blood | 3 | 75.52 / 50.09 / 108 | 0.08875 / 0.03969 / 0.09348 | 12.87 / 11.73 / 12.96 | 14.92 / 13.79 / 15.03 | 7.133 / 6.93 / 7.133 |
| cold blank | chrome | 3 | 6505 / 4550 / 7309 | 13.64 / 10.58 / 14.51 | 444.2 / 442.7 / 448.4 | 1268 / 1264 / 1272 | 225.3 / 219.3 / 232.5 |
| cold blank | shell | 3 | 699.8 / 572.2 / 764.3 | 1.339 / 1.074 / 1.374 | 203.1 / 198.9 / 203.8 | 601.3 / 573.2 / 602.3 | 85.57 / 85.57 / 85.61 |
| cold small | blood | 3 | 62.35 / 61.66 / 71.28 | 0.0511 / 0.03536 / 0.05249 | 12.72 / 11.68 / 13.27 | 14.78 / 13.75 / 15.32 | 7.637 / 7.634 / 7.637 |
| cold small | chrome | 3 | 4382 / 4146 / 4941 | 11.49 / 10.49 / 12.4 | 438.8 / 436.9 / 446.3 | 1262 / 1262 / 1270 | 222.6 / 221.7 / 228.1 |
| cold small | shell | 3 | 486.6 / 408.8 / 514.2 | 1.04 / 0.7874 / 1.046 | 209.2 / 208.1 / 209.2 | 610.4 / 609.8 / 610.6 | 86.85 / 86.74 / 87.18 |

## Blood diagnostics only (not gated) · µs

| Page | Stage | n | Median / p10 / p90 |
|---|---|---:|---:|
| blank | first byte | 3 | 10810 / 8225 / 11930 |
| blank | parse | 3 | 198 / 116.4 / 731.6 |
| blank | style | 3 | 143 / 120.6 / 567 |
| blank | layout | 3 | 231 / 163.8 / 376.6 |
| blank | font files | 3 | 1199 / 860.6 / 2177 |
| blank | image map | 3 | 0 / 0 / 0 |
| blank | paint | 3 | 2225 / 956.2 / 8042 |
| blank | encode | 3 | 10640 / 5447 / 13500 |
| blank | total | 3 | 46630 / 24660 / 50310 |
| small | first byte | 3 | 8153 / 5391 / 10900 |
| small | parse | 3 | 116 / 112 / 131.2 |
| small | style | 3 | 142 / 134 / 224.4 |
| small | layout | 3 | 271 / 239 / 293.4 |
| small | font files | 3 | 873 / 612.2 / 1710 |
| small | image map | 3 | 0 / 0 / 0 |
| small | paint | 3 | 1288 / 1263 / 1656 |
| small | encode | 3 | 4484 / 4370 / 6014 |
| small | total | 3 | 30150 / 19720 / 31190 |
