# Provisional public demo · 2026-12-25T13:25:45.065Z

Rows for other browsers were left out.

3e483fa3711b0c33f570e497beadc5a0880c7460 · AMD EPYC × 16 · Linux 7.0.0-44-generic

blood-browser 0.1.1 · Google Chrome for Testing 151.0.7922.108 · v24.22.1 · puppeteer-core 25.13.0 · go1.26.0

Demo eabe73fa9cf795cf48d8faaacc849489fd5bbe6e; crawl fixture 2236c4023dea4a00de0951822e9bf21adf672de1. Loopback only. Pool 1. New browser each round.

Median / p10 / p90 of three rounds. Browser cgroup CPU seconds and peak MiB during the complete client command. Automation time is the upstream internal timer; client wall includes driver startup. Invalid rows have no timing.

|Task|Browser|Wait (same for all)|Passed / tried|Time ms|Client wall ms|CPU s|PSS|RSS|cgroup|
|---|---|---|---|---|---|---|---|---|---|
| automation ×3 | blood | load + price & reviews | 3 / 3 | 56 / 51.2 / 68.8 | 184.29 / 176.28 / 203.5 | 0.034732 / 0.029818 / 0.036178 | 30.231 / 30.099 / 30.29 | 40.582 / 40.354 / 40.66 | 14.965 / 14.877 / 15.002 |
| automation ×3 | shell | load + price & reviews | 3 / 3 | 248 / 218.4 / 529.6 | 377.06 / 344.41 / 978.13 | 0.54377 / 0.47268 / 1.3758 | 256.5 / 255.34 / 257.72 | 630.71 / 621.5 / 632.94 | 110.3 / 109.66 / 110.82 |
| automation ×100 | blood | load + price & reviews | 3 / 3 | 611 / 563.8 / 629.4 | 723.56 / 681.22 / 741.88 | 0.55585 / 0.52861 / 0.59648 | 31.372 / 31.318 / 31.589 | 41.801 / 41.77 / 42.179 | 17.059 / 16.955 / 17.155 |
| automation ×100 | shell | load + price & reviews | 0 / 3 | — | — | — | — | — | — |
| crawl ×933 | blood | Navigate + ≥1 link | 3 / 3 | 5086.8 / 4800.8 / 5822.9 | 5086.8 / 4800.8 / 5822.9 | 1.5645 / 1.3637 / 1.9403 | 27.88 / 27.767 / 28.011 | 38.25 / 37.806 / 38.278 | 12.949 / 12.734 / 13.409 |
| crawl ×933 | shell | Navigate + ≥1 link | 3 / 3 | 21150 / 18798 / 21573 | 21150 / 18798 / 21573 | 30.765 / 26.335 / 32.49 | 966.49 / 964.89 / 971.95 | 1353.6 / 1344.7 / 1354 | 831.84 / 830.36 / 833.07 |
