# Provisional quick run · 2026-12-24T01:32:04.368Z

aedcb49687e3733a3e25de61068aec9bef4d11ba · AMD Ryzen 9 9950X 16-Core Processor × 8 · Linux 7.0.0-44-generic

blood: blood-browser 0.1.0 · chrome: Google Chrome 151.0.7922.108 stable · shell: Google Chrome for Testing 151.0.7922.108 · node: v24.22.1 · compiler: blood 0.0.21 (#ecd70744, store vintage #84dcf744)

**Contended or unknown VM steal: discard for comparisons.**
Initial load: 2.95, 5.38, 4.9. During measurement: 11.2% steal.

3 of 3 corpus pages excluded (see gates.json); startup and service controls are separate.
**No eligible corpus pages. Control diagnostics only.**
- gen/text/font-liberation-sans-16: lab mismatch: visual=0.9432520833333333, text=0, rects=0, title=false, JS errors=0
- gen/site-article/1-en-1440: lab mismatch: visual=0, text=0, rects=0, title=false, JS errors=0
- gen/script/create-elements: lab mismatch: visual=0.99003125, text=0, rects=0, title=false, JS errors=1

Median / p10 / p90. Peaks in MiB. Rows marked pps show pages/s, others ms.
Warm Markdown: Blood built-in vs injected Turndown 7.2.0.

| Cell | Engine | n | ms or pages/s | CPU s/page | PSS | RSS | cgroup |
|---|---|---:|---:|---:|---:|---:|---:|
| cold small | blood | 3 | 25.28 / 24.33 / 27.12 | 0.01491 / 0.01368 / 0.01734 | 15.79 / 14.42 / 16.09 | 17.86 / 16.48 / 18.14 | 7.883 / 7.88 / 8.048 |
| cold small | chrome | 3 | 1509 / 1350 / 1557 | 4.377 / 4.102 / 4.503 | 446.7 / 443.3 / 459.7 | 1283 / 1278 / 1295 | 233.9 / 232.1 / 238.1 |
| cold small | shell | 3 | 212.7 / 206.8 / 248 | 0.4355 / 0.4325 / 0.5021 | 202.8 / 202.7 / 204.7 | 597.9 / 593 / 601.7 | 84.35 / 84.29 / 84.42 |
| screenshot small | blood | 3 | 16.2 / 14.47 / 17.13 | 0.01539 / 0.01379 / 0.01539 | 24.75 / 24.47 / 26.65 | 82.29 / 75.83 / 90.64 | 18.7 / 16.9 / 21.02 |
| screenshot small | chrome | 3 | 232.6 / 218.4 / 306.5 | 0.7201 / 0.7068 / 0.9003 | 454.9 / 454.6 / 455.2 | 1279 / 1278 / 1284 | 245.7 / 244.7 / 247.4 |
| screenshot small | shell | 3 | 87.61 / 76.6 / 120.4 | 0.1472 / 0.1262 / 0.2015 | 199.2 / 198.8 / 199.3 | 599.1 / 598.5 / 599.2 | 86.83 / 86.65 / 86.98 |
| pps control only screenshot ×1 | blood | 3 | 66.51 / 58.38 / 74.63 | 0.01307 / 0.01107 / 0.01403 | 35.99 / 33.68 / 36.15 | 125.4 / 116.7 / 125.7 | 28.57 / 26.51 / 28.61 |
| pps control only screenshot ×1 | chrome | 3 | 4.628 / 4.066 / 4.727 | 0.7433 / 0.733 / 0.8097 | 466.8 / 466 / 471 | 1296 / 1293 / 1298 | 259.9 / 259.7 / 260.3 |
| pps control only screenshot ×1 | shell | 3 | 11.43 / 9.88 / 12.34 | 0.1416 / 0.1283 / 0.1597 | 199.5 / 198.5 / 199.6 | 599.2 / 597.8 / 599.2 | 86.77 / 86.74 / 86.92 |
| pps control only screenshot ×4 | blood | 3 | 219.6 / 164.4 / 266.7 | 0.01031 / 0.009865 / 0.0107 | 68.14 / 65.3 / 69.91 | 158.3 / 155.4 / 160 | 60.42 / 57.64 / 62.25 |
| pps control only screenshot ×4 | chrome | 3 | 4.508 / 4.471 / 4.53 | 0.8159 / 0.7818 / 0.8225 | 700.4 / 662.5 / 703.2 | 2293 / 2247 / 2296 | 515.4 / 468 / 515.9 |
| pps control only screenshot ×4 | shell | 3 | 26.04 / 22.9 / 28.37 | 0.09692 / 0.09274 / 0.1036 | 239.7 / 233.6 / 243.2 | 892.6 / 886.3 / 894.8 | 129.3 / 128.9 / 135.1 |
| markdown small | blood | 3 | 5.05 / 4.964 / 8.318 | 0.004066 / 0.002537 / 0.006742 | 63.62 / 60.46 / 63.63 | 153.8 / 150.7 / 153.8 | 56.27 / 53.27 / 56.48 |
| markdown small | chrome | 3 | 206.3 / 202.2 / 219.5 | 0.5883 / 0.5576 / 0.6613 | 487 / 482.2 / 503.5 | 1310 / 1307 / 1310 | 274.7 / 270.5 / 306.7 |
| markdown small | shell | 3 | 66.7 / 57.73 / 68.07 | 0.1147 / 0.1028 / 0.121 | 207.1 / 205 / 207.8 | 606.2 / 603.9 / 607.7 | 86.79 / 86.59 / 86.88 |
| pps control only markdown ×1 | blood | 3 | 214.9 / 169.4 / 249.3 | 0.002814 / 0.002685 / 0.002975 | 47.76 / 44.6 / 50.94 | 138.2 / 135.1 / 141.3 | 40.11 / 37.31 / 43.47 |
| pps control only markdown ×1 | chrome | 3 | 5.351 / 5.187 / 6.125 | 0.5752 / 0.5304 / 0.6062 | 483.1 / 481.6 / 487.2 | 1310 / 1305 / 1311 | 274.9 / 274.2 / 275.1 |
| pps control only markdown ×1 | shell | 3 | 19.96 / 19.28 / 22.02 | 0.09994 / 0.09091 / 0.1095 | 206.4 / 202.7 / 206.6 | 605.4 / 600.9 / 605.4 | 86.8 / 86.47 / 87.03 |
| pps control only markdown ×4 | blood | 3 | 428.4 / 408.2 / 454.3 | 0.002918 / 0.002463 / 0.003301 | 39.84 / 39.84 / 39.84 | 130.5 / 130.5 / 130.5 | 32.89 / 32.88 / 33.1 |
| pps control only markdown ×4 | chrome | 3 | 4.782 / 4.049 / 4.955 | 0.9373 / 0.9026 / 1.092 | 644.8 / 624.7 / 645.1 | 2196 / 2185 / 2201 | 440.5 / 423.2 / 459.4 |
| pps control only markdown ×4 | shell | 3 | 26.59 / 24.09 / 26.72 | 0.1343 / 0.1335 / 0.1345 | 240.8 / 237.6 / 241.6 | 891.2 / 884.8 / 899.8 | 122.2 / 121.5 / 122.2 |

## Blood diagnostics only (not gated) · µs

| Page | Stage | n | Median / p10 / p90 |
|---|---|---:|---:|
| small | first byte | 3 | 3448 / 3032 / 3749 |
| small | parse | 3 | 97 / 95.4 / 103.4 |
| small | style | 3 | 114 / 98.8 / 116.4 |
| small | layout | 3 | 238 / 214 / 244.4 |
| small | font files | 3 | 460 / 404 / 480 |
| small | image map | 3 | 0 / 0 / 0 |
| small | paint | 3 | 875 / 802.2 / 949.4 |
| small | encode | 3 | 2720 / 2430 / 3418 |
| small | total | 3 | 9081 / 9013 / 10900 |
| small | cli setup | 3 | 207 / 204.6 / 231 |
| small | CLI wall (incl. timings JSON) | 3 | 14070 / 13070 / 16070 |
| gen/text/font-liberation-sans-16 | first byte | 3 | 4410 / 4324 / 5444 |
| gen/text/font-liberation-sans-16 | parse | 3 | 316 / 225.6 / 318.4 |
| gen/text/font-liberation-sans-16 | style | 3 | 194 / 165.2 / 354 |
| gen/text/font-liberation-sans-16 | layout | 3 | 1068 / 674.4 / 1283 |
| gen/text/font-liberation-sans-16 | font files | 3 | 1446 / 1200 / 1507 |
| gen/text/font-liberation-sans-16 | image map | 3 | 0 / 0 / 1.6 |
| gen/text/font-liberation-sans-16 | paint | 3 | 3468 / 2951 / 4149 |
| gen/text/font-liberation-sans-16 | encode | 3 | 5249 / 4430 / 6013 |
| gen/text/font-liberation-sans-16 | total | 3 | 18730 / 16300 / 21210 |
| gen/text/font-liberation-sans-16 | cli setup | 3 | 284 / 242.4 / 428 |
| gen/text/font-liberation-sans-16 | CLI wall (incl. timings JSON) | 3 | 27570 / 27410 / 31180 |
