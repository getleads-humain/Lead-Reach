# Provisional quick run · 2026-12-24T01:19:12.367Z

09f29fa85fd083db6b0f77e908a8fd209d106cab · AMD Ryzen 9 9950X 16-Core Processor × 8 · Linux 7.0.0-44-generic

blood: blood-browser 0.1.0 · chrome: Google Chrome 151.0.7922.108 stable · shell: Google Chrome for Testing 151.0.7922.108 · node: v24.22.1 · compiler: blood 0.0.21 (#ecd70744, store vintage #84dcf744)

**Contended or unknown VM steal: discard for comparisons.**
Initial load: 3.26, 4.92, 3.71. During measurement: 39.0% steal.

3 of 3 corpus pages excluded (see gates.json); startup and service controls are separate.
**No eligible corpus pages. Control diagnostics only.**
- gen/text/font-liberation-sans-16: lab mismatch: visual=0.9432520833333333, text=0, rects=0, title=false, JS errors=0
- gen/site-article/1-en-1440: lab mismatch: visual=0, text=0, rects=0, title=false, JS errors=0
- gen/script/create-elements: lab mismatch: visual=0.99003125, text=0, rects=0, title=false, JS errors=1

Median / p10 / p90. Peaks in MiB. Rows marked pps show pages/s, others ms.
Warm Markdown: Blood built-in vs injected Turndown 7.2.0.

| Cell | Engine | n | ms or pages/s | CPU s/page | PSS | RSS | cgroup |
|---|---|---:|---:|---:|---:|---:|---:|
| cold small | blood | 3 | 116.8 / 84.52 / 118.4 | 0.05252 / 0.04747 / 0.08625 | 15.14 / 14.25 / 15.15 | 17.23 / 16.35 / 17.24 | 7.883 / 7.68 / 8.155 |
| cold small | chrome | 3 | 3569 / 3532 / 4151 | 10.36 / 9.904 / 12.42 | 432.7 / 421 / 442.9 | 1269 / 1248 / 1282 | 219.6 / 208.5 / 227 |
| cold small | shell | 3 | 553.3 / 524 / 596.2 | 1.23 / 1.132 / 1.29 | 205.6 / 200.8 / 205.9 | 601.9 / 578.9 / 603.2 | 84.92 / 84.43 / 84.97 |
| screenshot small | blood | 3 | 42.45 / 40.08 / 45.01 | 0.04011 / 0.03603 / 0.04032 | 24.81 / 22.92 / 25.22 | 79.97 / 72.61 / 85.89 | 18.06 / 16.29 / 20.27 |
| screenshot small | chrome | 3 | 557 / 517.1 / 811.3 | 1.683 / 1.667 / 2.533 | 468.3 / 465.7 / 468.8 | 1296 / 1295 / 1299 | 259.7 / 258.1 / 261.2 |
| screenshot small | shell | 3 | 248.9 / 221.5 / 315.2 | 0.4216 / 0.3356 / 0.5151 | 200.1 / 199.6 / 201.3 | 603 / 602.7 / 604.4 | 87.45 / 87 / 87.6 |
| markdown small | blood | 3 | 11.97 / 11.27 / 14.69 | 0.007081 / 0.005187 / 0.007905 | 25.08 / 24.24 / 25.75 | 100.1 / 94.1 / 105 | 18.37 / 17.8 / 19.62 |
| markdown small | chrome | 3 | 407.4 / 399.1 / 466.1 | 1.426 / 1.346 / 1.604 | 470.5 / 468.5 / 471.1 | 1297 / 1294 / 1302 | 258.2 / 257.6 / 260.1 |
| markdown small | shell | 3 | 164.5 / 129.3 / 204 | 0.3346 / 0.2527 / 0.4187 | 203.5 / 198.9 / 204.1 | 605.6 / 599.9 / 607.2 | 83.3 / 83.06 / 83.41 |

## Blood diagnostics only (not gated) · µs

| Page | Stage | n | Median / p10 / p90 |
|---|---|---:|---:|
| small | first byte | 3 | 7936 / 7733 / 10660 |
| small | parse | 3 | 194 / 160.4 / 202 |
| small | style | 3 | 213 / 177.8 / 229.8 |
| small | layout | 3 | 417 / 361 / 1255 |
| small | font files | 3 | 1192 / 889.6 / 2245 |
| small | image map | 3 | 1 / 1 / 1 |
| small | paint | 3 | 1445 / 1239 / 2195 |
| small | encode | 3 | 4870 / 3956 / 6377 |
| small | total | 3 | 25550 / 22240 / 27760 |
| small | CLI wall (incl. timings JSON) | 3 | 39840 / 37110 / 54290 |
| gen/text/font-liberation-sans-16 | first byte | 3 | 11380 / 9287 / 13940 |
| gen/text/font-liberation-sans-16 | parse | 3 | 247 / 207 / 315.8 |
| gen/text/font-liberation-sans-16 | style | 3 | 261 / 209 / 362.6 |
| gen/text/font-liberation-sans-16 | layout | 3 | 943 / 911 / 1296 |
| gen/text/font-liberation-sans-16 | font files | 3 | 3057 / 2515 / 3403 |
| gen/text/font-liberation-sans-16 | image map | 3 | 0 / 0 / 0.8 |
| gen/text/font-liberation-sans-16 | paint | 3 | 4497 / 4016 / 8492 |
| gen/text/font-liberation-sans-16 | encode | 3 | 6667 / 6370 / 10770 |
| gen/text/font-liberation-sans-16 | total | 3 | 34310 / 32010 / 44760 |
| gen/text/font-liberation-sans-16 | CLI wall (incl. timings JSON) | 3 | 59060 / 56420 / 65770 |
