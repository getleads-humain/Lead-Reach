# Browser-control conformance

From the repository root on Linux, Node 24, npm, Python 3.11+, curl, tar and
Chrome 151 (`CHROME` overrides google-chrome):

    mkdir -p out
    blood build pkg/app -o out/browser
    tests/suites/run page --grep 'page-evaluate.spec.ts'
    tests/suites/run page-cdp --shard 1/8 --browser out/browser
    tests/suites/run puppeteer --grep '^Evaluation specs' --browser chrome

Default: run Chrome, then the release executable at out/browser or --browser
PATH. Use --browser chrome for just the control. --out DIR defaults to
out/suites/SUITE-I-N; each run replaces that selection. Inspect results.json
(full IDs, errors, ms, file counts), per-side JSONL journals and logs.
Exit 0 clean, 1 failures (including Chrome), 2 collection error, 77 missing
prerequisite/empty shard. --timeout seconds sets the upstream test budget;
an outer inactivity watchdog covers stuck hooks and crashed runtimes.

The first run downloads pinned archives into ~/.cache/control (CONTROL_CACHE),
not this repository. Builds use upstream npm locks. Playwright's own CLI
installs its pinned FFmpeg 1013 video helper in the cache (no bundled
browsers). Delete a cached checkout to rebuild. Use a disposable test VM:
these are third-party test programs. No upstream assertions or expectations are rewritten.

* page / library: Playwright 1.66.1 chromium-page / chromium-library, CRPATH
  (executablePath). Add -cdp to run the browser fixture via connectOverCDP
  to a fresh external process per worker. Explicit launch tests still launch.
  Native 1-based Playwright shards, title regex, 4 workers (--workers).
  Each concurrent command locks a separate fixture port range (up to 64 workers).
* page-bidi / library-bidi: the same tests in upstream's bidi-chromium projects.
  Chrome runs behind Playwright's CDP mapper; our browser is driven at its own
  `serve --webdriver` endpoint (native_pw.cjs), without CDP.
* puppeteer / puppeteer-bidi: 26.3.0, headless Chrome launch; latter uses
  protocol webDriverBiDi (Puppeteer's Chrome mapper over CDP, **not** a test
  of the native WebDriver service). Mocha with upstream hooks, all compiled
  test/**/*.test.js including CDP-specific files, no expectation exclusions.
  Sorted file shards, 1-based round robin. --grep matches Mocha full titles.
* python-sync / python-async: playwright-python 1.66.0 sync and async trees,
  isolated SDK browser paths (see below). Try --grep 'python/' for
  Python-specific tests. selenium / selenium-bidi: Selenium 4.36.0 Python
  Chrome suite (--driver chrome, latter also --bidi). Upstream conftest
  selects driver-specific tests; a local path resolver supplies its Bazel
  runfile directory. Use uv with Python 3.12 and unzip.
* wpt-classic / wpt-bidi / wpt-interop: pytest on webdriver/tests using
  the checkout's client and servers, loopback HTTP/S, h2 and WS/S. Chrome
  resolves the WPT domain set to loopback. Both WebDriver
  runners use downloaded Linux x64 ChromeDriver 151.0.7922.108 for Chrome,
  and PATH **as driver** (--port=N) for Blood. Python selections are regex
  on pytest node IDs, then 1-based striding through collection order.
* chromedp: Go 1.24.5 (or Go with automatic toolchains); CHROMEDP_TEST_RUNNER.
  --grep on top-level Test/Example name, then 1-based round robin. Each gets
  its own test binary invocation and deadline. As in Go, any failed subtest
  fails the parent. Subtest details go to the log, not additional votes.

## Local multi-step smoke

Run `tests/suites/run demo-CLIENT` for playwright, python-sync, python-async,
puppeteer, puppeteer-bidi, puppeteer-native, chromedp, selenium, selenium-js
or selenium-java.
JS/Java Chrome smoke uses Selenium 4.36.0 too (Java requires Maven and JDK
11+). The demo visits two temporary loopback origins. Each flow has a new
browser and a hard wall deadline, independent of the other flows:

* checkout: sign in via form; server issues HttpOnly cookie; search, add
  to cart and submit an order; verify server-confirmed total.
