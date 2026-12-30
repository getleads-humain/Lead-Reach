# Offline platform WPT smoke run

From the repository root, against a clean checkout pinned by tests/lab/wpt.json:

    git clone --filter=blob:none --no-checkout https://github.com/web-platform-tests/wpt.git /tmp/wpt
    git -C /tmp/wpt sparse-checkout set resources html/webappapis html/browsers/history webstorage WebCryptoAPI workers webmessaging IndexedDB hr-time user-timing performance-timeline console
    git -C /tmp/wpt checkout --detach 38815ba225aac5315b7a87d3f9e300f48053e2e7
    blood build --dev tests/platform -o /tmp/platform
    time timeout 360 python3 -B tests/platform/run.py /tmp/wpt /tmp/platform /tmp/platform-results

Each fixture loads in a fresh Blood Page. The runner inlines static external
scripts in classic-script HTML tests and builds window pages for .window.js
and window-compatible .any.js tests. It uses WPT's testharness and records
the completion status and individual assertion results, not console messages.
Each JSON report includes incomplete runs, errors and elapsed ns by file.
The supervisor resumes after a crash. A passing file needs a successful,
nonempty completion with every subtest passing. The denominator for files
includes crashes, missing completions and nonzero harness statuses; the
subtest denominator includes only completed files.

This is not wptserve: no real network, HTTPS server, headers, substitutions,
testdriver, variants, generated worker pages or resource loading from disk
by scripts. Resource files outside the sparse checkout are unavailable.
Test cases use a fixed offline seed, a 6 s initial script deadline and a
250 ms completion wait. Long async tests will time out. The binary is a
development build; elapsed times are test costs, not performance benchmarks.

## Platform decisions and limits

- Window wrappers, callbacks, history state, CacheStorage and the in-memory
  IndexedDB registry are scoped to one JS heap. Frame navigation is not a
  full implementation of WindowProxy. Top-level cross-document assignments
  go through the loader's refresh path. Same-document history stores cloned
  values; traversal is scheduled, not synchronous.
- The embedding caller can set `page.host.platform.confirm_answer` and
  `prompt_answer` before loading. Captured console records are in
  `page.host.platform.output` (level and bounded, formatted text). Object
  previews deliberately avoid executing accessors. No DevTools object
  handles or interactive tables. Clipboard text is realm-local, service
  workers cannot install code, and permission prompts do not grant OS access.
- By default local and session storage live only in that Page. A caller that
  owns a persistent profile may set `page.host.platform.session_name`
  **before loading any document**. Local storage then loads on first use
  and flushes on close through net's profile commands. This is not wired
  to a remote service session ID; don't pass untrusted session names.
  Concurrent writers are not coordinated.
- Worker globals run on the page loop, each with a separate document slot
  and JS runtime. The parent and child exchange heap-independent graph
  copies. Classic scripts are same-origin; module dependencies use net's
  CORS policy. Entry scripts load asynchronously; synchronous dependencies
  can block the page until the response or timeout.
  No service worker interception. Ordinary MessageChannel endpoints can
  transfer across worker heaps; shared-worker connection ports cannot.
  BroadcastChannel reaches same-origin realms within one page. Frame and
  worker postMessage share the same transfer graph. IndexedDB serializes
  conflicting transactions in creation order and restores only stores a
  writer modified. Registry sharing across heaps and fully live cursors
  are still missing.
