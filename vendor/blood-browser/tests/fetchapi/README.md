# Network and data API WPT probe

Run from the root with Python 3, cryptography and a clean WPT checkout at the commit in tests/lab/wpt.json:

    git -C /tmp/wpt sparse-checkout add fetch xhr streams url FileAPI encoding websockets eventsource resources common interfaces tools/wptserve tools/third_party
    blood build webprobe.main --dev -o /tmp/webprobe
    python3 -B tests/fetchapi/wpt.py /tmp/wpt --bin /tmp/webprobe --output /tmp/results.jsonl

Use --only 'url/|fetch/api/headers/' for a slice. JS runs in a fresh Blood Page
for each file. We use WPT's unmodified testharness.js in its shell reporting
mode (no DOM report), with the page global for test code. Scripts, META script
dependencies, substitutions and network requests use local wptserve, plus
pywebsocket3 and WPT handlers. Only run against a trusted pinned checkout;
wptserve executes fixture code. The proxy setting is meant to prevent
unintentional outbound connections, not as a security sandbox.

Scope: one default run per *.any.js, not HTML tests, other wrappers,
query variants or workers. The page origin uses HTTP unless the filename
requests HTTPS or H2; script source and META dependencies come from HTTP.
TLS and WSS use a fresh, ephemeral local CA trusted only by the probe. Includes files even
when their global metadata calls for a different environment. Unsupported server configurations,
missing support files and JS errors count against the file rate. Files pass
only with a successful harness completion and at least one test, all passing.
The reported subtest rate alone is not representative: it excludes unreported
cases (e.g. parse failures, timeouts and early failures loading datasets).

## Follow-up: same 563 default .any.js files

Dev probe at e9226ef, same pin, arguments and pass rule as c692835.
The run took 43.53 s after a 45.90 s build. Errors and incomplete files count
against the file rate. Only reported tests count toward the subtest rate.

|Directory|Previous|Now|File rate|Errors|Incomplete|Reported subtests|
|---|---:|---:|---:|---:|---:|---:|
|streams|29/74|66/74|89.2%|0|0|1392/1424|
|fetch|115/188|136/188|72.3%|0|15|2663/2787|
|xhr|73/83|76/83|91.6%|1|1|591/620|
|url|21/25|22/25|88.0%|0|0|4873/5079|
|FileAPI|35/36|35/36|97.2%|0|0|597/601|
|encoding|32/38|32/38|84.2%|2|0|12083/12158|
|websockets|66/80|66/80|82.5%|0|2|236/306|
|eventsource|38/39|39/39|100.0%|0|0|44/44|
|All|409/563|472/563|83.8%|3|18|22479/23019|

All writable-stream files passed this probe. Remaining streams failures
included IDL descriptors, abort and transform ordering, non-transferable
buffers, and tentative owning streams. Fetch still has failures in cache
semantics, redirects, headers, cross-origin policy, credentials and keepalive.
Wptserve reported three H2 TooManyStreamsError exceptions. As with all
file counts here, runtime and server failures are included. These builds
also incorporate unrelated changes; this is not an isolated A/B test.

All 563 paths matched: 63 files gained, none lost.

## HTML and worker wrappers: testlab

This is a **separate denominator** from the default JavaScript files above.
Use the upstream WPT manifest and wptserve via testlab, not the shell adapter.
Every selected query variant counts separately. Testlab excludes testdriver,
tentative, configured skips, and shadow realms. The HTML/XHTML row covers
ordinary documents, including .htm. A file with no passing harness report
is not a pass, even if some of its subtests passed. The direct switch uses
the release CLI and one isolated process per load. No process survives the run.

    blood build app.main --release -o /tmp/bb-local
    BB_LAB=/tmp/data-lab timeout 1500 tests/run wpt \
        --category fetch,xhr,streams,url,FileAPI,encoding,websockets,eventsource \
        --kind harness --direct --bin /tmp/bb-local --harness-jobs 18 \
        --out /tmp/official2 > /tmp/official2.json
    python3 -B tests/fetchapi/wrappers.py /tmp/official2.json

### Release run on b3da8895

The release build took 102.15 s. Both lab runs selected exactly the same
4,081 IDs. 1,089 changed from not passing to passing and none went the
other way. This includes unrelated changes, notably to frames, workers
and JS. The harness and shell probes overlap: do not add their totals.

Manifest 4488747f726cf58e992a76c8da4d78444c08b74bccddb4d47c62b780ba4fe235, 240.77 seconds.

