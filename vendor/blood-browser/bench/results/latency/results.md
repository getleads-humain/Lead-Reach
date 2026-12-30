# Provisional latency run · 2026-12-24T01:39:55.237Z

7b7259805e5a3552c29241565da42185d0500cce · AMD Ryzen 9 9950X 16-Core Processor × 8 · Linux 7.0.0-44-generic

blood: blood-browser 0.1.0 · chrome: Google Chrome 151.0.7922.108 stable · shell: Google Chrome for Testing 151.0.7922.108 · node: v24.22.1 · compiler: blood 0.0.21 (#ecd70744, store vintage #84dcf744)

**Contended or unknown VM steal: discard for comparisons.**
Initial load: 1.59, 4.23, 4.78. During measurement: 16.0% steal.

36 of 40 corpus pages excluded (see gates.json); startup and service controls are separate.
- gen/background/gradient-1-auto: screenshot only; Markdown excluded (no words: blood, chrome, shell)
- gen/form/input-text: screenshot only; Markdown excluded (no words: blood, chrome, shell)
- gen/svg/shapes: screenshot only; Markdown excluded (no words: blood, chrome, shell)
- gen/text/font-liberation-sans-16: lab mismatch: visual=0.97418125, text=0.9973333333333333, rects=0.6, title=true, JS errors=0
- gen/site-article/1-en-1440: lab mismatch: visual=0, text=0.9598777225831104, rects=0.060240963855421686, title=true, JS errors=0
- gen/script/create-elements: lab mismatch: visual=0.99540625, text=0.3469387755102041, rects=1, title=true, JS errors=0
- gen/box/border-solid-5: lab mismatch: visual=0.9960833333333333, text=0.9491525423728814, rects=1, title=true, JS errors=0
- gen/position/fixed-0: lab mismatch: visual=0.9875333333333334, text=0.9851924975320829, rects=1, title=true, JS errors=0
- gen/flex/justify-flex-start-row: lab mismatch: visual=0.9991291666666666, text=0.847457627118644, rects=1, title=true, JS errors=0
- gen/grid/columns-1fr-1fr-1fr-n11: lab mismatch: visual=0.99888125, text=0.5952380952380952, rects=1, title=true, JS errors=0
- gen/effects/transform-0-center: lab mismatch: visual=0.9975458333333334, text=1, rects=0.75, title=true, JS errors=0
- gen/table/collapse-auto-auto: lab mismatch: visual=0.96184375, text=0.8607108549471661, rects=0.85, title=true, JS errors=0
- gen/i18n/en-article: lab mismatch: visual=0.9795770833333334, text=0.9838536060279871, rects=0, title=true, JS errors=0
- gen/encoding/windows-1252: lab mismatch: visual=0.9975333333333334, text=0.9572649572649573, rects=1, title=true, JS errors=0
- gen/image/format-photo1-jpg: lab mismatch: visual=1, text=1, rects=0, title=true, JS errors=0
- gen/selector/p-first-child: lab mismatch: visual=0.9923416666666667, text=0.9019607843137255, rects=1, title=true, JS errors=0
- gen/cascade/rules-0: lab mismatch: visual=0.9913395833333334, text=0.9019607843137255, rects=1, title=true, JS errors=0
- gen/broken/case-1-p-a-div-b-p-c-div: lab mismatch: visual=0.999525, text=0, rects=1, title=true, JS errors=0
- gen/quirks/layout-none: lab mismatch: visual=0, text=0.9802371541501976, rects=0, title=true, JS errors=0
- gen/site-news/1-ja-390: lab mismatch: visual=0, text=0.7619047619047619, rects=0.056338028169014086, title=true, JS errors=0
- gen/site-docs/0-ar-390: lab mismatch: visual=0.9697254947254947, text=0.8708290685772774, rects=0.4385026737967914, title=true, JS errors=0
- gen/site-shop/1-zh-390: lab mismatch: visual=0.9397917948717949, text=0.6651305683563749, rects=0.7633928571428571, title=true, JS errors=0
- gen/site-dashboard/2-en-768: lab mismatch: visual=0, text=0.7179190751445087, rects=0.521505376344086, title=true, JS errors=0
- gen/site-gallery/0-en-1280: lab mismatch: visual=0, text=0.8406226834692365, rects=0.27522935779816515, title=true, JS errors=0
- gen/site-login/1-en-1440: lab mismatch: visual=0.9762523148148148, text=0.8872180451127819, rects=0.14285714285714285, title=true, JS errors=0
- gen/site-chat/0-en-1280: lab mismatch: visual=0.9747138671875, text=0.9589403973509933, rects=0.6, title=true, JS errors=0
- gen/script/events: lab mismatch: visual=0.9973166666666666, text=0.2847571189279732, rects=1, title=true, JS errors=0
- gen/script/fetch-json: lab mismatch: visual=0.9945708333333333, text=0.4166666666666667, rects=0.6, title=true, JS errors=0
- gen/script/modules: lab mismatch: visual=0.9968645833333334, text=0, rects=0, title=true, JS errors=1
- gen/script/geometry: lab mismatch: visual=0.9970166666666667, text=0.2262295081967213, rects=0.5, title=true, JS errors=1
- gen/huge/paragraphs-1000: lab mismatch: visual=0.9701044921875, text=0.9693270370347626, rects=1, title=true, JS errors=0
- gen/huge/table-3000: lab mismatch: visual=0.9509628906250001, text=0.7199145244864185, rects=1, title=true, JS errors=0
- gen/huge/grid-10000: lab mismatch: visual=0.986642578125, text=0.43064653944745085, rects=1, title=true, JS errors=0
- apps/react/latest: lab mismatch: visual=0.9841268059546615, text=0.9665121071612571, rects=0.64, title=true, JS errors=0
- apps/vue/latest: lab mismatch: visual=0.9843026620370371, text=0.9664429530201343, rects=0.64, title=true, JS errors=0
- apps/svelte/latest: lab mismatch: visual=0.9840557151979565, text=0.9665465774575399, rects=0.64, title=true, JS errors=0
- apps/angular/latest: timeout: SIGKILL
- apps/next/latest: timeout: SIGKILL
- apps/nuxt/latest: timeout: SIGKILL

Median / p10 / p90. Peaks in MiB. Rows marked pps show pages/s, others ms.
Warm Markdown: Blood built-in vs injected Turndown 7.2.0.

| Cell | Engine | n | ms or pages/s | CPU s/page | PSS | RSS | cgroup |
|---|---|---:|---:|---:|---:|---:|---:|
| cold blank | blood | 20 | 24.77 / 19.7 / 38.86 | 0.01586 / 0.01176 / 0.03084 | 16.18 / 11.4 / 16.53 | 18.24 / 13.49 / 18.6 | 6.887 / 6.682 / 7.18 |
| cold blank | chrome | 20 | 1702 / 1182 / 2336 | 4.974 / 3.322 / 6.819 | 443 / 428.7 / 459.5 | 1272 / 1260 / 1288 | 226.3 / 219.3 / 241.2 |
| cold blank | shell | 20 | 248.9 / 161.5 / 351 | 0.5292 / 0.293 / 0.7807 | 199.4 / 196.9 / 200.9 | 592.1 / 578.8 / 594.7 | 83.27 / 82.78 / 83.53 |
| cold small | blood | 20 | 25.43 / 20.28 / 36.71 | 0.01582 / 0.01046 / 0.02443 | 15.02 / 12.76 / 17.17 | 17.09 / 14.88 / 19.24 | 7.641 / 7.405 / 7.841 |
| cold small | chrome | 20 | 1491 / 1000 / 1864 | 4.026 / 3.018 / 5.387 | 451.3 / 440.1 / 460.1 | 1286 / 1267 / 1299 | 237.6 / 225 / 248 |
| cold small | shell | 20 | 191.6 / 157.5 / 278.8 | 0.3765 / 0.2439 / 0.6453 | 204 / 201.1 / 205.4 | 600.5 / 586.9 / 603.6 | 84.65 / 84.38 / 84.89 |
| screenshot small | blood | 20 | 14.92 / 12.55 / 21.77 | 0.01339 / 0.01127 / 0.01812 | 45.44 / 35.91 / 54.69 | 142.3 / 130.7 / 151.6 | 38.58 / 29.43 / 46.94 |
| screenshot small | chrome | 20 | 306.8 / 249.9 / 419 | 0.9981 / 0.7935 / 1.252 | 471.9 / 468.9 / 474.8 | 1302 / 1296 / 1307 | 261.4 / 259.6 / 262.7 |
| screenshot small | shell | 20 | 116.5 / 94.64 / 155.5 | 0.2126 / 0.1469 / 0.2774 | 203 / 199.9 / 203.9 | 605.3 / 602.3 / 606.3 | 88.61 / 88.33 / 89.15 |
| screenshot gen/background/gradient-1-auto | blood | 20 | 31.93 / 23.21 / 60.42 | 0.02764 / 0.01822 / 0.04509 | 58.41 / 52.45 / 64.99 | 155.3 / 149.4 / 161.9 | 51.38 / 44.12 / 57.04 |
| screenshot gen/background/gradient-1-auto | chrome | 20 | 468.5 / 338.5 / 630.7 | 1.474 / 1.123 / 1.863 | 472 / 468.8 / 475.5 | 1298 / 1296 / 1306 | 262.1 / 260.1 / 264.6 |
| screenshot gen/background/gradient-1-auto | shell | 20 | 234.1 / 187.2 / 307 | 0.3784 / 0.3034 / 0.5481 | 204.7 / 202.9 / 205.5 | 606.9 / 605.1 / 607.7 | 90.21 / 89.75 / 90.75 |
| screenshot gen/color/rebeccapurple | blood | 20 | 21.96 / 14.51 / 41.61 | 0.0155 / 0.01192 / 0.0317 | 55.97 / 52.32 / 63.36 | 153 / 149.4 / 160.3 | 47.72 / 43.94 / 55.36 |
| screenshot gen/color/rebeccapurple | chrome | 20 | 423.5 / 340.1 / 515.3 | 1.34 / 0.9965 / 1.697 | 469.6 / 465.2 / 471.5 | 1297 / 1294 / 1303 | 257.5 / 254.4 / 259.1 |
| screenshot gen/color/rebeccapurple | shell | 20 | 161.2 / 121.9 / 235.4 | 0.2638 / 0.2195 / 0.3644 | 201.8 / 200.6 / 203 | 604.3 / 602.9 / 605.5 | 87.54 / 87.09 / 87.78 |
| screenshot gen/form/input-text | blood | 20 | 11.01 / 8.791 / 15.24 | 0.009071 / 0.007049 / 0.01389 | 65.04 / 62.5 / 65.18 | 162.3 / 159.7 / 162.4 | 57.07 / 54.51 / 57.41 |
| screenshot gen/form/input-text | chrome | 20 | 213.3 / 190 / 288.9 | 0.6701 / 0.5735 / 0.9585 | 467.7 / 464.8 / 469.6 | 1301 / 1296 / 1306 | 257 / 255 / 259 |
| screenshot gen/form/input-text | shell | 20 | 94.05 / 77.78 / 111.1 | 0.1381 / 0.1061 / 0.1833 | 201.4 / 201.2 / 203.2 | 604.8 / 604.1 / 606.5 | 87.45 / 87.21 / 87.67 |
| screenshot gen/svg/shapes | blood | 20 | 12.52 / 11.07 / 16.51 | 0.01152 / 0.009503 / 0.01407 | 50.57 / 44.32 / 58.9 | 147.9 / 141.6 / 156.2 | 43.26 / 36.53 / 51.18 |
| screenshot gen/svg/shapes | chrome | 20 | 217.4 / 202.7 / 281.7 | 0.6823 / 0.5972 / 0.8921 | 468 / 464.5 / 469.5 | 1301 / 1295 / 1306 | 258.4 / 256.3 / 260.5 |
| screenshot gen/svg/shapes | shell | 20 | 92.17 / 78.62 / 122.2 | 0.1334 / 0.1153 / 0.1911 | 205 / 202.3 / 207.8 | 608.2 / 605.4 / 610.9 | 91.12 / 90.61 / 91.28 |
| markdown small | blood | 20 | 4.605 / 2.705 / 7.108 | 0.002575 / 0.001624 / 0.004467 | 44.35 / 44.35 / 51.98 | 142.1 / 142.1 / 149.3 | 36.54 / 36.26 / 43.69 |
| markdown small | chrome | 20 | 197.5 / 157.5 / 244.6 | 0.6703 / 0.4845 / 0.7848 | 466 / 464.5 / 470.1 | 1293 / 1288 / 1298 | 256.6 / 254.3 / 258.3 |
| markdown small | shell | 20 | 64.36 / 53.2 / 103.3 | 0.1336 / 0.1121 / 0.2028 | 206.3 / 200.9 / 206.9 | 607.5 / 600.5 / 608.5 | 85.8 / 85.59 / 86.13 |
| markdown gen/color/rebeccapurple | blood | 20 | 6.165 / 4.407 / 9.467 | 0.003322 / 0.002086 / 0.006172 | 44.35 / 44.35 / 44.35 | 142.1 / 142.1 / 142.1 | 36.54 / 36.05 / 36.82 |
| markdown gen/color/rebeccapurple | chrome | 20 | 191.1 / 166.2 / 224.1 | 0.6659 / 0.5566 / 0.7475 | 465.5 / 462 / 467.7 | 1295 / 1287 / 1296 | 256.1 / 252.6 / 257.6 |
| markdown gen/color/rebeccapurple | shell | 20 | 69.03 / 51.69 / 81.85 | 0.1354 / 0.09857 / 0.1605 | 206.5 / 200.6 / 206.8 | 608.6 / 600.7 / 609.4 | 85.16 / 84.91 / 85.37 |

## Blood diagnostics only (not gated) · µs

| Page | Stage | n | Median / p10 / p90 |
|---|---|---:|---:|
| blank | page setup | 20 | 575 / 452.8 / 1045 |
| blank | first byte | 20 | 4522 / 3729 / 7748 |
| blank | event wait | 20 | 1 / 0 / 69.4 |
| blank | parse | 20 | 53 / 46.5 / 108.6 |
| blank | style | 20 | 115.5 / 87.6 / 130 |
| blank | layout | 20 | 134 / 115.1 / 196.5 |
| blank | font files | 20 | 329.5 / 258.5 / 540.6 |
| blank | image map | 20 | 0 / 0 / 5 |
| blank | paint | 20 | 627 / 502.3 / 882.3 |
| blank | encode | 20 | 2992 / 2594 / 4410 |
| blank | total | 20 | 13450 / 11380 / 17390 |
| blank | cli setup | 20 | 258.5 / 201.5 / 439.7 |
| blank | CLI wall (incl. timings JSON) | 20 | 21060 / 16240 / 25390 |
| small | page setup | 20 | 384.5 / 309.8 / 463.2 |
| small | first byte | 20 | 2787 / 2487 / 3311 |
| small | event wait | 20 | 0 / 0 / 0.1 |
| small | parse | 20 | 44.5 / 37 / 69.8 |
| small | style | 20 | 77 / 60.6 / 110.1 |
| small | layout | 20 | 199.5 / 177.3 / 225.7 |
| small | font files | 20 | 404.5 / 338.2 / 435 |
| small | image map | 20 | 0 / 0 / 2.1 |
| small | paint | 20 | 787 / 705.3 / 838.5 |
| small | encode | 20 | 2446 / 2212 / 2862 |
| small | total | 20 | 7850 / 7288 / 8670 |
| small | cli setup | 20 | 174 / 154.5 / 211.3 |
| small | CLI wall (incl. timings JSON) | 20 | 11780 / 10870 / 13070 |
| gen/background/gradient-1-auto | page setup | 20 | 484 / 407.4 / 616 |
| gen/background/gradient-1-auto | first byte | 20 | 4165 / 3289 / 6145 |
| gen/background/gradient-1-auto | event wait | 20 | 1 / 0 / 3.5 |
| gen/background/gradient-1-auto | parse | 20 | 59 / 47 / 69.3 |
| gen/background/gradient-1-auto | css parse | 20 | 51 / 43.8 / 69.4 |
| gen/background/gradient-1-auto | style | 20 | 146.5 / 117 / 190.5 |
| gen/background/gradient-1-auto | layout | 20 | 245 / 207.4 / 300.2 |
| gen/background/gradient-1-auto | font files | 20 | 499 / 404.3 / 792.4 |
| gen/background/gradient-1-auto | image map | 20 | 0 / 0 / 3.2 |
| gen/background/gradient-1-auto | paint | 20 | 1073 / 908.6 / 1291 |
| gen/background/gradient-1-auto | encode | 20 | 5012 / 4415 / 5688 |
| gen/background/gradient-1-auto | total | 20 | 13750 / 11940 / 15100 |
| gen/background/gradient-1-auto | cli setup | 20 | 241.5 / 187.2 / 312.1 |
| gen/background/gradient-1-auto | CLI wall (incl. timings JSON) | 20 | 21480 / 19360 / 24500 |
| gen/color/rebeccapurple | page setup | 20 | 482 / 343.7 / 834.9 |
| gen/color/rebeccapurple | first byte | 20 | 4550 / 4110 / 5952 |
| gen/color/rebeccapurple | event wait | 20 | 1 / 0 / 43.5 |
| gen/color/rebeccapurple | parse | 20 | 71 / 50.6 / 122.6 |
| gen/color/rebeccapurple | css parse | 20 | 58 / 42.4 / 150.3 |
| gen/color/rebeccapurple | style | 20 | 199 / 145.5 / 263 |
| gen/color/rebeccapurple | layout | 20 | 309.5 / 270.6 / 365.9 |
| gen/color/rebeccapurple | font files | 20 | 584 / 444.7 / 853 |
| gen/color/rebeccapurple | image map | 20 | 0.5 / 0 / 4.1 |
| gen/color/rebeccapurple | paint | 20 | 745 / 649.1 / 919.8 |
| gen/color/rebeccapurple | encode | 20 | 2520 / 2051 / 3245 |
| gen/color/rebeccapurple | total | 20 | 11640 / 9605 / 15510 |
| gen/color/rebeccapurple | cli setup | 20 | 286 / 235.3 / 568.7 |
| gen/color/rebeccapurple | CLI wall (incl. timings JSON) | 20 | 21860 / 18300 / 27080 |
| gen/form/input-text | page setup | 20 | 482 / 414.1 / 627.6 |
| gen/form/input-text | first byte | 20 | 4118 / 3515 / 5669 |
| gen/form/input-text | event wait | 20 | 1 / 0 / 6.1 |
| gen/form/input-text | parse | 20 | 70 / 49.9 / 99.2 |
| gen/form/input-text | css parse | 20 | 34.5 / 25 / 60 |
| gen/form/input-text | style | 20 | 222 / 169.7 / 312.4 |
| gen/form/input-text | layout | 20 | 295.5 / 242.1 / 392.5 |
| gen/form/input-text | font files | 20 | 592.5 / 487.5 / 741.7 |
| gen/form/input-text | image map | 20 | 1 / 0 / 5.1 |
| gen/form/input-text | paint | 20 | 883 / 727 / 1062 |
| gen/form/input-text | encode | 20 | 1991 / 1618 / 2589 |
| gen/form/input-text | total | 20 | 10420 / 8903 / 12330 |
| gen/form/input-text | cli setup | 20 | 233.5 / 176.6 / 271.7 |
| gen/form/input-text | CLI wall (incl. timings JSON) | 20 | 17220 / 14660 / 19560 |
| gen/svg/shapes | page setup | 20 | 469.5 / 371.8 / 661.4 |
| gen/svg/shapes | first byte | 20 | 4170 / 3529 / 6394 |
| gen/svg/shapes | event wait | 20 | 1 / 0 / 42.2 |
| gen/svg/shapes | parse | 20 | 150.5 / 111.9 / 181.5 |
| gen/svg/shapes | css parse | 20 | 41.5 / 27 / 65.3 |
| gen/svg/shapes | style | 20 | 153.5 / 123.9 / 256.8 |
| gen/svg/shapes | layout | 20 | 283 / 219.6 / 350 |
| gen/svg/shapes | font files | 20 | 575.5 / 426.1 / 792 |
| gen/svg/shapes | image map | 20 | 0 / 0 / 1 |
| gen/svg/shapes | paint | 20 | 943 / 827.6 / 1076 |
| gen/svg/shapes | encode | 20 | 3719 / 2920 / 4708 |
| gen/svg/shapes | total | 20 | 13690 / 10400 / 15360 |
| gen/svg/shapes | cli setup | 20 | 249 / 210 / 312.6 |
| gen/svg/shapes | CLI wall (incl. timings JSON) | 20 | 19740 / 16330 / 23690 |