- WebCrypto is an unaudited integration of Blood's primitives. No entropy
  is generated if the page has no seed. AES-CBC, CTR, GCM and KW support
  128/192/256-bit keys. HKDF supports SHA-1/256/384/512, PBKDF2 supports
  SHA-1/256/384/512 with a work limit. Larger jobs yield to the page
  scheduler between slices; RSA validation checks deadlines between rounds. Signature and agreement support includes
  Ed25519, X25519, ECDSA and ECDH (P-256/P-384/P-521, including
  compressed points), and RSA (PSS, PKCS#1 v1.5, OAEP). RSA key generation
  accepts 2048/3072/4096 bits and public exponent 65537. It can exhaust
  a script deadline. Key formats include JWK, SPKI, PKCS8 and the raw
  public/private/seed/secret formats where applicable. Wrapping uses the
  same import/export and usage checks. ChaCha20-Poly1305 accepts 96-bit
  nonces. No 448-bit curves or post-quantum algorithms. See pkg/webcrypto for
  key bounds and provenance. The engine retains its empty capability list.
  This is not audited or intended for production security.

## Interoperability smoke

    time timeout 150 python3 -B tests/platform/interop.py /tmp/platform-online

Python cryptography generates fresh disposable private keys and checks
signatures, OAEP ciphertexts, agreements and public encodings. Each fixture
uses a new offline Page. No generated keys are committed. This is separate
from WPT, not a way to count files that exceed the WPT time budget.

## Local wptserve mode

Use the clean pinned checkout above with the additional support trees and
Python dependencies of ../fetchapi. For a first pass:

    git -C /tmp/wpt sparse-checkout add tools/wptserve tools/third_party common interfaces websockets/handlers html/common html/resources fetch/api/resources service-workers/service-worker/resources support
    blood build --dev tests/platform -o /tmp/platform-online
    time timeout 540 python3 -B tests/platform/run.py /tmp/wpt /tmp/platform-online /tmp/online --online --jobs 6 --wait-ms 1200

Use --only '^workers/' to select a directory. This uses the fetchapi lab's
loopback HTTP and TLS servers, fresh local CA and shut proxy for non-local
names. Never use an untrusted WPT checkout: wptserve runs fixture code.
Only the probe has I/O authority. Each file gets a new Page and net instance.
Static dependencies are still inlined; .sub. scripts and document templates
use local server substitutions. Worker scripts, imports, frames and fetch
requests load through the browser network stack. The fixture origin is
HTTP localhost unless the file requests HTTPS. This does not run separate
worker-global variants, testdriver, the WPT domain farm or interactive tests.


Add `--serve-scripts` to also send the harness, test scripts and static
dependencies through the browser network stack (useful for resource
timing). This changes timing, loading order and eligibility for files with
missing local dependencies, so compare like with like. The primary online
run keeps the same inlining policy as the offline probe. Missing results
count against the denominator in both modes.

For HTML response headers (cookies, CSP, etc.), use `--online --navigate`.
It navigates to HTML fixtures directly instead of passing their bytes to
`set_content`. The WPT server supplies our completion listener in place of
`/resources/testharnessreport.js`. Generated JS window wrappers still use
`set_content`, with the original scripts served over the network. A test
that never loads the reporter cannot produce a passing file. For example:

    time timeout 120 python3 -B tests/platform/run.py /tmp/wpt /tmp/platform-online /tmp/navigation-results --online --navigate --only 'workers/modules/dedicated-worker-options-credentials|performance-timeline/case-sensitivity' --wait-ms 5000


## Independent reductions and metadata runs

    timeout 45 node tests/platform/production.mjs chrome
    timeout 45 node tests/platform/production.mjs /tmp/platform-app
    timeout 45 node tests/platform/control.mjs /tmp/platform-app

The first pair uses the same two locally served origins and assertions
for both browsers. No recorded site, private index or live host is used.

For a separate diagnostic run of generated JS tests use `--wpt-js`. It
expands upstream `META: variant` query/fragment lists and gives each JS
variant a fresh process, with a 10 s wall budget (60 s only for
`META: timeout=long`). It does not change browser defaults, add extra
time to the normal smoke suite, or implement worker-global variants.
Variant totals must not be added to the per-file table.

    time timeout 480 python3 -B tests/platform/run.py /tmp/wpt /tmp/platform /tmp/extended --online --wpt-js --jobs 2 --only '^WebCryptoAPI/generateKey/successes_ECD(SA|H)'

## Paired browser-control measurements

Use the suite runner's pinned checkout and toolchain (see tests/suites).
A full Chromium launch or connect run writes Chrome and Blood journals.
Compare another release against those exact same control IDs, for example:

    tests/suites/run page --workers 4 --timeout 9 --browser /tmp/before --revision "$BEFORE" --out /tmp/launch
    python3 -B tests/platform/puppeteer.py --runner . --reference /tmp/launch --workers 4 --browser /tmp/after --revision "$AFTER" --out /tmp/paired
    python3 -B tests/platform/compare.py /tmp/{launch,paired}/results.json

Use fresh output directories. Both suite commands return nonzero on
misses. Keep the same runner revision, Chrome installation, Playwright
cache and media helper. The replayer also supports Puppeteer CDP shards;
combine each complete set with the original runner's --report before
comparing. --changes PATH emits ID lists for local triage. The checks
include runner inventory, journal consistency, release digests and
reference identity. Do not mix filtered probes into the full comparison.