|Group|Pass|Rate|Fail|Timeout|Error|Crash|Reported subtests|
|---|---:|---:|---:|---:|---:|---:|---:|
|FileAPI|87/114|76.3%|18|9|0|0|1323/1436|
|encoding|1309/1345|97.3%|30|6|0|0|1151755/1152164|
|eventsource|106/111|95.5%|3|2|0|0|151/156|
|fetch|445/777|57.3%|293|38|1|0|7647/9442|
|streams|202/297|68.0%|94|1|0|0|4265/4352|
|url|62/79|78.5%|17|0|0|0|11972/13183|
|websockets|562/914|61.5%|328|24|0|0|1541/1912|
|xhr|361/444|81.3%|71|12|0|0|1766/1949|
|All|3134/4081|76.8%|854|92|1|0|1180420/1184594|

|Group|Pass|Rate|Fail|Timeout|Error|Crash|Reported subtests|
|---|---:|---:|---:|---:|---:|---:|---:|
|.any|584/741|78.8%|153|4|0|0|22740/23275|
|.serviceworker|0/222|0.0%|222|0|0|0|0/0|
|.sharedworker|192/233|82.4%|38|3|0|0|3481/3604|
|.window|37/81|45.7%|33|11|0|0|1591/2172|
|.worker|584/742|78.7%|151|7|0|0|19332/19616|
|HTML/XHTML|1737/2062|84.2%|257|67|1|0|1133276/1135927|
|All|3134/4081|76.8%|854|92|1|0|1180420/1184594|

The named-frame and legacy query paths now pass 584/585 encode-form
and 230/230 encode-href variants, previously zero in each group. The
remaining stateful ISO-2022-JP form case timed out. Shared workers improved
from 0/233 to 192/233. Transferable streams passed 8/15 variants; dedicated
and shared worker round trips work, but backpressure across the transfer,
exception cloning, service worker and audio worklet cases remain incomplete.
The one harness error was a fetch metadata test using an unsupported popup.
Remaining failures also include service workers (0/222 across all groups),
H2/H3 WebSocket variants, cache semantics and window navigation.

### Before the shared-worker and legacy-encoding changes (41f62fab)

The earlier lab revision used the CLI without needing the direct switch.
The first run included 233 shared-worker timeouts and 584 missing harness
reports on legacy form submissions. The shared global lacked its constructor,
so code using instanceof selected the wrong messaging interface. GET forms
targeting named iframes could navigate away from the test document. The
follow-up exposes the shared constructor, resolves same-document child
targets and uses the document encoding for URL queries and form encoding.
Manifest 4488747f726cf58e992a76c8da4d78444c08b74bccddb4d47c62b780ba4fe235, 272.44 seconds.

|Group|Pass|Rate|Fail|Timeout|Error|Crash|Reported subtests|
|---|---:|---:|---:|---:|---:|---:|---:|
|FileAPI|82/114|71.9%|15|10|7|0|1267/1320|
|encoding|474/1345|35.2%|267|20|584|0|384431/601734|
|eventsource|100/111|90.1%|4|7|0|0|138/153|
|fetch|319/777|41.1%|285|172|1|0|5719/7594|
|streams|117/297|39.4%|109|71|0|0|2772/2944|
|url|58/79|73.4%|20|1|0|0|11759/13183|
|websockets|545/914|59.6%|317|52|0|0|1524/1891|
|xhr|350/444|78.8%|67|26|1|0|1741/1918|
|All|2045/4081|50.1%|1084|359|593|0|409351/630737|

|Group|Pass|Rate|Fail|Timeout|Error|Crash|Reported subtests|
|---|---:|---:|---:|---:|---:|---:|---:|
|.any|565/741|76.2%|170|6|0|0|22598/23267|
|.serviceworker|0/222|0.0%|222|0|0|0|0/0|
|.sharedworker|0/233|0.0%|0|233|0|0|0/0|
|.window|21/81|25.9%|43|17|0|0|1363/2158|
|.worker|565/742|76.1%|169|8|0|0|19186/19609|
|HTML/XHTML|894/2062|43.4%|480|95|593|0|366204/585703|
|All|2045/4081|50.1%|1084|359|593|0|409351/630737|


## Local page speed

    blood build app.main --release -o /tmp/bb
    timeout 550 node tests/fetchapi/speed.mjs --bin /tmp/bb --repeat 9 --out /tmp/measure.json

