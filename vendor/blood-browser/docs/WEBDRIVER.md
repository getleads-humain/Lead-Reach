# WebDriver

Use the **same binary** in place of ChromeDriver, not a second browser.
For example (Python, selenium 4.55.0):

```py
from selenium import webdriver
from selenium.webdriver.chrome.service import Service

with webdriver.Chrome(service=Service("/absolute/path/to/blood-browser")) as driver:
    driver.get("data:text/html,<title>Hello</title>")
    print(driver.title)
```

Or start `blood-browser serve --webdriver --port 9222` and use
`webdriver.Remote(command_executor="http://127.0.0.1:9222", options=options)`.
Set `options.enable_bidi = True` to get a session WebSocket in
`driver.capabilities["webSocketUrl"]`. For a **new** BiDi session:

```js
const browser = await puppeteer.connect({
  browserWSEndpoint: 'ws://127.0.0.1:9222/session',
  protocol: 'webDriverBiDi'
})
```

Add `--cdp` to share a port; use `/session` for BiDi and `/` for CDP.
In driver mode Selenium passes `--port=N` and probes GET /status. The
standalone driver accepts GET /shutdown; serve mode doesn't. See
[ARCHITECTURE](ARCHITECTURE.md) for the front/page split. Only run with trusted
automation clients. Do not expose an unauthenticated debugger.

For a non-loopback listener set `BLOOD_BROWSER_TOKEN` and use
`serve --webdriver --cdp --host 0.0.0.0 --max-clients 16 --port 9222`.
Use a TLS tunnel or reverse proxy on untrusted networks. Supply
`Authorization: Bearer TOKEN` on **each** request and WebSocket upgrade;
`?token=TOKEN` is also accepted but can appear in logs. The returned
webSocketUrl uses the request Host and never includes the token. Token mode
blocks private destinations and local files by default. Keep the shared
listener’s opt-ins off on remote deployments. Sessions are capped
at the smaller of max-clients and `--max-sessions` (default 16, range 1–128);
the WebSocket cap counts both protocols. A deployment under a path prefix
can use `--url-base=/wd/hub`; this applies to WebDriver, not CDP. Use
`--max-clients` to leave room for both HTTP requests and WebSockets.

## Conformance

[Counts by group, gains, losses and CDP guard locations](../tests/webdriver/RESULTS.md).
These are six complete, unfiltered runs against the same frozen
Chrome 151.0.7922.108 reference. All case IDs match the reference
inventory; elapsed time sums shard times under mixed load. No score is
inferred from a selected test run.

| Suite | Matched / Chrome passes | % | Wall | Timeouts among Chrome passes |
|---|---:|---:|---:|---:|
| WPT classic | 3494/3648 | 95.78 | 6m06s | 13 |
| WPT BiDi | 5476/5932 | 92.31 | 15m42s | 94 |
| WPT interop | 24/24 | 100.00 | 0m14s | 0 |
| Selenium | 708/743 | 95.29 | 4m17s | 0 |
| Selenium BiDi | 856/896 | 95.54 | 9m26s | 0 |
| Puppeteer native BiDi | 1170/1412 | 82.86 | 9m09s | 5 |

Four suites clear 95%; WPT BiDi clears 90% but not 95%. Native Puppeteer
is below 90% raw but over 90% after accounting separately for explicit
client refusals. Interop has three reference failures
outside the denominator. The Selenium BiDi reference also has one
interrupted case, excluded as a non-pass. Remaining WPT
BiDi misses include subframe history (14), cross-realm values (13),
console text (12), mixed proxy routing (11), navigation failure
notifications (10) and geolocation coordinates (9). The biggest files and
their timeout counts appear in the report.

In the same run, the BiDi beforeunload navigation tests
match 18/18: the client can cancel an iframe navigation or its parent's
navigation at the top-level prompt. File input validation matched 35/35;
input release 10/10; key events 87/93; scripting overrides 42/45. Page
scripting is distinct from debugger access, including noscript fragment
parsing. Timer suspension is incomplete. Native Puppeteer proxies matched
6/6, clicks 39/42 and mouse 19/23. These are groups within the totals,
not additional passes.

**Puppeteer client-only split:** 87 failures explicitly report that CDP
is required. All 27 generic UnsupportedOperation cases failed again at
a direct negative `cdpSupported` check in the pinned Puppeteer source, verified by
mapping the first throw site in a separate diagnostic run. That makes 114
client refusals (including accessibility 35, coverage 24, CDPSession 12).
The remaining cases matched 1170/1298 (90.14%). This is a diagnostic,
not the headline rate. No protocol error was removed, no client feature
was patched, and no diagnostic rerun replaced an original result.
The exact 114 test names and reasons are in [RESULTS](../tests/webdriver/RESULTS.md).
With the current client these gates alone cap the raw rate at 91.93%.
The largest remaining groups are listed by file below each suite in
the report. Launch-only and mixed-protocol tests are **not** dropped:
a native connect session doesn't own a Node child process or a Chrome
profile. The comparison uses native BiDi for Blood and Chrome's mapper
as the reference. Use report.py --native-only for complete native
comparisons in isolation.

