# Exploratory live public-site text-match comparison

Generated from compact JSONL results; raw HTML and stderr are not retained.

> **Historical-data qualification:** these results were collected with the pre-v3 runner, before it excluded zero-exit Blood readiness timeouts, preserved non-ASCII text, and consistently detected challenges. They are exploratory text-match evidence only. They make **no claim of load completion**, equivalent content, hydration completion, or JS-engine speed.

| Cohort | Unique rows | Historical strict text matches | Blood W/L/T | Blood median / p95 | Chrome median / p95 |
|---|---:|---:|---:|---:|---:|
| Main | 1200 | 618 | 562/56/0 | 1834 / 11439 ms | 4465 / 10952 ms |
| React list | 56 | 44 | 43/1/0 | 1554 / 5692 ms | 5188 / 9335 ms |
| React marker | 185 | 149 | 132/17/0 | 2131 / 12154 ms | 5442 / 14303 ms |

## Versioned method

Historical command: `node bench/live/run.mjs --limit=1200 --jobs=6 --timeout=12 --out=out/live-1200-v2.jsonl`; React cohort used `--domains=bench/live/react.txt --jobs=3`. It launched fresh temporary HOME directories and paired engines concurrently. The v3 runner defaults to `out/live-v3.jsonl`, rejects resume files from older schemas, uses `blood-browser html --json --wait-until load --timeout` (the CLI accepts `--timeout` and aliases `--timeout-ms`), and rejects only structured readiness notes that indicate incomplete loading: `gave up waiting for the page to load`, `gave up waiting for images and fonts`, `page did not settle`, or `no time left`.

It also tokenizes Unicode with `Intl.Segmenter`, validates executables, fails on `unzip` failure, and does not retain stderr/error output in result rows. New v3 runs should use distinct output paths; they are not comparable to the historical table.

## Limitations

These are cold process wall times with concurrent paired navigation, not isolated JS execution. Public sites change, rate-limit, geolocate, and serve browser-specific content. `sites.csv` is sanitized historical verification data only.
