# Conformance

Results for Blood Browser pinned at `29e1a69bab36f8d6fffadf4e03865dceb7f3dcb5`
(main after #113), measured on 26 December 2026 on Linux x86-64. These are
pass rates for specific test selections, not a feature-support score. Don't
combine them across suites. No upstream assertions or expectations were changed.

## Language and web platform

| Suite | Passed / run | Rate |
|---|---:|---:|
| WPT testharness.js files | 15,399 / 21,686 | 71.01% |
| WPT reftests | 18,239 / 27,375 | 66.63% |
| WPT crash tests | 1,682 / 1,682 | 100.00% |
| test262, every variant | 103,338 / 103,970 | 99.39% |

web-platform-tests pinned at `38815ba225aac5315b7a87d3f9e300f48053e2e7`,
using its own manifest and server (wptserve). All 50,743 selected (kind, ID)
pairs count once, including errors and timeouts. Within the directories in
[wpt.json](../tests/lab/wpt.json), the runner excluded 1,569 testdriver cases,
2,725 tentative cases, 434 configured skips and 202 that need HTTP/3.

- A harness file needs an OK report and at least one subtest, all passing.
  When 245 files exhausted their script time, the stock runner automatically
  reran them once at lower concurrency. Only the second result counts
  (244 passes, one error).
- Reftests compare two renders by Blood Browser, not screenshots against Chrome.
  The runner flagged 138 passes as blank. Ten reference loads returned HTTP 404:
  seven `about:blank` references treated as paths and three files outside the
  sparse checkout. These count as errors, not necessarily browser defects.
- A crash test passes if the browser produces a picture.

test262 pinned at `3bdf15a6e251c469fea90cc613486b84272785a7`: all six trees,
54,111 test files, no skipped variants. Strict and non-strict modes count
separately. The 632 failures include two timeouts. The largest remaining groups
are built-ins/Atomics (238), intl402/Temporal (176) and built-ins/Temporal (112).

## Browser control

Each suite ran against Blood Browser and Google Chrome for Testing
151.0.7922.108 on the same machine. The denominator is the set of upstream
test IDs Chrome passed. The numerator counts those IDs that Blood also passed.
A Blood skip, failure or timeout on a Chrome pass is a miss. Both Puppeteer
BiDi rows share one Chrome control. The controls are fresh, so denominators
can differ from earlier reports.

| Suite | Both / Chrome | % |
|---|---:|---:|
| Playwright page, launch | 2620/2626 | 99.77 |
| Playwright page, over CDP | 2611/2617 | 99.77 |
| Playwright library, launch | 2589/2632 | 98.37 |
| Playwright library, over CDP | 2529/2609 | 96.93 |
| Playwright for Python, sync | 3824/3863 | 98.99 |
| Playwright for Python, async | 3934/3975 | 98.97 |
| Puppeteer, over CDP | 1590/1626 | 97.79 |
| Puppeteer, over our BiDi | 1280/1419 | 90.20 |
| Puppeteer, BiDi through Chromium's mapper | 1333/1419 | 93.94 |
| Selenium | 727/746 | 97.45 |
| Selenium, BiDi | 885/905 | 97.79 |
| WPT WebDriver classic | 3582/3650 | 98.14 |
| WPT WebDriver BiDi | 5909/5936 | 99.55 |
| WPT WebDriver interop | 24/24 | 100.00 |
| chromedp | 112/120 | 93.33 |

The system Chrome launcher was BetterChromium. We discarded partial runs
using it or ordinary Chrome. We also discarded both initial Playwright Python
runs (sync complete, async partial) because subprocess imports were broken.
Affected suites started over with fresh controls and outputs.
No individual failures were retried to improve a score.

When pytest exited early, including two Chrome watchdog stops in WebDriver
BiDi, the runner continued only unstarted IDs. Earlier failures still count.
Selenium classic collects BiDi cases even without requesting a WebSocket URL;
both modes include Firefox-specific tests and an offline driver lookup.

Playwright library launch case CD-057 failed on both sides before CDP
attachment. Its helper looked for a bundled executable rather than the
configured browser. Neither child launch was confirmed. This case is outside
the Chrome denominator and says nothing about prerender support.

Puppeteer hook failures can block tests before their bodies start. These IDs
stay in the inventory as non-passes. Some Chrome controls overlapped the
build, so contention could have affected timeouts.

[Per-test results](../tests/suites/history/29e1a69b.json) include both pass
masks, outcome counts and timings. Bit 0 corresponds to the first upstream ID
in Python sort order. Count set bits in Chrome’s `referenceMask` for the
denominator, and in its bitwise AND with Blood’s `passMask` for the numerator.
Times sum across shards. `newControl` means the control signature changed
since the previous snapshot, so `lost: 0` is not a regression comparison.

## Reproduce

Use a fresh checkout of the revision above on a disposable machine without
credentials. These are third-party test programs. We used Ubuntu 24.04,
Clang/LLD 18, Blood 0.0.21, Node 24.22.1 and Python 3.12.3.
Run `./install.sh build`, then export `PATH="$HOME/.blood/bin:$PATH"` and
`BIN="$HOME/.local/bin/blood-browser"`.

- **WPT**: Run `tests/lab/setup.sh` for fonts, then `tests/run wpt --list`.
  Run `tests/run wpt --bin "$BIN" --jobs 4 --harness-jobs 30 --shard I/3`
  concurrently for I = 1, 2, 3 with distinct `--out` directories.
  The [lab](../tests/lab/README.md#wpt) selection manifest SHA-256 was
  `4f942c8379439861d5db5b09f9d9f8f49353c81d6e5320ddc42d0234044beea4`.
- **test262**: Prebuild with `blood build jsprobe.main -o "$PWD/out/jsprobe"`
  (create `out/` first), then run `tests/test262/full.sh OUT_DIR` with a
  fresh directory. Inspect `combined.json` even on exit 1.
- **Browser control**: Export `CHROME` to the absolute path of `chrome-linux64/chrome`
  from the [official Linux x64 archive](https://storage.googleapis.com/chrome-for-testing-public/151.0.7922.108/linux64/chrome-linux64.zip).
  Verify the executable SHA-256 against `chromeSha256` in the history file.
  See [setup](../tests/suites/README.md), [pins](../tests/suites/pins) and
  [shard counts and timeouts](../tests/suites/matrix.py). Use a fresh cache of
  controls. ChromeDriver was also 151.0.7922.108. WebDriver uses the separate
  WPT pin in `tests/suites/pins`.

Use an X display for the Playwright inspector tests.
For `library-cdp`, the Chrome and Blood phases ran separately. Before each
phase, the two Chromium 1260 paths under the Playwright cache’s `control-tools`
directory (Chrome and headless shell) were symlinks to that phase’s binary.

For Playwright Python, export `PYTHONSAFEPATH=1` on both sides so a child
process won't load the unbuilt source tree instead of the wheel. With
`py="${CONTROL_CACHE:-$HOME/.cache/control}/py-516c7108"`, export
`PYTHONPATH="$PWD/tests/suites"` for async and
`PYTHONPATH="$PWD/tests/suites:$py/.venv/lib/python3.12/site-packages:$py"`
for sync (spawned tests also need the upstream test modules).

For each client suite and 1-based shard, use the corresponding `PLAN` values
from `matrix.py`, three Playwright JS workers (four otherwise) and a fresh
output directory:

```sh
tests/suites/run "$suite" --browser "$BIN" --revision "$(git rev-parse HEAD)" \
  --timeout "$seconds" --shard "$i/$n" --workers "$workers" --out "$out/$suite-$i"
```

For separate phases (including `library-cdp`), first use `--browser chrome`
with its own output directory, then add `--reference` pointing to that
shard’s Chrome `results.json` when running Blood. Switch the SDK symlinks
between phases, never during a run.
For `puppeteer-native`, add `--reference "$out/puppeteer-bidi-$i/results.json"`.
Combine multi-shard runs with `tests/suites/run "$suite" --report` followed
by all paired `results.json` paths in shard order. Keep the original result
for a single shard.

To rebuild the client evidence, call [history.summarize](../tests/suites/history.py)
with the suite key, combined result and that suite’s previous
[baseline](../tests/suites/history/e4b938dd.json). For both masks use the same
`ids = sorted(data["chrome"]["tests"])`; `idDigest` is `history.digest(ids)`.
Set bit `i` of `referenceMask` if and only if Chrome passed `ids[i]`.