The local HTTP/1.1 server sends uncompressed, no-store responses. Each trial
uses a new CLI process or a fresh headless Chrome profile. The order alternates.
The metric is **in-page milliseconds**, from just before launching the work to
after reading and checking the data. Browser startup, navigation to the test
page, polling and shutdown are outside this interval. This is not a comparison
of full page load time, CPU use, security or memory. Chrome is run headlessly
with sandboxing disabled for these loopback-only fixtures.

- Small: 200 concurrent requests, each for 1,024 bytes. Verify all body
  lengths, the first and last character of each, total size and request count.
- Stream: 50,000,000 bytes written in 64 KiB pieces. Read to EOF with a
  default reader, check both ends of each delivered chunk and verify total
  bytes and multiple chunks. The two browsers can deliver different sizes.
- JSON: a 10,000,000-byte JSON document (10,000 objects, ASCII payload,
  trailing whitespace). Use Response.json(), check each id and payload
  length and last character, then verify the sum of all ids.

All trials passed the checks. Median [min–max], nine trials per cell, on
one 8-vCPU AMD EPYC Linux VM. Raw rows, chunk counts and exact versions in
[speed-results.json](speed-results.json) and [speed-before.json](speed-before.json).

|Workload|Blood ed0e4a9f|Chrome 151.0.7922.108|Blood 41f62fab|Chrome control for 41f62fab|
|---|---:|---:|---:|---:|
|Small|20.0 [13.4–45.5]|206.9 [125.7–264.2]|18.3 [14.4–24.1]|138.1 [119.8–156.3]|
|Stream|27.2 [13.2–33.6]|67.4 [35.3–110.7]|19.2 [16.3–35.3]|68.5 [39.4–112.7]|
|JSON|25.9 [23.3–30.6]|41.4 [33.5–44.9]|34.4 [30.5–56.5]|42.0 [34.7–84.1]|

41f62fab predates direct native body collection and the UTF-8 byte path to
the JSON parser. JSON's median decreased. The other two medians increased,
and the ranges overlap; stream reads do not use the JSON fast path. The
two pairs were measured in separate runs; unrelated changes and host noise
are not controlled between versions. Use the same harness for both builds.

### Integrated release used by the wrapper run

Repeated on the exact b3da8895 release binary used for the manifest above.
All 54 trials passed; [raw rows](speed-integrated.json). Both browsers'
times varied between runs. This is the latest run, not the fastest result
for every workload. The earlier improvement in JSON latency did not hold
across builds and runs; this run's Chrome JSON control also slowed down.

|Workload|Blood b3da8895|Chrome 151.0.7922.108|
|---|---:|---:|
|Small|15.4 [13.5–20.8]|166.5 [105.7–443.4]|
|Stream|22.9 [16.3–31.3]|80.4 [32.6–125.8]|
|JSON|37.8 [32.4–85.9]|97.3 [65.0–149.9]|

## Historical snapshot on c692835

WPT 38815ba225aac5315b7a87d3f9e300f48053e2e7. Command above plus
`--jobs 6 --wait-ms 5000`. One Linux VM, dev build. File errors include script,
resource and process failures. Incomplete files did not reach the harness
completion callback before the probe stopped waiting.

|Directory|Files passed|Rate|Errors|Incomplete|Reported subtests passed|
|---|---:|---:|---:|---:|---:|
|fetch|115/188|61.2%|8|12|2413/2713|
|xhr|73/83|88.0%|2|1|586/617|
|streams|29/74|39.2%|0|5|1129/1334|
|url|21/25|84.0%|0|0|4871/5079|
|FileAPI|35/36|97.2%|0|0|597/601|
|encoding|32/38|84.2%|2|0|12083/12158|
|websockets|66/80|82.5%|0|1|236/307|
|eventsource|38/39|97.4%|0|1|40/40|
|All|409/563|72.6%|12|20|21955/22849|

WPT wall time: 47.62 s, excluding the build (45.77 s). The server logged
three H2 TooManyStreamsError exceptions; the H2 upload and status files
nevertheless reported 12/12 and 7/7 respectively. Six file errors were
missing btoa in the tested window realm. Three large compressed-body files
returned no result. There were no probe process crashes. These results
apply to the pinned source and wrapper above, not the entire WPT suite.

### Implementation decisions and remaining gaps

