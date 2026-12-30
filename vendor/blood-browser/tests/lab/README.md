# Browser test lab

Run from the root with Node 24, Python 3, OpenSSL, curl, Git and
`google-chrome` (tested with 151.0.7922.108). No npm install for the
runners. All large files, external sources, keys, build outputs, screenshots
and results live under **`$BB_LAB`** (default `~/.cache/bb-lab`, outside
git). Use an absolute path. Don't run builds or recordings concurrently with
tests on that cache.

## Start here

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood pkg fetch
blood build pkg/app -o /tmp/blood-browser
export BB_BIN=/tmp/blood-browser
tests/run lab                       # fast unit, CLI adapter and network tests
tests/run refs                      # fonts, local apps if missing, Chrome references
tests/run compare --category grid --limit 8
tests/run compare --jobs 6 --out "$HOME/.cache/bb-lab/report"
tests/run wpt --only dom/nodes/CharacterData
```

On the worker Ubuntu image, `tests/lab/setup.sh` uses apt downloads and sudo
to install the shared Noto fonts. Run once before comparison on each VM.
For an already prepared machine, **`tests/run chrome`** alone makes all
missing references for installed corpora. `tests/run compare` does that
automatically before starting the candidate. `CHROME` overrides the executable.
Capture a single local URL without the corpus:

```sh
tests/run chrome --url http://127.0.0.1:8377/ --width 960 --height 620 --out /tmp/one
```

Use `--category` (comma-separated, e.g. gen,site,grid,apps,app-react,recorded),
`--only` (ID substring), `--limit` (even sample), `--shard 2/5` (1-based,
hash of ID), `--jobs`, and `--force` to replace references. Selection happens
before sharding. Each reference directory has ref.png, ref.html (outerHTML),
ref.txt (innerText) and ref.json (title, console, exceptions, scroll size and
rectangles). `refDir` in chrome.mjs resolves the key from content hash, viewport,
wait, shot, media, capture format, installed fonts and Chrome version.

## Corpora

* `node tests/corpus/generate.mjs` writes 1,500 deterministic pages and an
  index. Includes non-UTF8 bytes, standards and quirks documents, responsive
  sites and large DOMs. The small synthetic decoder inputs are *not*
  screenshots. See [Lato-OFL](../corpus/Lato-OFL.txt) for the font subsets.
* `tests/run apps` runs npm ci against the committed lock in the cache.
  Rebuild after changing fixtures (`--reuse` skips installation). React, Vue,
  Svelte, Preact, Solid, Angular, Lit, Alpine, htmx and jQuery use esbuild;
  Next uses static export, Nuxt generate, Astro build. Two hash routes per
  app, desktop and narrow. Pages fetch six posts from /api/posts or swap
  local htmx fragments. A server-rendered shell alone cannot satisfy the wait.
* **Opt in once on one machine:** `tests/run record` visits the 367 public
  URLs in urls.txt, many sites at once but each host one request at a time,
  two seconds or its crawl delay apart (about four minutes; 305 recorded).
  Every host's robots.txt is checked first, also for styles, fonts and images
  on other hosts; unreadable rules mean no. No login, cookies or JS execution.
  Two redirects at most for the page, 24 requests per site, 4 MiB per body.
  A site's directory marks the visit, even a failed one, so nothing is asked
  twice; blocked or oversized resources are missing. Never commit archives.
  `tests/run chrome --category recorded` then uses only the local static
  replay at HOST.localhost, not the live site. It's a snapshot, not an
  authenticated or interactive reproduction. Public bytes can change.
  Distribute the cached corpus privately, **not** by revisiting per shard.

## Text antialiasing: grayscale, final

References show **grayscale text with slight hinting**, and so do our
screenshots. This is a settled decision: don't
change it here or in `screen_paint` (pkg/engine/web/page_render.blood).

- Chrome draws subpixel (LCD) colour fringes on our VMs only because this
  sandbox image's desktop fontconfig sets `rgba=1`. Servers normally don't.
- The owner's 1,986 production screenshots are grayscale: 0.6% reddish glyph
  edges in the median page, against 99% with LCD on.
- Fringes hurt OCR, scaling and JPEG.

`cdp.mjs` runs Chrome with `--disable-lcd-text` and a font configuration that
says `rgba=none`, so the machine's settings don't matter; slight hinting is
Ubuntu's and Debian's default. The engine's LCD path stays as an option
(`--text-aa lcd`), off by default and never chosen from the machine.

## What a result means

`tests/run compare`, `wpt` and `test262` write one JSON object on stdout.
Progress goes to stderr. Completed runs return zero even when pages fail:
check passed vs total, and WPT unexpected. Each writes results.json in a
new results directory or `--out DIR`; use a fresh directory per shard.
compare also writes index.html with the worst 40 pairs (`--worst N`).
Use `--bin PATH` or BB_BIN (default blood-browser), `--timeout MS` per
invocation. Signal/trap, timeout, nonzero exits, invalid output and reference
errors never count as a pass. shotMs is the screenshot command, ms includes
probe and scoring; this isn't a benchmark.

Chrome uses a fresh context, fixed generic fonts, UTC, sRGB, device scale 1,
load, network quiet, an optional predicate, fonts and two frames. Finish
finite web animations, cancel endless ones. No clock or random overrides;
animated raster frames and races between independent callbacks can vary.
Full captures stop at 5,000 CSS px. Blood runs screenshot --json for PNG
and notes, then eval on a **second** load for text/title/rectangles, and the
text command, used only where scripts can't tell. Pages go through the
engine's own `serve`, which gives the same answers as one process per page at
over twice the speed; `--direct` starts the CLI for each instead. A page that
crashes the service is repeated on the CLI for the trap's message. The
first 3,000 body elements are compared by DOM path, skipping nonvisual script,
style, template, noscript and SVG descendants. Visible differences matter:

* at least 99% matching pixels, the same dimensions (a mismatch fails, but
  is still scored, over the union of both), weighted luma/chroma
  distance on white, moderate coverage differences ignored only between
  stable darker/lighter neighbours;
* at least 99% character-trigram Dice after whitespace and NFC normalization;
* at least 95% rectangles with all four coordinates within 1 CSS px;
* same title and exception classes with multiplicity (some tests throw).
  Both exception lists and CLI notes remain inspectable.

Controls: `tests/run compare --engine chrome` uses a fresh Chrome against
cached Chrome. `--engine damaged` replaces body content, color and title
before the second capture. Neither measures Blood.

## Network fixtures for net

```sh
tests/run server --port 8377 --tls-port 8378
tests/run proxy --port 8390
```

Loopback only. Generate pages first. GET /x/ lists modes, including
/x/delay/100, /x/hang-body, /x/reset, /x/redirect/3, /x/status/503,
/x/encoded/br, /x/bomb/1, /x/script-loop and /ws/echo. Use bounded clients.
The first JSON line maps TLS variants to ports and gives the CA file;
trust it only in the test client. The proxy command prints URLs (including
percent-encoded fixture credentials) for HTTP, TLS to the proxy and SOCKS5,
plus refusal/hang modes. only-via-proxy.lab resolves at the proxy. The
proxies forward requests: use only local targets. Programmatic users can
import serve() and proxies() for ephemeral ports, and must close both.

## Reading and comparing runs

```sh
tests/run report DIR                       # rates by category, as Markdown
tests/run report DIR --baseline OLD-DIR    # what newly passes, and what broke
tests/run report DIR --causes --kind harness --top 30
tests/run report DIR1 DIR2 --save FILE     # join shards into one baseline
```

DIR is a runner's `--out` or a fleet directory. `--causes` groups failures by
their message with numbers and URLs removed, each with its shortest example.

## Guarding main

`tests/run guard --bin BIN --base origin/main` fails when a build loses WPT
files that always passed (the list is tests/lab/guard.txt). `tests/run culprit
IDS GOOD..BAD` finds the merge that lost each of them. It keeps its builds and
answers under $BB_LAB/bisect, so an interrupted run goes on where it stopped.

## WPT

`tests/run wpt` checks out the commit in wpt.json (about 900 MB, sparse),
builds the suite's own manifest and runs its own server, wptserve. So
`.any.js` wrappers, workers, variants, `.sub` files, Python handlers, HTTPS and
fuzzy matching work as upstream. The first run adds the suite's names to
/etc/hosts with sudo. `--list` prints the selection. Narrow it with `--kind
harness,ref,crash`, `--category css/css-grid,dom`, `--only TEXT`, `--limit N`
or `--ids FILE` (one id per line, to repeat part of a run).

Left out, and counted under `excluded`: files that need testdriver, tentative
ones, and the directories under `skip` in wpt.json, each with its reason.

* **harness**: passes when the harness reports OK and every subtest passes.
  wpt-report.js replaces testharnessreport.js. Time limits are 5 s, and 20 s
  for files marked long: half and a third of upstream's.
* **ref**: compares two pictures by the candidate itself, 800×600, exactly or
  within the test's fuzzy range, never with Chrome. `blank` counts passes that
  are empty on both sides. References of references aren't followed.
* **crash**: passes when the page gives a picture.

Use `--engine chrome` only as a control. In wpt.json, `expectations` maps an id
to a status (fail, timeout, crash or error). An expected failure is still a
failure. Never add blanket expectations: compare with a baseline instead.

Files that ran out of script time run once more with little beside them, since
a busy machine alone can cause that: `retried` counts them.

`--harness-jobs` is how many files wait at once. It's bounded by free memory:
192 page processes once took a 16 GB machine down. Three local shards with
`--jobs 4 --harness-jobs 30` run all 50,900 files in about five minutes.

## test262

`tests/run test262 [PATH...]` wraps tests/test262/run.py with the same shards
(from 1), JSON and reports. Every variant counts, `--full`. It lists failures,
not passes.

## Fleet

Prepare the **same clean commit**, binary and dependencies on each host.
Prewarm WPT and generate pages before concurrent runs sharing a home.
Copy identical optional app/recorded caches: independent builds can differ
in generated IDs. Don't pass secrets in arguments: the command is recorded.

```sh
tools/fleet --hosts local,local --no-update -- tests/run compare --category gen --limit 20 --bin /tmp/blood-browser
tools/fleet --hosts worker1,worker2 -- tests/run wpt --bin /tmp/blood-browser
```

Use SSH aliases or local. Remote checkout is ~/blood-browser
unless --dir is set. Fleet appends --shard i/n and requires exit 0 with
JSON integer passed and total. Optional results must contain one unique id
per row. Our runners also report commit, selection count and manifest hash.
Fleet rejects inconsistent inputs or partial commands, stores raw shards,
logs and combined JSON under $BB_LAB/fleet and appends the measured rate
to [CONFORMANCE](../../docs/CONFORMANCE.md) unless --no-update.

### Static viewport triage

```sh
tests/run compare --category gen --viewport 1280x720 --visual-only --bin /tmp/blood-browser
```

The viewport override is shared by chrome and compare. It replaces each
fixture's dimensions and requests a viewport shot, not a document crop.
The explicit visual-only control checks **only** the 99% pixel agreement
gate. It still includes script fixtures; it does not ask a scriptless engine
to evaluate readiness predicates on those pages. Chrome reference predicates
still apply. No text, script or geometry conformance is inferred. meanVisual
and medianVisual use scored image pairs; the pass rate includes all failures.
Use --keep to retain every candidate PNG. For parallel cold-cache preparation,
start the identical selection with tests/run chrome first and pass --wait-refs
SECONDS to compare, which then consumes completed entries until that deadline
rather than launching duplicate captures.

### What a person would notice

A page passes at 99% of its pixels with an icon missing. After a run with `--keep`,
`node tests/lab/eye.mjs --out DIR --status pass --top 60` ranks local patches that differ,
by size and strength, whatever the page's score, and writes each pair to DIR/eye. It averages
8 px cells, so antialiasing cancels out. It judges nothing: look at the pictures.

### Repeating the failure analysis

After a group of merges, rebuild the release binary, run the common viewport
control with --keep, and check the same binary against feature removals:

```sh
export BB_BIN=/tmp/blood-browser
blood build pkg/app -o "$BB_BIN"
dir="${BB_LAB:-$HOME/.cache/bb-lab}/$(git rev-parse --short HEAD)-720"
tests/run compare --category gen --viewport 1280x720 --visual-only --keep --out "$dir" > /tmp/summary.json
tests/run triage --out "$dir"
tests/run minima --out "$dir/minima" > /tmp/minima.json
```

triage checks one feature at a time on failed generated pages. Its table
ranks cases where removing that feature leaves the Blood pixels unchanged,
changes at least 0.1% of the Chrome viewport and improves cross-browser
agreement by at least 0.1 percentage point. Check triage.json for evidence.
An affected page can have other faults; counts overlap and do not predict
how many tests a fix will flip. Explicit JS cases only participate in the
script removal experiment. No production code is instrumented. minima.json
holds tiny independent HTML cases; the runner adds a standards doctype
except for IDs starting with quirks. Coordinates in its output are inclusive
bounds of pixels with at least one channel below 244. Keep the score history
in docs/CONFORMANCE.md, and update any failure ranking only after
checking that the reductions still reproduce.

Add --with-text to Blood --visual-only to measure the CLI's extracted
text against Chrome innerText and compare titles even without scripting.
These are secondary diagnostics: text differences, absent text results and
textErrors are separate from the visual gate. meanText only averages
available measurements. This mode does not pretend to measure geometry.

### CSS standards inventory

`tests/run wpt --css --list` uses the same pin and static-HTML eligibility
rules but a separate sparse checkout under `$BB_LAB/wpt-css`. It descends
into subdirectories (except support, resources and reference trees), including
container queries and @scope. At this revision the scoping suite lives in
css/css-shadow, and registrations live in css/css-properties-values-api.
Run `tests/run wpt --css --jobs 10 --timeout 2000 --bin BIN --out DIR`.
For a breakdown:
`jq '.results | group_by(.category)[] | [.[0].category, (map(select(.pass))|length), length]' DIR/results.json`.

For a separate timing diagnostic, add `--waiting` to `wpt --css`. This selects
only the inventory's reftests mentioning `reftest-wait`, dispatches
`TestRendered`, and waits for the class to clear as in the main WPT runner.
Compare these pages as a group, not by choosing the better of two captures.
The default static figures remain unchanged.

### Grayscale capture and full-page references

Use the lab Chrome (grayscale, slight hinting) and the engine's default
grayscale output. Do not mix in cached LCD references. Format 8 for full
shots captures horizontal overflow too, bounded to 5,000 CSS pixels per
axis (at least the original viewport). The width is the scrolling
element’s, not the width of an independently scrolling child. When that rectangle
is the current viewport at the origin, use a viewport capture: asking
Chrome 151 to capture *beyond* the viewport in that case can displace
RTL content out of frame. An independent geometry and pixel reduction is
in capture_extent.test.mjs. Wide, tall or already-scrolled full pages still
request a clip from the document origin. Viewport references stay at
format 6. The pixel metric and equal-dimensions requirement are unchanged.
