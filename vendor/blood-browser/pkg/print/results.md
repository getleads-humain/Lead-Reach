# PDF comparison — 75f9311, Linux release, Chrome 151.0.7922.108

Commands and score definitions: [README](README.md#reproduce). The test ran against the generated lab corpus, not live sites. CLI time and bytes per output sheet are the document totals divided by its page count. Poppler rasterization, validation and comparison are outside the timed interval.

All 60 documents passed qpdf, pdftoppm and pdftotext. 96 Blood sheets, 94 Chrome sheets; 58/60 page counts matched. 14749 bytes and 17.53 ms per Blood sheet overall. Mean document visual agreement 94.50%, text similarity 94.54%. At the 99% threshold: 16/60 visual, 46/60 text, 14/60 both.

In the 500-case worker run, 402 jobs returned PDF, 98 returned BadJob (paper or layout limits), no worker traps or timeouts. This is not a guarantee against arbitrary input.

| Document | Blood pages | Chrome pages | B/page | ms/page | Visual % | Text % |
|---|---:|---:|---:|---:|---:|---:|
| gen/text/weight-100 | 1 | 1 | 14890 | 16.36 | 98.35 | 100.00 |
| gen/text/decoration-line-through-dotted | 1 | 1 | 14633 | 18.66 | 98.75 | 100.00 |
| gen/box/border-outset-5 | 1 | 1 | 6059 | 19.73 | 98.68 | 100.00 |
| gen/box/size-0-min-width-300px-width-100px | 1 | 1 | 5706 | 20.08 | 99.45 | 100.00 |
| gen/position/float-right-8-clear-none | 1 | 1 | 11200 | 27.26 | 96.69 | 100.00 |
| gen/position/sticky-2 | 1 | 1 | 8741 | 23.85 | 97.38 | 100.00 |
| gen/flex/justify-space-around-row-reverse | 1 | 1 | 4553 | 20.71 | 99.78 | 100.00 |
| gen/flex/flex-0-1-300px | 1 | 1 | 6323 | 26.37 | 99.39 | 95.31 |
| gen/grid/columns-auto-auto-auto-n5 | 1 | 1 | 4909 | 26.51 | 99.80 | 100.00 |
| gen/grid/case-9 | 1 | 1 | 5282 | 22.85 | 99.69 | 100.00 |
| gen/background/gradient-7-60px-40px | 1 | 1 | 19798 | 25.40 | 99.74 | 100.00 |
| gen/background/image-100-30-no-repeat | 1 | 1 | 1539 | 20.14 | 99.41 | 100.00 |
| gen/color/rgba-20-120-200-5 | 1 | 1 | 4127 | 15.52 | 99.79 | 100.00 |
| gen/color/currentcolor | 1 | 1 | 4067 | 14.91 | 99.75 | 100.00 |
| gen/effects/transform-7-0-0 | 1 | 1 | 9083 | 15.82 | 97.81 | 83.64 |
| gen/effects/clip-path-5 | 1 | 1 | 6685 | 22.33 | 99.43 | 94.44 |
| gen/table/separate-auto-300px | 1 | 1 | 10987 | 18.70 | 97.85 | 100.00 |
| gen/table/spans-2 | 1 | 1 | 6661 | 16.08 | 97.69 | 99.23 |
| gen/i18n/vi-article | 1 | 1 | 15024 | 15.92 | 97.17 | 100.00 |
| gen/i18n/hy-article | 1 | 1 | 20452 | 29.19 | 93.02 | 100.00 |
| gen/encoding/shift-jis | 1 | 1 | 6838 | 34.81 | 99.67 | 100.00 |
| gen/encoding/windows-1256 | 1 | 1 | 7196 | 17.65 | 99.83 | 100.00 |
| gen/form/input-datetime-local | 1 | 1 | 5187 | 13.77 | 99.00 | 9.17 |
| gen/form/sign-up-stacked-de | 1 | 1 | 13989 | 21.23 | 88.56 | 92.31 |
| gen/svg/filters | 1 | 1 | 1694 | 16.16 | 98.69 | 100.00 |
| gen/svg/art-11 | 1 | 1 | 1982 | 19.18 | 91.09 | 100.00 |
| gen/image/format-gray-png | 1 | 1 | 10685 | 19.01 | 99.12 | 100.00 |
| gen/image/object-fit-cover-0-0 | 1 | 1 | 7307 | 18.84 | 99.71 | 100.00 |
| gen/selector/p-nth-child-2-of-y | 1 | 1 | 7732 | 19.06 | 98.67 | 100.00 |
| gen/selector/root-p-y | 1 | 1 | 7711 | 16.76 | 98.67 | 100.00 |
| gen/cascade/rules-9 | 1 | 1 | 11299 | 19.81 | 98.69 | 100.00 |
| gen/cascade/values-9 | 1 | 1 | 7692 | 17.98 | 98.67 | 100.00 |
| gen/quirks/heights-and-boxes-html401-loose | 1 | 1 | 8444 | 20.32 | 99.63 | 100.00 |
| gen/quirks/element-4 | 1 | 1 | 5444 | 13.26 | 99.85 | 100.00 |
| gen/site-news/2-th-1280 | 5 | 5 | 21218 | 4.04 | 89.27 | 60.37 |
| gen/site-article/2-he-1280 | 3 | 3 | 20182 | 8.61 | 88.84 | 99.04 |
| gen/site-docs/2-en-1440 | 2 | 2 | 19000 | 13.67 | 92.83 | 100.00 |
| gen/site-shop/2-fr-1280 | 3 | 3 | 38269 | 14.78 | 95.80 | 99.79 |
| gen/site-product/2-ja-1280 | 2 | 2 | 29453 | 67.50 | 96.08 | 100.00 |
| gen/site-dashboard/2-en-768 | 2 | 2 | 12846 | 13.86 | 93.62 | 97.83 |
| gen/site-landing/2-ko-1280 | 3 | 3 | 6049 | 12.04 | 96.47 | 97.93 |
| gen/site-pricing/2-zh-1280 | 2 | 2 | 22196 | 26.76 | 94.99 | 99.37 |
| gen/site-wiki/2-en-768 | 4 | 3 | 17176 | 9.63 | 62.08 | 99.12 |
| gen/site-forum/2-ru-390 | 3 | 3 | 20254 | 12.48 | 92.34 | 99.60 |
| gen/site-search/2-ar-1280 | 2 | 2 | 21952 | 29.69 | 91.74 | 99.78 |
| gen/site-email/2-en-768 | 3 | 3 | 11885 | 9.00 | 89.89 | 100.00 |
| gen/site-profile/2-hi-390 | 2 | 2 | 46862 | 34.30 | 86.28 | 48.13 |
| gen/site-invoice/2-de-1440 | 1 | 1 | 22860 | 22.92 | 94.87 | 100.00 |
| gen/site-gallery/2-th-768 | 3 | 3 | 8762 | 8.54 | 67.61 | 61.09 |
| gen/site-kanban/2-he-390 | 1 | 1 | 26955 | 32.70 | 97.83 | 98.24 |
| gen/site-calendar/2-en-1440 | 1 | 1 | 15395 | 24.00 | 91.37 | 60.96 |
| gen/site-chat/2-fr-1280 | 2 | 1 | 13832 | 12.64 | 46.14 | 80.06 |
| gen/site-login/2-ja-390 | 1 | 1 | 26460 | 75.59 | 96.85 | 100.00 |
| gen/site-resume/2-en-1440 | 1 | 1 | 20854 | 21.24 | 94.57 | 100.00 |
| gen/site-recipe/2-ko-1280 | 2 | 2 | 10412 | 10.83 | 97.88 | 98.02 |
| gen/site-gov/2-zh-1280 | 2 | 2 | 16400 | 17.85 | 96.52 | 100.00 |
| gen/site-changelog/2-en-1440 | 3 | 3 | 12801 | 10.16 | 93.88 | 99.53 |
| gen/site-api/2-ru-1280 | 5 | 5 | 11222 | 5.04 | 94.78 | 100.00 |
| gen/site-jobs/2-ar-1280 | 2 | 2 | 16366 | 17.15 | 89.33 | 100.00 |
| gen/site-notfound/2-en-768 | 2 | 2 | 7634 | 11.33 | 98.81 | 99.36 |
