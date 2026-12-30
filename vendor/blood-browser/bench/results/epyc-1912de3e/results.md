# Provisional public demo · 2026-12-24T08:05:36.557Z

Rows for other browsers were left out.

1912de3ef882ececa27d95fd31a8172c224f6b5e · AMD EPYC × 8 · Linux 7.0.0-44-generic

blood-browser 0.1.0 · Google Chrome for Testing 151.0.7922.108 · v24.22.1 · puppeteer-core 25.13.0 · go1.26.0

Demo eabe73fa9cf795cf48d8faaacc849489fd5bbe6e; crawl fixture 2236c4023dea4a00de0951822e9bf21adf672de1. Loopback only. Pool 1. New browser each round.

Median / p10 / p90 of three rounds. Browser cgroup CPU seconds and peak MiB during the complete client command. Automation time is the upstream internal timer; client wall includes driver startup. Invalid rows have no timing.

|Task|Browser|Wait (same for all)|Passed / tried|Time ms|Client wall ms|CPU s|PSS|RSS|cgroup|
|---|---|---|---|---|---|---|---|---|---|
| automation ×3 | blood | load + price & reviews | 3 / 3 | 144 / 137.6 / 149.6 | 369.56 / 361.88 / 448.09 | 0.14092 / 0.1243 / 0.141 | 29.619 / 29.426 / 29.659 | 59.262 / 59.212 / 59.562 | 12.375 / 12.103 / 12.556 |
| automation ×3 | shell | load + price & reviews | 3 / 3 | 416 / 397.6 / 443.2 | 651.81 / 625.38 / 665.65 | 0.92686 / 0.85983 / 1.129 | 226.85 / 225.7 / 227.25 | 631.88 / 619.7 / 632.85 | 121.89 / 121.14 / 121.99 |
| automation ×100 | blood | load + price & reviews | 3 / 3 | 3540 / 3126.4 / 3843.2 | 3745.3 / 3334.4 / 4069.7 | 4.2051 / 3.6822 / 4.5263 | 29.837 / 29.812 / 29.878 | 59.949 / 58.624 / 60.09 | 12.945 / 12.78 / 13.295 |
| automation ×100 | shell | load + price & reviews | 3 / 3 | 11193 / 10939 / 11749 | 11398 / 11141 / 11961 | 25.421 / 24.866 / 27.069 | 232.14 / 231.78 / 233.19 | 637.31 / 631.86 / 639.74 | 126.3 / 126.15 / 126.99 |
| crawl ×933 | blood | Navigate + ≥1 link | 3 / 3 | 10677 / 10570 / 10963 | 10677 / 10570 / 10963 | 7.2856 / 7.0568 / 7.3497 | 28.368 / 28.301 / 28.378 | 58.102 / 57.873 / 58.227 | 11.609 / 11.247 / 11.672 |
| crawl ×933 | shell | Navigate + ≥1 link | 3 / 3 | 32462 / 31552 / 32982 | 32462 / 31552 / 32982 | 55.63 / 52.918 / 56.402 | 936.97 / 936.35 / 938.4 | 1347.8 / 1337.6 / 1348.8 | 845.01 / 843.5 / 845.11 |
