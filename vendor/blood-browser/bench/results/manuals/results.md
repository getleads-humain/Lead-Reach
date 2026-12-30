# Provisional service only · 2026-12-24T03:20:51.493Z

ac2996a768865160d06c9185f74a45f911ef8671 · AMD Ryzen 9 9950X 16-Core Processor × 8 · Linux 7.0.0-44-generic

blood: blood-browser 0.1.0 · chrome: Google Chrome 151.0.7922.108 stable · shell: Google Chrome for Testing 151.0.7922.108 · node: v24.22.1 · compiler: blood 0.0.21 (#ecd70744, store vintage #84dcf744)

Service load diagnostic only. CLI and worker consistency, not Chromium equivalence.

**Contended or unknown VM steal: discard for comparisons.**
Initial load: 3.65, 4.61, 4.76. During measurement: 19.2% steal.

0 of 4 corpus pages excluded (see gates.json); startup and service controls are separate.

Median / p10 / p90. Peaks in MiB. Rows marked pps show pages/s, others ms.

| Cell | Engine | n | ms or pages/s | CPU s/page | PSS | RSS | cgroup |
|---|---|---:|---:|---:|---:|---:|---:|
| pps manuals screenshot ×1 | blood | 20 | 28.62 / 21.6 / 34.37 | 0.03126 / 0.02392 / 0.04265 | 104.2 / 96.14 / 113 | 234.2 / 225.6 / 243 | 94.01 / 85.4 / 101.3 |
| pps manuals screenshot ×2 | blood | 20 | 61.19 / 49.22 / 76.96 | 0.02424 / 0.02021 / 0.02994 | 110.2 / 103.4 / 119.3 | 240.3 / 233.5 / 249.3 | 102.1 / 91.9 / 108.8 |
| pps manuals screenshot ×4 | blood | 20 | 119.1 / 95.87 / 137.4 | 0.02327 / 0.019 / 0.02852 | 121.2 / 116.6 / 127.4 | 251.2 / 246.7 / 257.5 | 112.1 / 105.9 / 119.7 |
| pps manuals screenshot ×8 | blood | 20 | 149.3 / 121.2 / 217.1 | 0.02697 / 0.01946 / 0.03443 | 128.1 / 118.5 / 133.9 | 258.2 / 248.6 / 264 | 120.2 / 113.7 / 125.7 |
| pps manuals screenshot ×16 | blood | 20 | 147.6 / 121 / 188.3 | 0.0313 / 0.02617 / 0.04 | 129.1 / 126.3 / 133.1 | 259.2 / 256.4 / 263.2 | 121.8 / 118.7 / 127 |
| pps manuals screenshot ×32 | blood | 20 | 190.2 / 163.6 / 222.2 | 0.02547 / 0.02186 / 0.02975 | 134.6 / 125.8 / 139.4 | 264.2 / 255.5 / 269.1 | 126.4 / 121.1 / 133 |
| pps manuals markdown ×1 | blood | 20 | 96.84 / 85.03 / 160.1 | 0.006968 / 0.0043 / 0.009006 | 101.2 / 101.2 / 107.9 | 231.1 / 231 / 237.6 | 90.73 / 90.56 / 97.47 |
| pps manuals markdown ×2 | blood | 20 | 213.3 / 149.1 / 258.8 | 0.006033 / 0.004713 / 0.007915 | 101.3 / 101.3 / 101.3 | 231.3 / 231.3 / 231.3 | 90.62 / 90.51 / 90.73 |
| pps manuals markdown ×4 | blood | 20 | 313.6 / 165 / 482 | 0.006723 / 0.00485 / 0.01144 | 101.3 / 101.3 / 101.4 | 231.3 / 231.3 / 231.3 | 90.77 / 90.6 / 90.88 |
| pps manuals markdown ×8 | blood | 20 | 395.2 / 282.1 / 734.1 | 0.006557 / 0.003897 / 0.0106 | 69.72 / 44.43 / 101.5 | 198.6 / 173.6 / 231.5 | 59.31 / 33.55 / 91.09 |
| pps manuals markdown ×16 | blood | 20 | 830.3 / 610.3 / 1172 | 0.003905 / 0.00287 / 0.005449 | 45.91 / 45.54 / 46.38 | 175.2 / 174.8 / 175.7 | 35.88 / 35.42 / 36.39 |
| pps manuals markdown ×32 | blood | 20 | 808.6 / 614 / 1137 | 0.004113 / 0.003076 / 0.00517 | 46.63 / 46.13 / 47.05 | 175.9 / 175.5 / 176.3 | 36.6 / 35.96 / 37.04 |
