# Provisional public demo · 2026-12-24T05:39:38.306Z

Rows for other browsers were left out.

3fc9081ebf325710a03fc396e3e778936d205909 · AMD Ryzen 9 9950X 16-Core Processor × 16 · Linux 7.0.0-44-generic

blood-browser 0.1.0 · Google Chrome for Testing 151.0.7922.108 · v24.22.1 · puppeteer-core 25.13.0 · go1.26.0

Demo eabe73fa9cf795cf48d8faaacc849489fd5bbe6e; crawl fixture 2236c4023dea4a00de0951822e9bf21adf672de1. Loopback only. Pool 1. New browser each round.

Median / p10 / p90 of three rounds. Browser cgroup CPU seconds and peak MiB during the complete client command. Automation time is the upstream internal timer; client wall includes driver startup. Invalid rows have no timing.

|Task|Browser|Wait (same for all)|Passed / tried|Time ms|Client wall ms|CPU s|PSS|RSS|cgroup|
|---|---|---|---|---|---|---|---|---|---|
| automation ×3 | blood | load + price & reviews | 1 / 3 | — | — | — | — | — | — |
| automation ×3 | shell | load + price & reviews | 0 / 3 | — | — | — | — | — | — |
| automation ×100 | blood | load + price & reviews | 0 / 3 | — | — | — | — | — | — |
| automation ×100 | shell | load + price & reviews | 0 / 3 | — | — | — | — | — | — |
| crawl ×933 | blood | Navigate + ≥1 link | 1 / 3 | — | — | — | — | — | — |
| crawl ×933 | shell | Navigate + ≥1 link | 0 / 3 | — | — | — | — | — | — |