* scroll: reach the end twice, wait for the next batch each time.
* history: navigate via pushState and go back (verify popstate).
* files: multipart upload (server checks name and content), download and
  verify bytes on disk.
* frame: operate inside the second origin's iframe.
* popup: switch to a new tab, check help content, close and return.

Use --grep checkout etc. These scripts are ours; never mix the demo numbers
into a library pass rate.

## Reproducing a build and combining results

Use --revision COMMIT if the tested binary isn't from the current checkout.
The JSON also records SHA-256 of the supplied file. For a table ready to paste:

    tests/suites/run puppeteer --report out/suites/puppeteer-?-4/results.json

This checks the shard set, test IDs, reference version and candidate build,
writes a merged JSON in out/suites/puppeteer-report and prints Markdown.
Seconds in merged reports are sums, **not** elapsed parallel time.

puppeteer-native and demo-puppeteer-native use the same Chrome BiDi reference
as puppeteer-bidi. On Blood, Puppeteer's own launcher starts and ends the
browser, unchanged, and connects to the WebDriver BiDi endpoint it announces
on stderr, as it does for Firefox (`native.mjs`). There is no CDP connection,
so Puppeteer refuses by itself what it only does over CDP. Until 25 December
the launch was replaced by a connection to `serve --webdriver`, and tests of
launching could not pass. Use this to distinguish bugs in the native endpoint
from Chromium mapper incompatibility.

WPT needs unprivileged user and mount namespaces (util-linux unshare, mount,
Debian-style CA bundle path) for Blood. The driver alone sees the WPT hosts
and fixture CA. The host OS's trust store and DNS are never modified.

## Refreshing the measurements

Build a release at the revision being reported. Keep one output directory
per suite, shard and revision so rerunning a slice cannot overwrite an
earlier full comparison. For example, after a merge:

    rev=$(git rev-parse HEAD)
    for suite in page page-cdp library library-cdp; do
        timeout 7200 tests/suites/run "$suite" --browser out/browser \
            --revision "$rev" --out "out/control/$rev/$suite"
    done

Repeat for the other suites above. In particular run both selenium and
selenium-bidi: the classic upstream configuration still collects tests
that require the WebSocket URL it does not request. Use the same time
budgets for both browsers; excessive parallelism creates reference failures.
Never subtract a failure from the denominator based on its diagnosis.

For each selected ID inspect chrome.tests and blood.tests in results.json.
The report's reference count is exactly the number of Chrome passes.
The matched count is their intersection with Blood passes. A missing
candidate ID is a miss. Check for collection errors, missing IDs and worker
deaths in the logs before publishing, and call out any interrupted runs.
For comparing newer WebDriver builds to an unchanged reference see
[the WebDriver queue](../../docs/WEBDRIVER.md).

## Harness checks and minimized probes

    python3 tests/suites/test_runner.py
    # After preparing page or library (Node 24):
    export NODE_PATH=${CONTROL_CACHE:-$HOME/.cache/control}/pw-4222ebe7/node_modules
    timeout 60 node tests/suites/document.cjs "$PWD/out/browser"
    timeout 60 node tests/suites/deep.cjs "$PWD/out/browser"

The first probe exercises CDP DOM invalidation, child delivery, attribute
and text edits, search snapshots, popups and nested documents. The second isolates the serialization
contract behind the Puppeteer BiDi mapper. Both also accept an absolute
Chrome path.

Reports count actual passes, not framework expectations. An upstream
skip/xfail stays visible. A hook-blocked test or interrupted runner doesn't
earn a pass. pytest runner death restarts collection for **unstarted IDs**
only; the interrupted ID is never retried. Go top-level deadlines and demo
deadlines kill a process tree. Upstream Mocha/Playwright tests and hooks
may opt into longer deadlines; the separate progress watchdog is still on.

For an interrupted paired Playwright JS or pytest run, leave the original
directory in place and repeat the same command with --resume. This requires
the initial results.json manifest and the journal with the inventory.
It gives the framework a test list containing only IDs with no start record,
not a new shard. Failures, timeouts and interrupted IDs cannot be replaced.
Elapsed time for a resumed side is for the continuation only. If the
launcher died after the last test started but before saving the side, its
journal is recovered without running anything (0 s, unsuccessful exit).
Never use this on a running job. For older journals without up-front binary hashes,
supply --revision explicitly and use the exact same build.

