# Actions, page outputs and sessions

Use one job to load a page, wait, interact, and read the resulting DOM. A second
job creates a new document and JS runtime, even in the same session.

## CLI

The following example needs only the executable on PATH. The selector in
`wait_for` matches the element added by the preceding click.

```sh
PAGE='<input id="q"><select><option>one</option><option>two</option></select><button onclick="document.body.insertAdjacentHTML(&quot;beforeend&quot;,&quot;&lt;p id=done&gt;OK&lt;/p&gt;&quot;)">Apply</button><div style="height:2000px"></div>'
ACTIONS='[
  {"type":"#q","text":"hey!"},
  {"press":"Backspace"},
  {"select":"select","value":"two"},
  {"hover":"button"},
  {"click":"button"},
  {"wait_for":"#done"},
  {"scroll":{"y":180}},
  {"evaluate":"document.querySelector(\"#done\").textContent = document.querySelector(\"#q\").value + \":\" + document.querySelector(\"select\").value"}
]'
blood-browser render --html "$PAGE" --actions "$ACTIONS" -o result.json
python3 - <<'PY'
import base64, json, pathlib
result = json.load(open("result.json"))
assert "hey:two" in result["markdown"] and "hey:two" in result["html"]
pathlib.Path("result.png").write_bytes(base64.b64decode(result["screenshot"]["base64"]))
PY
```

- `render` defaults to all three outputs. Use `--outputs markdown,html` for
  just those two. The JSON object contains strings under `markdown` and
  `html`, and an object with `width`, `height`, `content_type` and `base64`
  under `screenshot`. JPEG uses the same structure with `--format jpeg`.
  Outputs are made without reloading or running the actions again.
- Single-output commands such as `markdown`, `screenshot`, and `eval` take
  the same `--actions` argument. For a final JS result, use `eval --script`;
  return values of individual evaluate actions are discarded.
- `--json` or `--timings` wraps the result. For `render`, look under `data`;
  timings are microseconds. With multiple URLs, use a separate output per
  URL (`-o 'page-{n}.json'`) or read the JSON Lines envelope on stdout.

## Service

Start `blood-browser serve --port 19235` on the test machine. Set `BB_API`
to its base URL (without a trailing slash). With the server's default local
settings, these requests exercise a cookie across two different jobs without
accessing an external site.

```sh
curl -fsS "$BB_API/v1/render" -H 'Content-Type: application/json' -d '{
  "session":"demo", "url":"https://example.test/a",
  "html":"<p>First</p>",
  "actions":[{"evaluate":"document.cookie=\"theme=dark; Path=/\""}],
  "outputs":["markdown","html"]
}'
curl -fsS "$BB_API/v1/evaluate" -H 'Content-Type: application/json' -d '{
  "session":"demo", "url":"https://example.test/b",
  "html":"<p>Second</p>", "script":"document.cookie"
}'
```

The second result is `"theme=dark"`. The same JSON action array works on
the other page endpoints, e.g. `POST /v1/markdown`. Send `"json":true` or
`Accept: application/json` for an envelope. The service never accepts
`file:` URLs, local jar paths, or internal cache snapshots from clients.

## Action objects

Use a JSON array, not a string containing JSON in the POST body. Up to 1,000
actions run in array order. An error stops the list. Use CSS selectors for
elements. These are browser actions, not desktop input.

