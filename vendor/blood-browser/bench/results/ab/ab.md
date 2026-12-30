# Provisional paired Blood diagnostics (not browser comparisons)

Steal: 21.4% — contended; do not use for speed claims.

Median / p10 / p90 in ms. CLI wall includes --timings JSON to disk. 20 pairs; exact decoded RGBA required.

| Page | Variant | Wall | Render | First byte | Encode | PNG bytes |
|---|---|---:|---:|---:|---:|---:|
| small | candidate | 43.46 / 33.46 / 54.89 | 20.93 / 12.90 / 27.95 | 7.88 / 4.44 / 10.62 | 1.79 / 1.15 / 3.57 | 12537 |
| small | sync | 59.28 / 44.24 / 79.57 | 26.53 / 18.88 / 41.31 | 8.23 / 5.71 / 18.99 | 6.10 / 4.36 / 9.83 | 8435 |
| small | base | 53.51 / 36.72 / 67.39 | 27.32 / 19.61 / 36.08 | 8.90 / 5.70 / 15.30 | 5.11 / 3.89 / 8.70 | 8435 |
| gen/text/font-liberation-sans-16 | candidate | 52.11 / 38.54 / 71.55 | 27.49 / 18.89 / 36.35 | 6.98 / 5.37 / 15.00 | 2.46 / 1.90 / 3.47 | 88605 |
| gen/text/font-liberation-sans-16 | base | 61.35 / 49.43 / 82.24 | 36.29 / 28.41 / 53.84 | 9.92 / 6.10 / 15.08 | 7.02 / 6.16 / 9.78 | 74685 |
| gen/site-article/1-en-1440 | candidate | 94.13 / 64.00 / 108.03 | 66.18 / 43.56 / 86.06 | 13.20 / 5.82 / 28.90 | 7.08 / 4.10 / 8.94 | 207624 |
| gen/site-article/1-en-1440 | base | 86.72 / 72.75 / 119.71 | 61.93 / 48.04 / 86.85 | 13.63 / 6.50 / 21.32 | 14.82 / 12.75 / 17.40 | 175053 |
| gen/image/format-photo1-jpg | candidate | 66.23 / 51.88 / 81.04 | 42.65 / 32.39 / 57.98 | 8.86 / 4.40 / 24.31 | 2.77 / 2.55 / 3.82 | 154222 |
| gen/image/format-photo1-jpg | base | 63.42 / 54.58 / 91.84 | 41.46 / 37.59 / 70.68 | 8.80 / 5.46 / 15.69 | 6.30 / 5.66 / 10.59 | 43419 |
| gen/site-dashboard/2-en-768 | candidate | 49.59 / 41.40 / 66.68 | 28.01 / 23.73 / 35.99 | 7.00 / 4.41 / 11.19 | 2.78 / 1.83 / 4.07 | 69837 |
| gen/site-dashboard/2-en-768 | base | 54.99 / 48.77 / 69.16 | 33.89 / 30.97 / 47.38 | 9.72 / 6.18 / 14.32 | 8.31 / 7.67 / 11.77 | 49294 |