- Fetch resolves at response headers. Integrity-checked bodies and half-duplex
  uploads delay exposure. Only HTTP/2 takes streaming uploads: netio requests
  one Uint8Array at a time and never replays it on retry. Upload progress for
  XHR is a length-based notification at response headers, not socket progress.
  Keepalive jobs survive navigation but not termination of the I/O thread.
  The network stack still owns cookies, CORS, cache and address policy.
- Object URLs are page-local snapshots. XHR.open and Request construction
  capture a snapshot so revocation does not invalidate an existing URL record.
  Multipart and compression codecs buffer the complete input. Brotli output
  uses stored blocks. TextEncoderStream and TextDecoderStream handle split
  character sequences incrementally.
- EventSource reconnects through timers. WebSocket bufferedAmount reflects
  handing bytes off to netio, not a TCP acknowledgement. Explicit WebSocket
  targetAddressSpace constraints fail closed unless loopback is known.
- This is not full conformance. In particular, stream abort/close races,
  byte-reader edge cases, transferred streams, non-default cache/preflight
  behavior, precise CORS diagnostics, form control state, IDNA and advanced
  URLPattern syntax need more work. The probe does not supply a PAC server,
  H3, WebSocketStream, WebAssembly or worker contexts. Do not compare the
  subtest denominator across builds without checking file-level failures.

## HTTP cache, streams and service workers (24 December)

The 563-file shell probe at cbe479e0 (same 6 jobs, 5000 ms, 42.29 s)
reached **494/563**. In particular fetch was 149/188 (2736/2796 reported
subtests, 13 incomplete files), streams 71/74 (1408/1424). This run was
before CORP, HTTP/1 ByteString serialization and the BYOB Wasm-memory
replacement fix. The short deadline truncates several upstream HTTP cache
tests that pause three seconds between individual operations. For a separate
long run use `--only '^fetch/http-cache/' --wait-ms 45000`; the probe's outer
process timeout now follows long requested deadlines.

The standard lab's .serviceworker wrappers in the eight original directories
went from **0/222 to 187/222**, 3323/3376 reported subtests, 26 failures, 9
errors, no timeout/crash on release 2b5c56de, 12.24 s. Same command as
above plus `--only .serviceworker.`. Those are tests of the data APIs **in**
service workers, not tests of the service worker spec.

For the spec tests I copied tests/lab to a temporary checkout, appended
`service-workers` to the tests array in that copy's wpt.json (same WPT pin,
support, exclusions, harness and server), and ran the following from the
repo. The copied lab's reported repo hash is not the browser revision.
No upstream test or harness modifications.

    blood build app.main --dev -o /tmp/bb-svc
    BB_LAB=/tmp/data-lab timeout 960 node /tmp/drive/tests/lab/wpt.mjs \
      --category service-workers/cache-storage --kind harness --direct \
      --bin /tmp/bb-svc --harness-jobs 12 --out /tmp/cacheslab2 >/tmp/cacheslab2.json
    python3 -B tests/fetchapi/wrappers.py /tmp/cacheslab2.json

- Cache Storage: 31/49 on 2b5c56de, **44/49** on c490b9b5 (5.97 s,
  601/611 subtests). Storage buckets failed in four contexts; the frame
  reload/history attribute test timed out.
- Changing category to service-workers/service-worker, 7 jobs, dev
  c490b9b5: **47/275**, 355/1132 subtests, 144 failures, 54 timeouts,
  30 errors, zero crashes (88.90 s). Cross-frame channels, worker updates,
  multi-window clients, navigation and lifecycle ordering are significant gaps.

Registrations and CacheStorage are session state on the page Host. They
survive document replacement, not a process restart or a separate page.
The worker owns its own JS heap. Requests use the normal loader or a
controlled-client fetch task, and a declined request retains its request ID
and goes to netio. A worker's own fetch cannot recursively intercept itself.
Only same-origin HTTP(S) loads participate; synchronous XHR and streaming
uploads bypass the worker. RespondWith currently buffers a complete body.
Install and activation honor waitUntil, but update/waiting, lifecycle
termination, background jobs and navigation preload are incomplete.

## Paired Playwright network data

