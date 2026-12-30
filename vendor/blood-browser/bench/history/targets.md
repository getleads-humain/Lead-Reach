# EPYC target history · provisional

One dedicated 8-vCPU, 16 GiB Linux guest. Blood against chrome-headless-shell on the public demo. Paired, checked outputs only. Spreads: median / p10 / p90. The JSONL also records max, unpaired failures and steal checks. A dash is not zero.

PSS is sampled across the browser tree. No sample proves a universal bound. Do not treat marginal differences between revisions as speedups.

## 091e5991 · 2026-12-24

[Public evidence](../results/epyc-091e5991/raw.jsonl) · [public spreads](../results/epyc-091e5991/results.md).

Public CDP demo. CPU is seconds for the entire trial. Ratios compare medians (headless Chrome ÷ Blood).

| Task | Wait (both browsers) | Browser | Accepted / tried | ms | CPU s | Peak PSS MiB |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| First 3 | load + price & reviews | Blood | 2 / 3 | — | — | — |
| First 3 | load + price & reviews | headless Chrome | 0 / 3 | — | — | — |
| 100 runs | load + price & reviews | Blood | 2 / 3 | — | — | — |
| 100 runs | load + price & reviews | headless Chrome | 2 / 3 | — | — | — |
| 933 URLs | Navigate + link | Blood | 3 / 3 | 10410 / 10340 / 10610 | 6.965 / 6.829 / 7.026 | 27.97 / 27.92 / 28.02 |
| 933 URLs | Navigate + link | headless Chrome | 3 / 3 | 30480 / 30430 / 30520 | 53.57 / 52.42 / 54.39 | 930.9 / 929.6 / 931.4 |

| Task | Time × | PSS × |
| --- | ---: | ---: |
| First 3 | — | — |
| 100 runs | — | — |
| 933 URLs | 2.929 | 33.28 |

## 1912de3e · 2026-12-24

[Public evidence](../results/epyc-1912de3e/raw.jsonl) · [public spreads](../results/epyc-1912de3e/results.md).

Public CDP demo. CPU is seconds for the entire trial. Ratios compare medians (headless Chrome ÷ Blood).

| Task | Wait (both browsers) | Browser | Accepted / tried | ms | CPU s | Peak PSS MiB |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| First 3 | load + price & reviews | Blood | 3 / 3 | 144 / 137.6 / 149.6 | 0.1409 / 0.1243 / 0.141 | 29.62 / 29.43 / 29.66 |
| First 3 | load + price & reviews | headless Chrome | 3 / 3 | 416 / 397.6 / 443.2 | 0.9269 / 0.8598 / 1.129 | 226.8 / 225.7 / 227.3 |
| 100 runs | load + price & reviews | Blood | 3 / 3 | 3540 / 3126 / 3843 | 4.205 / 3.682 / 4.526 | 29.84 / 29.81 / 29.88 |
| 100 runs | load + price & reviews | headless Chrome | 3 / 3 | 11190 / 10940 / 11750 | 25.42 / 24.87 / 27.07 | 232.1 / 231.8 / 233.2 |
| 933 URLs | Navigate + link | Blood | 3 / 3 | 10680 / 10570 / 10960 | 7.286 / 7.057 / 7.35 | 28.37 / 28.3 / 28.38 |
| 933 URLs | Navigate + link | headless Chrome | 3 / 3 | 32460 / 31550 / 32980 | 55.63 / 52.92 / 56.4 | 937 / 936.4 / 938.4 |

| Task | Time × | PSS × |
| --- | ---: | ---: |
| First 3 | 2.889 | 7.659 |
| 100 runs | 3.162 | 7.78 |
| 933 URLs | 3.04 | 33.03 |
