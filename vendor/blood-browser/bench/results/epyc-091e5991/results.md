# Provisional public demo · 2026-12-24T08:20:31.812Z

Rows for other browsers were left out.

091e5991be64c622c5bd72d46d98e4acb9ee9c71 · AMD EPYC × 8 · Linux 7.0.0-44-generic

blood-browser 0.1.0 · Google Chrome for Testing 151.0.7922.108 · v24.22.1 · puppeteer-core 25.13.0 · go1.26.0

Demo eabe73fa9cf795cf48d8faaacc849489fd5bbe6e; crawl fixture 2236c4023dea4a00de0951822e9bf21adf672de1. Loopback only. Pool 1. New browser each round.

Median / p10 / p90 of three rounds. Browser cgroup CPU seconds and peak MiB during the complete client command. Automation time is the upstream internal timer; client wall includes driver startup. Invalid rows have no timing.

|Task|Browser|Wait (same for all)|Passed / tried|Time ms|Client wall ms|CPU s|PSS|RSS|cgroup|
|---|---|---|---|---|---|---|---|---|---|
| automation ×3 | blood | load + price & reviews | 2 / 3 | — | — | — | — | — | — |
| automation ×3 | shell | load + price & reviews | 0 / 3 | — | — | — | — | — | — |
| automation ×100 | blood | load + price & reviews | 2 / 3 | — | — | — | — | — | — |
| automation ×100 | shell | load + price & reviews | 2 / 3 | — | — | — | — | — | — |
| crawl ×933 | blood | Navigate + ≥1 link | 3 / 3 | 10407 / 10338 / 10611 | 10407 / 10338 / 10611 | 6.9654 / 6.829 / 7.0261 | 27.975 / 27.916 / 28.023 | 55.227 / 54.783 / 55.277 | 11.43 / 11.27 / 11.711 |
| crawl ×933 | shell | Navigate + ≥1 link | 3 / 3 | 30480 / 30427 / 30523 | 30480 / 30427 / 30523 | 53.572 / 52.423 / 54.386 | 930.92 / 929.6 / 931.38 | 1291.9 / 1289.2 / 1292.3 | 943.85 / 943.56 / 943.95 |