The pinned Puppeteer's bidi/BrowserConnector.ts supplies no
cdpConnection on successful native session.status. Browser.cdpSupported
then returns false and CDPSession rejects AX requests before any BiDi
command. This does not affect the native accessibility locator or clients
calling goog:cdp.getSession + goog:cdp.sendCommand directly. Do not
substitute the CDP mapper for the native candidate to raise the score.

## Reproducing

Build with `blood build pkg/app --dev -o out/blood-browser`. From the repository
root, after installing Selenium in a test environment and running
`PUPPETEER_SKIP_DOWNLOAD=1 npm ci --prefix tests/cdp`:

```sh
python3 tests/webdriver/selenium_smoke.py out/blood-browser
python3 tests/webdriver/selenium_bidi.py out/blood-browser
node tests/webdriver/puppeteer.mjs out/blood-browser
python3 tests/webdriver/classic.py out/blood-browser
python3 tests/webdriver/network.py out/blood-browser
python3 tests/webdriver/advanced.py out/blood-browser
python3 tests/webdriver/session.py out/blood-browser
python3 tests/webdriver/policy.py out/blood-browser
python3 tests/webdriver/permissions.py out/blood-browser
python3 tests/webdriver/response_hold.py out/blood-browser
python3 tests/webdriver/downloads.py out/blood-browser
python3 tests/webdriver/redirect.py out/blood-browser
python3 tests/webdriver/lifetime.py out/blood-browser
python3 tests/webdriver/workers.py out/blood-browser
python3 tests/webdriver/native.py out/blood-browser
python3 tests/webdriver/contacts.py out/blood-browser
python3 tests/webdriver/partition.py out/blood-browser
python3 tests/webdriver/popup.py out/blood-browser
node tests/webdriver/publish.mjs out/blood-browser
python3 tests/webdriver/accessibility.py out/blood-browser
python3 tests/webdriver/collectors.py out/blood-browser
python3 tests/webdriver/contexts.py out/blood-browser
timeout 110 python3 tests/webdriver/grid.py out/blood-browser 24
```

The Python scripts except session.py, policy.py, native.py, grid.py and lifetime.py take either driver executable.
ChromeDriver 151 passes the redirect ordering check in redirect.py but
did not persist the extra cookie from continueResponse in this test.
The session test needs Blood’s shared CDP + WebDriver port. The Puppeteer
test connects to the native implementation:
`puppeteer.launch` with Chrome uses a mapper over CDP, so its BiDi suite is
not proof that the native endpoint works.

### Whole-suite queue

Use one unchanged binary per queue. Each invocation has a wall budget;
repeat with the same arguments to finish later. Completed shards are
reused only with matching revision, timeout, shard and candidate binary.
Results are in `out/webdriver/<sha256 prefix>/<suite>/`.
`tests/suites/run` owns pins, fixtures, clients and comparison.

```sh
# BIN is the binary, REV its revision.
timeout 4060 python3 tests/webdriver/matrix.py wpt-bidi BIN REV --seconds 4000 --timeout 7
# Likewise wpt-classic, selenium, selenium-bidi, puppeteer-native.
```

For completed pytest shards where the process watchdog left tests
`missing`, use `timeout 600 python3 tests/webdriver/remaining.py PATH/TO/results.json`
then repeat the matrix command to refresh the combined report. This runs
only IDs never started, **not** tests that failed or timed out. It preserves
the original files and charges both attempts to elapsed time.
Totals include all client-side limitations. Tests can interfere with one
another or time out under load; the paired denominator excludes reference
non-passes, not candidate failures.

If a wall limit interrupts a **pytest** shard after the first one, stop
the queue and pass `--interrupted` to remaining.py on that shard's
results.json path (even if no results.json yet). This imports inventory
and completed tests from the original journals using the preceding
shard’s build metadata. Active tests are counted as interrupted, never
replaced. Times for imported partial phases are estimates.

To compare a later binary to **the very same Chrome results**, not a
second sample of Chrome successes, use e.g.
`timeout 2280 python3 tests/webdriver/recheck.py out/webdriver/REF/puppeteer-native BIN REV`,
where REF is the reference run's directory.
This replays every test (not just Chrome passes), verifies pins and binary
hashes, and saves the comparison separately in
`out/webdriver/<new hash>/against-<old hash>/<suite>/`. The candidate
times and outcomes may still vary under load. A comparison is only
complete when every paired shard has a candidate result.
`recheck.py --lanes 4` runs four shards side by side. Then generate the
report and the Puppeteer guard diagnostic:

```sh
current=out/webdriver/NEW/against-REF
timeout 160 python3 tests/webdriver/guards.py "$current/puppeteer-native/report/results.json" --evidence out/webdriver/NEW/guards.json
python3 tests/webdriver/report.py PRIOR "$current" --guards out/webdriver/NEW/guards.json
```

### Focused checks

* **Touches.** contacts.py passes on both drivers. It checks two active
  touch sources, independently moved and released across commands, the
  active and changed lists, and suppression of the compatibility click
  during a gesture. A single tap still clicks.
* **Partitions.** partition.py exercises storage, HTTP and document.cookie
  with colliding names under two sites and in a third-party iframe.
  ChromeDriver 151 matched the HTTP and script isolation assertions but
  returned “Invalid cookie fields” when deleting via storage.deleteCookies.
* **Popups.** popup.py checks the script return value, original opener,
  classic handle, frame navigation, load and destruction. It also checks
  pushState and replaceState.
* **Grid.** grid.py starts simultaneous Selenium clients, kills a page and
  checks its replacement, and stops a page to test watchdog recovery. It
  includes per-session script timeouts, capacity rejection, live sibling
  commands and checking child cleanup. Darwin platform selection is
  implemented but not run here.
* workers.py, accessibility.py and collectors.py pass with both drivers.
  contexts.py requires stricter malformed proxy rejection than Chrome 151.

### Shared control checks

`tests/webdriver/lifetime.py` opens and drops 20 direct BiDi connections
without session.end, then cycles 300 tabs on one session, periodically
closing with a pending script. This crosses the shared target and session
slot reuse threshold. It checks realm isolation, not just memory usage.
It is a short lifetime check, not a long-term leak bound.

`node tests/cdp/connect.mjs out/blood-browser` and
`node tests/cdp/run.mjs --browser out/blood-browser --jobs 3 --quiet`
are the repository's own CDP regressions, **not** upstream BiDi scores.

The checks also exercise the shared network adapter in both directions:
`network.py` fulfills an intercepted request and reads the collected bytes;
`response_hold.py` replaces one paused response and resumes a second with
modified headers; `redirect.py` observes both hops and adds a cookie. The
download test verifies the destination file contents and begin/end events.
`policy.py` checks missing, wrong and valid tokens, both transports, and the
socket limit. `permissions.py` checks that changes in one session don't
affect a second. The Puppeteer flow includes accepting a real file chooser.

Every remaining miss has its reason in [CONFORMANCE](CONFORMANCE.md) under "Browser control".

## Scope and gaps

* Sessions: Chrome-compatible capability matching, not an actual Chrome
  installation. Chrome options only affect selected flags. `--user-data-dir`
  and unpacked extensions work; debuggerAddress does not match a session.
  PAC, strict file
  interaction and platform-specific startup options are incomplete. One driver
  process defaults to 16 sessions, 32 windows per session, 512 pending
  calls, 16 MiB classic bodies. Timeouts have a one-hour safety ceiling. A
  wedged page is closed by the front watchdog. No command pipelining on one HTTP
  connection or chunked requests. Validation and error precedence aren't complete.
* Classic: navigation and history depend on engine support, notably for
  same-document and child history, load failures and popups. No native desktop
  window manager (the driver uses a 1920×1080 virtual desktop). Shadow/frame
  lifetimes, child frame source, scrolling and
  obscuration, XPath, visible text, boolean attributes, CSS serialization,
  computed labels/roles, editing rich text, option selection, file uploads,
  print pagination, shrink-to-fit and dialog timing differ from Chrome.
  Permission overrides use the engine's simulated grants only.
* Local test devices: the WebAuthn management commands use bounded,
  per-window, in-memory registrations. The page API is restricted to secure
  loopback top-level documents. It creates ES256 credentials with none
  attestation and signs assertions via WebCrypto. No physical devices,
  platform passkeys, full CTAP transport or cross-origin registration.
  FedCM supports same-origin loopback fixture providers, not third-party
  login: no redirects, ambient cookies, OS accounts or persistent grants.
  The account dialog belongs to the requesting document; cancel or confirm
  explicitly. Don't import real credentials. Remote defaults block test devices.
  Bluetooth simulation covers adapter presence/power and availability,
  not discovery, peripherals, pairing or GATT. Valid unimplemented
  operations return an error.
* Shared input: tick scheduling, key modifiers, mouse, wheel and multiple
  touch sources. No simultaneous independent mice, complete implicit pointer
  capture events, continuous gesture scrolling, full pen properties, keyboard layouts,
  OS clipboard or continuous pointer interpolation. Some special keys and
  drag/drop or double-click sequences differ.
