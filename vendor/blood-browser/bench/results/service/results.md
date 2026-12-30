# Provisional service only · 2026-12-24T03:10:31.112Z

82893048b75f957d2c57aabebe37244c04dc6fef · AMD Ryzen 9 9950X 16-Core Processor × 8 · Linux 7.0.0-44-generic

blood: blood-browser 0.1.0 · chrome: Google Chrome 151.0.7922.108 stable · shell: Google Chrome for Testing 151.0.7922.108 · node: v24.22.1 · compiler: blood 0.0.21 (#ecd70744, store vintage #84dcf744)

**Contended or unknown VM steal: discard for comparisons.**
Initial load: 3.26, 3.99, 3.68. During measurement: 33.0% steal.

36 of 40 corpus pages excluded (see gates.json); startup and service controls are separate.
- gen/background/gradient-1-auto: screenshot only; Markdown excluded (no words: blood, chrome, shell)
- gen/form/input-text: screenshot only; Markdown excluded (no words: blood, chrome, shell)
- gen/svg/shapes: screenshot only; Markdown excluded (no words: blood, chrome, shell)
- gen/text/font-liberation-sans-16: lab mismatch: visual, rects
- gen/site-article/1-en-1440: lab mismatch: visual, text, rects
- gen/script/create-elements: lab mismatch: text
- gen/box/border-solid-5: lab mismatch: visual, text
- gen/position/fixed-0: lab mismatch: visual, text
- gen/flex/justify-flex-start-row: lab mismatch: text
- gen/grid/columns-1fr-1fr-1fr-n11: lab mismatch: text
- gen/effects/transform-0-center: lab mismatch: rects
- gen/table/collapse-auto-auto: lab mismatch: visual, text, rects
- gen/i18n/en-article: lab mismatch: visual, text, rects
- gen/encoding/windows-1252: lab mismatch: text
- gen/image/format-photo1-jpg: lab mismatch: rects
- gen/selector/p-first-child: lab mismatch: visual, text
- gen/cascade/rules-0: lab mismatch: visual, text
- gen/broken/case-1-p-a-div-b-p-c-div: lab mismatch: text
- gen/quirks/layout-none: lab mismatch: visual, text, rects
- gen/site-news/1-ja-390: lab mismatch: visual, text, rects
- gen/site-docs/0-ar-390: lab mismatch: visual, text, rects
- gen/site-shop/1-zh-390: lab mismatch: visual, text, rects
- gen/site-dashboard/2-en-768: lab mismatch: visual, text, rects
- gen/site-gallery/0-en-1280: lab mismatch: text, rects
- gen/site-login/1-en-1440: lab mismatch: text
- gen/site-chat/0-en-1280: lab mismatch: visual, text, rects
- gen/script/events: lab mismatch: text
- gen/script/fetch-json: lab mismatch: text, rects
- gen/script/modules: lab mismatch: text
- gen/script/geometry: lab mismatch: text
- gen/huge/paragraphs-1000: lab mismatch: visual, text
- gen/huge/table-3000: lab mismatch: visual, text
- gen/huge/grid-10000: lab mismatch: visual, text
- apps/react/latest: lab mismatch: visual, text, rects
- apps/vue/latest: lab mismatch: visual, text, rects
- apps/svelte/latest: lab mismatch: visual, text, rects
- apps/angular/latest: lab mismatch: visual, text, rects
- apps/next/latest: lab mismatch: visual, text
- apps/nuxt/latest: lab mismatch: visual, text, rects

Median / p10 / p90. Peaks in MiB. Rows marked pps show pages/s, others ms.
Warm Markdown: Blood built-in vs injected Turndown 7.2.0.

| Cell | Engine | n | ms or pages/s | CPU s/page | PSS | RSS | cgroup |
|---|---|---:|---:|---:|---:|---:|---:|
| pps corpus screenshot ×1 | blood | 20 | 53.05 / 37 / 121.1 | 0.01211 / 0.005277 / 0.01942 | 62.86 / 60.32 / 64.27 | 182.3 / 179.7 / 183.6 | 52.16 / 49.67 / 53.45 |
| pps corpus screenshot ×2 | blood | 20 | 73.29 / 46.98 / 93 | 0.01647 / 0.01315 / 0.02105 | 63.13 / 60.53 / 65.2 | 182.6 / 180 / 184.6 | 52.51 / 49.83 / 54.93 |
| pps corpus screenshot ×4 | blood | 20 | 135.2 / 90.22 / 207.7 | 0.01381 / 0.01001 / 0.02003 | 59.58 / 56.48 / 63.77 | 179.7 / 177 / 183.2 | 49.58 / 47.76 / 54.24 |
| pps corpus screenshot ×8 | blood | 20 | 176.5 / 119.2 / 236.6 | 0.01156 / 0.009341 / 0.01728 | 64.63 / 63.17 / 66.09 | 185.3 / 183.9 / 186.8 | 54.9 / 52.71 / 57.13 |
| pps corpus screenshot ×16 | blood | 20 | 195.7 / 152.2 / 359.3 | 0.01065 / 0.008103 / 0.01417 | 64.79 / 61.42 / 66.77 | 185.4 / 182.1 / 187.4 | 55.84 / 53.04 / 57.89 |
| pps corpus screenshot ×32 | blood | 20 | 118.6 / 95.2 / 221 | 0.01764 / 0.01153 / 0.02086 | 66.39 / 64.21 / 67.5 | 187.1 / 184.8 / 188.2 | 57.32 / 55.98 / 58.65 |
| pps corpus markdown ×1 | blood | 20 | 83.01 / 71.07 / 143.2 | 0.007485 / 0.004629 / 0.009202 | 54.68 / 54.58 / 54.75 | 175.1 / 175 / 175.2 | 45.22 / 45.14 / 45.55 |
| pps corpus markdown ×2 | blood | 20 | 121.3 / 88.12 / 174.8 | 0.006556 / 0.004827 / 0.008232 | 50.8 / 45.03 / 50.89 | 171.2 / 164.4 / 171.3 | 41.74 / 35.59 / 42.06 |
| pps corpus markdown ×4 | blood | 20 | 123 / 102.3 / 153.2 | 0.006333 / 0.004958 / 0.007857 | 36.04 / 35.69 / 36.36 | 154.4 / 154.1 / 154.8 | 26.97 / 26.8 / 27.35 |
| pps corpus markdown ×8 | blood | 20 | 190.2 / 96.84 / 317.3 | 0.005916 / 0.00384 / 0.01044 | 27.95 / 27.2 / 28.18 | 146 / 144.9 / 146.2 | 18.66 / 17.68 / 19.12 |
| pps corpus markdown ×16 | blood | 20 | 198 / 118.3 / 290.2 | 0.005514 / 0.004198 / 0.008567 | 28.15 / 27.57 / 28.42 | 145.9 / 145.3 / 146.1 | 19.09 / 18.41 / 19.53 |
| pps corpus markdown ×32 | blood | 20 | 148.7 / 110.7 / 269.2 | 0.006878 / 0.0047 / 0.009534 | 28.68 / 27.87 / 28.95 | 145.7 / 144.7 / 146.4 | 19.64 / 19 / 20.02 |