The Playwright watchdog restarts on unfinished inventory after inactivity,
including when an inspector test disables normal timeouts. It stops on
lack of progress. The test process inherits the output and port locks; a
second invocation must use another directory. On Linux the supervisor
also reaps detached helper processes left in this specific checkout by
dead Playwright workers, identified by a per-invocation marker. It does
not clean up unrelated browser sessions.

## Repeatable plain-main runs

Use a detached worktree at a **first-parent main** hash (not a topic
branch or merge in progress). Build with `blood build pkg/app --release`. Example
from the runner checkout with the resulting executable:

    rev=1912de3e
    timeout 24000 python3 tests/suites/matrix.py "$rev" "out/$rev" pw --workers 3
    timeout 24000 python3 tests/suites/matrix.py "$rev" "out/$rev" wd clients
    timeout 24000 python3 tests/suites/matrix.py "$rev" "out/$rev" pp
    timeout 24000 python3 tests/suites/matrix.py "$rev" "out/$rev" sync async
    timeout 10000 python3 tests/suites/matrix.py "$rev" "out/$rev" smoke journeys
    python3 tests/suites/history.py "$rev"

Each invocation is a foreground queue. Run independent lanes concurrently
as CPU permits. Start one round every 2–3 hours, recording the exact build
commit, not whichever branch tip is current at publication. The first
Chrome collection is expensive. The first reference may also be populated
from completed paired runs: put results.json in out/main/ref/SUITE/ (or
SUITE-I/ for Puppeteer shards). Later rounds reuse those exact controls.
The runner accepts `--reference PATH/TO/results.json` instead of collecting
Chrome again; checks include the pin, Chrome version, binary hash, media
helper, timeout, grep and shard. Native Puppeteer uses the same Chrome
reference as the mapper. No Blood test is selected by Chrome verdict.

Raw files stay under out/main/REV/SUITE. Repeating a queue reuses completed
outputs; never use a directory for another binary. The publisher validates
the selection, recomputes intersection counts, rejects missing IDs and
changed denominators, updates the marked section in docs/CONFORMANCE.md
and writes the loss and triage queue to out/main/REV/failures.md. Use
`--partial` for an explicitly incomplete round. Compact per-release JSON
in history/ retains times in seconds, all outcome counts, a signature of
the Chrome ID/status set, and a hex mask of Blood passes (bit 0 = first
sorted ID). This allows exact losses between main builds without checking
in upstream sources or logs. Even a formerly passing ID outside the Chrome
denominator is a loss. See out/main/REV/lost.json for the full keys. Put
verified attribution in investigations/REV.json keyed by SUITE:FULL_ID.
A single failure under load is not proof of the offending commit.

### Local journeys

`tests/suites/run journey-selenium-bidi --browser out/browser --grep checkout`
runs one plan. Drop --grep for all 40. Clients: playwright, python-sync,
python-async, puppeteer, puppeteer-bidi (mapper), puppeteer-native,
selenium and selenium-bidi. Each runs the same plans in demo/journeys.py,
one new browser per journey. Selenium BiDi uses the Selenium connection
for navigation, actions, locating nodes, script evaluation, file selection,
history, popups and child contexts. Both origins and all accounts are local.
The original six-flow demos remain available; the smoke lane uses them for
Selenium JS and Java and chromedp. The sync and async lanes run the entire
Playwright Python trees including the Python-only additions.

Python launchServer and run-server can discard the explicit executable
path. A per-side temporary SDK directory points **both** Chromium lookup
paths at the selected executable and links the FFmpeg helper. No browser
is downloaded. Recheck with `python-sync --grep BT_077` (two tests).

For a new loss, keep the old and new binaries and build intermediate
first-parent commits to out/SHORT_HASH, where SHORT_HASH is eight digits.
Use `timeout 7200 python3 tests/suites/regressions.py OLD NEW --suite page`
with the two eight-digit endpoints. It runs only the affected probes, twice
per available build, without changing either full report. Inspect
out/main/NEW/diagnostics before recording an attribution. A merge identified
as first bad is the integration boundary; check its merged commits before
assigning a source change. A mixed, missing or skipped retest is not evidence
of a particular commit.