* Script: handles live in the page heap; navigations invalidate them. Not all
  collections, cyclic graphs, window references, remote value types, exception
  details, stack traces or serialization options are supported. A script deadline
  cannot preempt arbitrary native work.
* BiDi: top-level contexts and user contexts, direct navigation, viewport,
  locateNodes, screenshots, scripts and input are partial. Child trees, workers,
  realm targeting, sandbox isolation, channels, preload scope, subscription replay
  and filters, console payloads and ordering, prompt policies, client windows,
  emulation and CDP bridging are incomplete. DOM depth is capped at 48.
  Inner-text case folding covers ASCII. Touch counts above signed 32-bit
  range, orientation change events and locale-specific font changes are
  not implemented. Service workers are not exposed as realms. Console
  handles reference the shared inspection object table.
  Standalone --log-path and --append-log cover the startup banner, not
  verbose protocol logging. Named script sandboxes use the
  shared engine world API. Channels use a per-world binding queue (top-level
  arguments only). The CDP bridges support an explicit subset of commands,
  not arbitrary browser sessions or event forwarding. webExtension installs
  unpacked extensions. Values nested deeper than 80 objects are refused.
* Storage uses the context jar. HTTP and document.cookie distinguish
  schemeful top sites, with an ancestor bit for direct cross-site frames.
  Full ancestor chains through nested same-site frames with a cross-site
  intermediate, WebSocket handshakes, opaque sites, binary cookie data
  and all CDP-specific matching rules are not covered. The legacy Netscape
  export cannot represent partitioned entries and skips them.
  Network uses the shared tap for request, response and authentication
  holds. Basic challenges only.
  URL component patterns, redirect chains, timing and size accounting,
  collector/disown semantics and interception
  overrides have gaps. Downloads support browser.setDownloadBehavior,
  Chrome's default directory preference and begin/end events; default
  behavior is deny. No BiDi HAR or tracing. Unknown commands return errors.

## Local device and network checks

Run with Python Selenium 4.55.0, websocket-client, cbor2 and cryptography,
and the Puppeteer setup (npm ci in tests/cdp):

```sh
for check in permissions identity authenticator collectors redirect contexts contacts; do
  timeout 36 python3 tests/webdriver/$check.py out/blood-browser
done
timeout 38 node tests/webdriver/requests.mjs out/blood-browser
timeout 50 node tests/webdriver/publish.mjs out/blood-browser
```

They include independent verification of the signed assertion
using only the registered public key, the identity provider's confirmation
and cancellation path, adapter isolation, wire timing, intercept URL
fragments, inline responses and cross-tab cookie/storage publication.
The Bluetooth focused run matched 81/81 Chrome passes, **80 validation
cases and disabling simulation**, not the whole module. Chrome also failed
207 and timed out once there. The WebAuthn management run matched 111/111;
the Selenium virtual authenticator and FedCM groups matched 9/9 and 24/24.
These focused runs are separate from the complete comparison.

## Client checks and connection cost

`timeout 360 tests/webdriver/clients/run.sh out/blood-browser` and the
same with the ChromeDriver 151.0.7922.108 path pass on Linux x86-64.
The script resolves the pinned dependencies with npm and Maven and
compiles the Java smoke with javac. No changes to the bindings.
The clients use Selenium JavaScript and Java 4.55.0, Node 24.22.1 and
OpenJDK 11.0.31. Both build a Chrome service from the supplied path, use
classic navigation, find, type, click, wait, script with an element argument,
screenshot, then navigate and capture via BiDi before quitting. Java warns
about its missing typed DevTools 151 implementation on both drivers; the
test uses neither typed CDP nor a protocol adapter.

### Session start cost

Five rounds on an idle eight-vCPU Linux VM, without CPU pinning.
For each service, one first session, then 12 warm-service turns with no
intentional delay between them. Each operation includes a new loopback
TCP connection. Start is POST /session; first is execute/sync returning
the initial document URL; usable includes both; close is DELETE /session,
not process reaping. Total adds close to usable. No navigation.
Blood starts a page process, not an external Chrome instance. ChromeDriver
launches a new Chrome per session. Both use a persistent service.

```sh
timeout 220 python3 tests/webdriver/cost.py out/blood-browser "$CHROMEDRIVER" --out out/driver-cost.json
```

Median / nearest-rank p95, milliseconds, 60 warm-service sessions per row.

| Driver | Start | First | Usable | Close | Total |
|---|---:|---:|---:|---:|---:|
| Blood | 0.942/1.748 | 6.690/8.528 | 7.625/9.859 | 0.531/1.251 | 8.194/10.719 |
| ChromeDriver 151 | 1028.399/1123.398 | 15.675/27.808 | 1043.016/1150.397 | 51.707/53.134 | 1094.583/1202.905 |

All timings include client and scheduler costs. This is a burst test on
standalone --max-sessions=1 services, not evidence about a concurrent grid.