Local, pinned 4222ebe7, Chrome 151, no edits to the client suite. Reproduce
using tests/suites/run with the selection below; `--revision` identifies
the browser build. The broader integration measurement used a combined
checkout with other changes, not the fetchapi branch in isolation. Unit builds were also running for part
of the suite; these are triage budgets, not performance benchmarks.

    blood build app.main --dev -o /tmp/bb-joined
    for s in page library; do
      timeout 1450 tests/suites/run "$s" --browser /tmp/bb-joined --revision afe64807 \
        --workers 4 --timeout 9 --out "/tmp/pwjoined-$s" \
        --grep '(network-post-data|page-network-(request|response|sizes|idle)|page-event-(request|network)|page-request-(continue|fulfill|fallback|intercept|gc)|page-wait-for-(request|response)|page-route|browsercontext-(har|network-event|route|service-worker-policy)|har|har-websocket|web-socket|route-web-socket|network-timeout|unroute-behavior)\.spec\.ts'
    done

|Selection|Both / Chrome passes|Blood raw|Blood wall|Chrome wall|
|---|---:|---:|---:|---:|
|page|262/277|267/289|30.80 s|51.25 s|
|library|215/221|215/228|24.35 s|60.46 s|
|all|477/498|482/517|55.15 s|111.71 s|

Chrome had ten failures and nine skips. Among Chrome passes: WebSocket
14/14, WebSocket routing 42/42, WebSocket HAR 12/12, HAR 63/68, context
HAR 34/34, post data 4/4, sizes 12/13. The earlier, narrower 2b5c56de
release run passed all five page SW cases and 67/68 socket cases. The
remaining iframe timeout did not recur in the integration run. The older
b3da8895 release baseline was 159/205 page and 159/198 library on the
narrower selection (omit page-route, idle, gc, service-worker-policy,
network-timeout and unroute-behavior). Do not subtract these different
denominators to attribute gains.

At afe64807 remaining page misses include chunk framing in transfer size,
retiring response bodies across navigations, preflight attribution, aborted
navigation, mixed content, prefetch and route overrides. Five library misses
were TLS/certificate handling; one was HAR page timing. The default agent
identifies this browser, not Chrome, and does not pretend otherwise.

### Follow-up on the same fixtures

At 0eff64e3: `blood build webprobe.main --dev -o /tmp/webprobe-last`
(61.28 s), then `python3 -B tests/fetchapi/wpt.py /tmp/wpt --bin
/tmp/webprobe-last --output /tmp/latestwpt.jsonl --jobs 6 --wait-ms 5000`
(38.78 s). Same 563 IDs as the 472/563 run: 29 new passes, no lost
passes. This includes unrelated changes. This is a local conformance
probe, not a benchmark. In particular localhost and the numeric loopback
host are distinct sites, unlike two sibling test domains in the full lab.

|Directory|Files|Reported subtests|Errors|Incomplete|
|---|---:|---:|---:|---:|
|fetch|155/188|2758/2799|0|13|
|xhr|77/83|597/620|1|1|
|streams|72/74|1409/1424|0|0|
|url|22/25|4873/5079|0|0|
|FileAPI|35/36|597/601|0|0|
|encoding|35/38|12164/12170|1|0|
|websockets|66/80|236/306|0|2|
|eventsource|39/39|44/44|0|0|
|Total|501/563|22678/23043|2|16|

The remaining two stream files are global IDL property descriptors (lazy
constructor accessors) and the tentative owning VideoFrame tests. Owning
stream ArrayBuffer and MessagePort transfers, piping abort order, transform
cancellation and BYOB replacement of non-transferable views passed.
The 45 s HTTP cache slice at that revision completed all 12 files, 9 passes
and 130/137 subtests in 10.91 s. One aged max-stale miss (fixed subsequently),
four partial response reuse/completion misses, two POST/PATCH misses. The
latter fixture stores "abc" with Content-Location, then expects the default
UUID when reading the cached body. We return the actual response bytes.

Notable control checks: the intercept/fetchapi integration at afe64807 plus
the encoded-size and navigation changes subsequently in 35551649 passed
12/12 page and 3/3 library (same paired runner; grep
`(NE-143|NE-103|NE-105|NE-057|NE-063|NE-064|NE-049|NE-106|NE-09[5-8]|HA-028|HA-029|HA-038)`).
In particular, transfer size counts actual chunk delimiters and compressed
data; the body exposed to clients is still decoded. Obsolete response buffers
are dropped when the replacement document commits, not on a fragment change.

### Post-merge control rerun

