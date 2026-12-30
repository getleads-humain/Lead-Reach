# Provisional public demo · 2026-12-25T13:25:33.395Z

Rows for other browsers were left out.

3e483fa3711b0c33f570e497beadc5a0880c7460 · AMD EPYC × 8 · Linux 7.0.0-44-generic

blood-browser 0.1.1 · Google Chrome for Testing 151.0.7922.108 · v24.22.1 · puppeteer-core 25.13.0 · go1.26.0

Demo eabe73fa9cf795cf48d8faaacc849489fd5bbe6e; crawl fixture 2236c4023dea4a00de0951822e9bf21adf672de1. Loopback only. Pool 1. New browser each round.

Median / p10 / p90 of three rounds. Browser cgroup CPU seconds and peak MiB during the complete client command. Automation time is the upstream internal timer; client wall includes driver startup. Invalid rows have no timing.

|Task|Browser|Wait (same for all)|Passed / tried|Time ms|Client wall ms|CPU s|PSS|RSS|cgroup|
|---|---|---|---|---|---|---|---|---|---|
| automation ×3 | blood | load + price & reviews | 3 / 3 | 39 / 36.6 / 39 | 124.03 / 123.3 / 127.1 | 0.020583 / 0.019723 / 0.021649 | 30.187 / 29.64 / 30.286 | 40.609 / 40.125 / 40.794 | 13.75 / 13.609 / 13.825 |
| automation ×3 | shell | load + price & reviews | 3 / 3 | 174 / 158 / 483.6 | 271.41 / 244.21 / 730.8 | 0.3692 / 0.30533 / 0.9224 | 260.05 / 257.83 / 260.71 | 636.71 / 621.45 / 636.95 | 196.09 / 196.07 / 197.47 |
| automation ×100 | blood | load + price & reviews | 3 / 3 | 580 / 500 / 676 | 798.33 / 614.38 / 803.39 | 0.49687 / 0.44935 / 0.63788 | 31.483 / 31.296 / 31.812 | 41.707 / 41.691 / 42.163 | 15.676 / 15.666 / 16.073 |
| automation ×100 | shell | load + price & reviews | 3 / 3 | 4424 / 4378.4 / 4466.4 | 4510.3 / 4467.3 / 4551.5 | 9.4617 / 9.3378 / 9.5023 | 264.46 / 262.37 / 265.55 | 638.67 / 633.84 / 639.03 | 201.82 / 201.45 / 202.88 |
| crawl ×933 | blood | Navigate + ≥1 link | 3 / 3 | 3769.6 / 3719.2 / 3888.2 | 3769.6 / 3719.2 / 3888.2 | 1.2719 / 1.2058 / 1.3745 | 27.918 / 27.805 / 27.923 | 38.121 / 37.44 / 38.312 | 11.734 / 11.697 / 11.994 |
| crawl ×933 | shell | Navigate + ≥1 link | 3 / 3 | 14487 / 14033 / 14895 | 14487 / 14033 / 14895 | 21.176 / 20.606 / 22.336 | 964.38 / 963.36 / 971.32 | 1359.2 / 1359.1 / 1361 | 911.44 / 910.53 / 913.35 |