| Object | Effect |
|---|---|
| `{"click":"#save"}` | Wait for an actionable element and click it. |
| `{"type":"#name","text":"Ada"}` | Focus the target and type through keyboard events. It does not first clear the field. |
| `{"fill":"#name","value":"Ada"}` | Replace what a text field, text area or editable element holds: focus it, select everything and type. An empty value clears it. As with `type`, `change` fires when the field loses the focus. A number is put in as a whole, without key events. Other kinds of input, such as dates and sliders, are an error. |
| `{"press":"Enter"}` | Send a key to the focused control. |
| `{"select":"#size","value":"m"}` | Choose an enabled option by value, not by label or index. |
| `{"check":"#agree"}` | Click a checkbox or radio button unless it is checked already. Add `"checked":false` to uncheck a checkbox. A radio button can't be unchecked: check another one in its group. |
| `{"hover":".menu"}` | Move the pointer to the element. |
| `{"scroll":{"x":0,"y":400}}` | Wheel by CSS-pixel deltas at the viewport center. Add `"selector":".pane"` inside `scroll` to target a scroller. |
| `{"wait_for":".done"}` | Wait for a matching element to exist. `wait-for` is also accepted. |
| `{"wait_function":"window.ready"}` | Wait until a JavaScript expression is truthy, like `--wait-function`, with the same [limits](#pages-that-never-settle). |
| `{"delay_ms":100}` | Run the event loop for 100 ms. |
| `{"evaluate":"document.title = 'Updated'"}` | Execute JS in the current page; requires JavaScript enabled. |

The initial wait, optional top-level `wait_for`, `wait_function`, and
`delay_ms` all precede the action list. Put a wait **inside** the list if it
depends on an earlier action. Actions do not automatically wait for unrelated
fetches, animations or timers. `timeout_ms` (`--timeout`) bounds the job;
the service also counts queue time. `click`, `type`, `fill`, `check`, `hover` and
`scroll` with a selector wait for their element for as long as the job has left.

## Choosing the initial wait

CLI: `--wait-until settled`; HTTP JSON: `"wait_until":"settled"`.

- `settled` (one-shot default): first do `load`. If a fetch, XHR or module
  is outstanding or just ran, or the page queued a near-term callback
  (for example a timer due within 200 ms, animation frame or idle task),
  the page is finished 200 ms of **page time** after the last application
  data or DOM change, or at once if nothing can run within that time.
  - **Page time isn't waited for.** While nothing outside the page can reach
    a script (no request it could hear, no queued event), its clock jumps to
    the next timer or frame. All of them still run, in the same order and at
    the same page time; `Date`, `performance` and animations agree. So a
    600 ms entrance costs what its frames cost, not 600 ms. While an answer
    is due, time passes as usual.
  - **Endless motion ends the wait.** A place (an attribute of a node, its
    text or its children) that has been changing for 2 s of page time, in at
    least 8 turns, no longer counts as a change, and neither do nodes that such
    a motion makes itself. The same goes for an attribute of like-named siblings
    of which now one and now another is written: out of order, or again after
    they had come to rest. Letters or cards that come in one after the other
    do so in order, and are waited for. New places, more children than a node ever
    had, and application data still do. Finite CSS animations and transitions
    are brought to their end for the picture anyway (`--animations finish`).
  - Writing an unchanged value or editing a detached tree isn't a change.
  - **Answers are waited for by what they can change.** Not at all: beacons and
    fetches with `keepalive` (sent so that the page needn't be there for the
    answer), `no-cors` answers of another origin (a script can't read them),
    fetches whose promise nobody follows, and pictures that no displayed element
    shows or that are a pixel large, unless something listens for their arrival.
  - **All others for as long as the page isn't finished.** It isn't while its first
    screen is empty, covered, or shows a sign that something is loading
    (`aria-busy`, or an element that calls itself a skeleton, spinner or
    loader), while scripts of its own site are on their way, and while it gains:
    40 letters or 5% of the first screen, or 80 letters further down. Otherwise
    150 ms of waiting are enough, and half the time after load at which its last
    content came, if that is more. What then may be missing is what comes on top
    of a finished page: a button, an advertisement, a consent dialog. Only time
    with nothing to do counts, not that in which the page works.
  - A request with no completion after 2 seconds stops holding the snapshot in
    any case; event streams and WebSockets need not close. This is a heuristic: use a
    selector or function to wait for a particular result, especially on slow
    APIs.
  - The whole is bounded by `settle_ms` of page time and the job deadline.
    It doesn't change navigation events or waiting in browser control
    (CDP, WebDriver), which live in real time.
  - The page's clock can be ahead of the real one afterwards, by what was
    jumped over: at most `settle_ms`.
- `settled-virtual`: the same as `settled`. It used to turn on what is now the default.
- `load`: load event and visual resources needed by the requested
  output. It does not wait for unrelated application fetches or nearby
  lazy images outside the viewport. Full-page capture requests lazy images throughout.
- `domcontentloaded`: parsed DOM and deferred scripts. Screenshots
  wait for matching render-blocking CSS but skip outstanding images and unrelated fetches.
- `networkidle0` (`networkidle`): DOM ready and zero outstanding HTTP requests
  for 500 ms. `networkidle2`: allow up to two throughout the same interval.
  These use [Puppeteer's thresholds](https://pptr.dev/api/puppeteer.puppeteerlifecycleevent),
  not an additional fixed delay after load. Persistent WebSockets do not
  count. Prefer a selector or function when polling never stops.

### When a page returns empty text

A page can finish loading with an empty caption and fill it later. Waiting for
the element with `--wait-for` succeeds as soon as it exists. Raising
`--settle-ms` alone does not keep a quiet page open until the text arrives.

Wait for visible text in the element you want, then read it from the same
page. This example runs offline.

```sh
PAGE='<main><p id="caption"></p></main><script>setTimeout(() => { document.querySelector("#caption").textContent = "Evening walk" }, 700)</script>'
blood-browser text --json --html "$PAGE" --selector '#caption' \
  --wait-function 'document.querySelector("#caption")?.innerText.trim().length > 0'
```

The result contains `"content":"Evening walk"`. For a URL, replace
`--html "$PAGE"` with the URL and change both selectors. Checking the
whole body's text can match a menu or loading message too early. If the
element starts with a placeholder, test for the expected text or a state
that marks it ready. Check `content` and `notes` before accepting a result.
A [soft cutoff](#pages-that-never-settle) can return a partial snapshot.
An explicit wait must still match the final document. An unmet selector
returns exit 6 and a false predicate returns exit 5.

## Session boundaries

Service sessions keep a cookie jar and a bounded in-memory HTTP cache across
workers. Choose an unpredictable session ID and send one request at a time:
a concurrent request for the same ID gets 409. Up to 64 sessions are kept,
expiring after 15 minutes idle or on server restart. Only successful jobs
update them. The cache transfers up to 64 recent entries in a 512 KiB snapshot,
honors cache control and Vary, and omits authorization-bearing requests.
Jobs using custom headers, a proxy or insecure TLS skip cache transfer.
Cookies and cached response bodies are not included in the public envelope.

For the CLI use `--cookie-jar PATH` on successive invocations with one URL
each. A missing jar starts empty. The file is private JSON, not a Netscape
file; `--cookie-file` remains a read-only seed. Do not share the jar, put it
in source control, or use one path from concurrent commands.

```sh
blood-browser eval https://example.test/a --html '<p>First</p>' --cookie-jar demo.jar --script 'document.cookie="theme=dark; Path=/"'
blood-browser eval https://example.test/b --html '<p>Second</p>' --cookie-jar demo.jar --script 'document.cookie'
```

## Pages that never settle

`--settle-ms N` (service JSON: `"settle_ms": N`) defaults to **5000 ms**.
It accepts 1–3,600,000. It is an upper bound on page-controlled work, not
a delay added to successful loads. The same rule applies to every output,
including the combined render:

1. Finish as soon as the chosen condition holds. The explicit load wait does
   not drain long-lived timers or insist on a quiet network.
2. For explicit waits beyond DOM ready, allow the initial requests and required
   load blockers to finish. Once only script work remains, bound retries by
   wall time. A polling promise cannot extend that budget forever by starting
   a new request before the previous response finishes. A script or microtask
   checkpoint that never returns to the parser is also limited to one
   settlement budget, even before DOM ready. A requested sleep on a quiet
   page is not a retry loop.
3. At the soft limit, page callbacks stop. A passive snapshot can still
   succeed with the note `page did not settle`. Required waits must match
   the final state. If the cutoff prevents the next action from running,
   the job fails with a timeout (exit 5). A final eval can still read the
   document. An eval that overruns its own soft limit returns JSON null.
   The note appears on stderr for plain CLI output, in `notes` for JSON
   envelopes and in the service's `X-Blood-Note` response header.

`--timeout` / `timeout_ms` is still the hard job limit. A slow stylesheet,
image or initial request is not a script timeout. If the hard deadline wins,
normal timeout handling applies; there is no guarantee of a partial result
from a worker killed by the supervisor. Set the hard deadline high enough
for network time, script time and encoding.

```sh
blood-browser markdown --settle-ms 150 --html '<p>Already here</p><script>function f(){Promise.resolve().then(f)} f()</script>'
```

The example prints `Already here`, reports the settlement note and exits 0.
Run `node tests/page/settle.mjs /path/to/blood-browser` for the CLI and
service checks, including a stalled subresource.

Run `node tests/page/settled.mjs /path/to/blood-browser 5` for local
post-load data, module, XHR, long-poll and stream regressions plus paired
wall-time measurements against explicit load. The polling fixture uses a
500 ms settlement budget.

`node tests/page/settle-turns.mjs PATH` compares final texts with an
explicit networkidle wait, including a split streamed body, a late reader,
an async import after fetch, a rejected request, and the third tick of an
interval. An ordinary silent fetch is **not** known to be a beacon; it
can still take 2 s. A poll that continually starts new requests with JS
callbacks still uses the soft budget. The default wait is not a guarantee
of application readiness: use a specific predicate when the final state
is known.

### Measuring the end of one-shot work

With `--timings`, `settle span` is the extra period after the initial
load wait. `settle DOM tail` measures wall time since the last recorded
mutation (or the start of settlement if none); `settle render tail`
also counts completion of stylesheet, image and font requests. These
are overlapping diagnostics, not a second total or an assertion that
every mutation affected output. They cannot see every paint-only update.
`settle data`, `settle frames`, `settle intervals`, `settle tasks`,
`settle queued` and `settle other` identify possible producers at pump
entry. A callback can start a different kind of work. `virtual advance`
counts the page time that was jumped over, not elapsed time. With
`BLOOD_LOAD_TRACE=1`, `turn.N.stirred.PART.NODE` names the place that renewed
the quiet window in a turn and `turn.N.motion` a turn that changed only places
in endless motion.
`node tests/page/virtual-settle.mjs PATH` exercises both clocks, timer order,
a frame callback, real local HTTP and the explicit-delay guard.

### The callback that crosses a deadline

A slow callback can run past the end of settlement. A second timer due
**before** that boundary shouldn't disappear because the first callback
ran more slowly this time. Check already-due alarms, for at most the
initial number of queued alarms or 16 turns, whichever is smaller.
Continue to honor the soft cutoff and job deadline. Don't sleep to reach a
future timer. Live network responses are never sorted to force a particular
winner of a promise race.

`node tests/page/turn-order.mjs PATH` uses local delayed responses, an
overrunning script, mutation observation, idle work and frame callbacks.

### What was running at a limit?

In a one-shot `--timings` result, `task script`, `task network`,
`task frame`, `task platform`, `task timer`, `task idle`, `task event`
and the other task names break down the inclusive script timer by
entry point. A frame includes observer delivery, animation work and
synchronous style and layout. A platform callback may be a delivered
message, a worker, a timing observer or another platform task. These
are elapsed timings, **not** exclusive JS CPU. They don't say what
happened inside a turn; do not sum nested rendering and the inclusive task.

The `cutoff` stages are timestamps in microseconds since page creation.
`cutoff script` indicates a single-turn cap, `cutoff settle` the
post-load budget, and `cutoff job` the job deadline. A suffix names
the active task or a pending microtask checkpoint. `cutoff waiting`
indicates the scheduler reached the limit between callbacks, with a
possible producer, not proof it caused the delay. A reported exception
is not always a stop: check the loader note too.

### Transport timing

`BLOOD_LOAD_TRACE=1` with CLI `--timings` also emits
`wire.ID.GROUP.SOCKET.RANK.PARALLEL.REUSED.RESUMED.CROSS.H2.HOPS.PHASE`.
Phase timestamps are microseconds since page creation: queued request,
connection opening, DNS completion, TCP connection, transport ready,
request dispatch, response head. Pool setup may precede the request; use
the connection setup spans only once. The request id can span redirects;
the final connection doesn't describe earlier hops. These are I/O-loop
timestamps, not packet timestamps. Only successful heads carry them.
`node tests/page/wire-clock.mjs PATH` checks connection reuse and
concurrent H2 streams against an isolated fixture.