On 1382d48c, identical full selection, 4 workers/9 s, dev build, with
other compilation on the VM. Chrome 276 page passes in 64.10 s, 221
library in 64.36 s. Blood 274/289 raw page (21.83 s), 216/228 raw library
(18.74 s). **Both** passed 268/276 page and 216/221 library, **484/497**
combined (97.4%). This time Chrome had one additional timeout. Comparing
Blood statuses on all 517 IDs directly to afe64807, 9 more passed, 1
regressed: the HTTP/1 original field spelling was now on the wire but not
in ExtraInfo. 1f18e395 makes both use the same name serializer.

All 13 Chrome-passing response size tests, 68 WebSocket/HAR/route socket
tests and 34 context HAR tests passed. HAR proper was 64/68. The five
library gaps are HTTPS certificate handling in ignoreHTTPSErrors contexts.
Remaining page misses were the interception race, default UA identity,
raw names as above, mixed-content font, CSS variable background fetch,
requestGC/WeakRef, sync XHR interception and duplicate Referer in the
client version under test. TLS validation is not disabled to improve scores.

After this build, FetchEvent.handled and task-driven, cancelable responses
for streaming fetch/async XHR were added. The earlier buffering note still
applies to provisional navigation (the document commit destroys the client
and worker heaps), other non-streamed resource types and Cache.put.

### Release b896f55e: full wrapper rerun

`blood build app.main --release -o /tmp/bb-end` (93.53 s); same 18-job
lab command as the b3da8895 run with this binary, output /tmp/official3.
Identical manifest and 4081 IDs, 270 new passes and 42 losses. Of the 42,
40 were reporting errors (30 page-not-settled). Two were assertions: the
window HTTP/2 streaming 303 and HTTPS-to-HTTP same-site CORP. The latter
two were addressed **after** the run; not added to the total.

Manifest 4488747f726cf58e992a76c8da4d78444c08b74bccddb4d47c62b780ba4fe235, 232.04 seconds.

|Group|Pass|Rate|Fail|Timeout|Error|Crash|Reported subtests|
|---|---:|---:|---:|---:|---:|---:|---:|
|FileAPI|89/114|78.1%|15|4|6|0|1332/1424|
|encoding|1322/1345|98.3%|19|3|1|0|1152072/1152487|
|eventsource|108/111|97.3%|1|2|0|0|154/159|
|fetch|595/777|76.6%|121|30|31|0|9169/10312|
|streams|284/297|95.6%|11|1|1|0|5687/5758|
|url|62/79|78.5%|17|0|0|0|12133/13183|
|websockets|557/914|60.9%|323|14|20|0|1540/1899|
|xhr|345/444|77.7%|56|7|36|0|1760/1912|
|All|3362/4081|82.4%|563|61|95|0|1183847/1187134|

|Group|Pass|Rate|Fail|Timeout|Error|Crash|Reported subtests|
|---|---:|---:|---:|---:|---:|---:|---:|
|.any|599/741|80.8%|131|2|9|0|22638/23033|
|.serviceworker|195/222|87.8%|20|0|7|0|3357/3395|
|.sharedworker|201/233|86.3%|22|1|9|0|3489/3530|
|.window|40/81|49.4%|27|12|2|0|1598/2163|
|.worker|599/742|80.7%|128|4|11|0|19230/19412|
|HTML/XHTML|1728/2062|83.8%|235|42|57|0|1133535/1135601|
|All|3362/4081|82.4%|563|61|95|0|1183847/1187134|

Extended lab as above with category service-workers and 12 jobs: 93/328
(1223/1900 reported subtests, 133 failures, 64 timeouts, 38 errors, zero
crashes; 62.85 s). Includes 52/275 under service-worker, 41/49 under
cache-storage (3 initial connection refusals), 0/4 top-level IDL.
A separate cache-storage-only invocation of the same release gave 44/49
in 5.97 s. Neither that nor any retries substitute for the full results.
The separate 4-ID HTTP/2 redirect run had 4 server startup refusals;
running the wider fetch/api/redirect/ selection reproduced the window
upload failure with the other 3 wrappers passing.

Paired Playwright rerun on this release passed all 16 Chrome-passing page
and 72 Chrome-passing library cases selected below (one upstream skip).
This is a focused check, not a rescore of the 517-ID selection.

    --grep '(NE-024|NE-143|NE-103|NE-105|NE-057|NE-063|NE-064|NE-049|NE-050|NE-106|NE-09[5-8]|RO-084|RO-105|HA-003|HA-028|HA-029|HA-038|har-websocket\.spec\.ts|web-socket\.spec\.ts)'
