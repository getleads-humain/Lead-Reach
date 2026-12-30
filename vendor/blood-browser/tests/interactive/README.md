# Interactive fixtures

From the repository root with Node 24, Chrome, npm and the Blood CLI:

```sh
(cd tests/interactive && npm ci --ignore-scripts --no-audit --no-fund)
NODE_ENV=production node tests/interactive/generate.mjs
timeout 240 node tests/interactive/run.mjs chrome
blood build app.main -o /tmp/bb
timeout 240 node tests/interactive/run.mjs blood /tmp/bb candidate
node tests/interactive/run.mjs score - candidate '^calendar-|^tabs-'
```

Everything generated goes under out/interactive/. Regenerate **and** recapture
Chrome after changing fixtures. The last two commands take an optional regex
on the ID; use distinct output labels when comparing binaries. JOBS defaults
to 4. Each JSON capture holds the text, rectangles (CSS pixels by DOM path)
and live widget state alongside the PNG. The manifest lists inputs in order.

Ten families × 20 pages each = 200 pages. The stacks are native HTML,
Bootstrap CSS, compiled Tailwind, Material UI, Ant Design and Headless UI.
The latter three use React server rendering of the actual control components,
with styles included in the documents. This tests browser behavior with
these libraries' markup, **not** React hydration or their JS runtimes.
Every stack uses ordinary DOM listeners for the local interactions. Variants
change viewport, content, density, actions and outcomes. No live sites,
credentials or external resources are involved.

The two states are independent loads of the same HTML. Both browsers run
the same scripted DOM activation and value/input/change sequence for the
second state (not physical pointer/keyboard dispatch). Chrome uses the lab's
headless CDP driver. Blood uses the screenshot API with evaluate actions;
the last action relays the probe through the document title so its data
comes from the visual page itself. No additional text-only load.

Each state must pass all three lab thresholds (99% visual, 99% normalized
text trigram similarity, 95% of element rectangles within 1 CSS pixel on
all four coordinates) plus exact widget-state equality. Failed candidates
score zero; failed references invalidate the comparison. Rows are in
LABEL-scores.json. The means include backgrounds and should not be read as
pass rates. Geometry includes elements with zero bounds and hidden content.

The runner also reports the number of pages passing in **both** states
and exact innerText matches (including line breaks) separately from the
normalised text check. It encodes the probe before assigning the title
so title whitespace collapsing won't change strings. A regex subset does
not overwrite the full scores. Chrome must complete without uncaught
exceptions and every action sequence must change the reference text,
state or rectangles.

## Comparisons

Measured on Linux x86-64, Node 24, Chrome 151.0.7922.108. Use the same
reference captures and the same harness for both revisions, varying only
the executable. These are quality tests using `blood build app.main --dev`,
not release speed measurements. The Chrome pass took 123.77 s with four
jobs. Baseline `98778ba9` is the integration revision used by the fixes
before the next upstream merge. It supersedes the earlier development
baseline (251/400 on `2156bfd6`).

| Revision | Visual | Text | Rects | Widget state | All before | All after | Both states | Exact text |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 98778ba9 | 296/400 | 400/400 | 272/400 | 400/400 | 130/200 | 124/200 | 118/200 | 280/400 |
| ed27a641 | 400/400 | 400/400 | 400/400 | 400/400 | 200/200 | 200/200 | 200/200 | 400/400 |

The matching comparison runs took 12.11 and 14.10 seconds respectively,
including scoring. The mean visual score rose from 95.50% to 99.80%,
not pixel identity. Normalised text was already at threshold; counting
exact matches caught extra breaks around form fields.

The largest differences were grid controls shrinking to their intrinsic
widths, centered table headings despite inherited alignment, missing
modal backdrop/placement, and skipped content geometry in closed details.
The remaining failures involved subpixel collapsed borders, zero-advance
line content, native select surfaces and transparent input frames. The
engine changes are general rendering and DOM behavior, not fixture rules.
After the upstream layout merge we use its separate closed-disclosure
formatting context, rather than doing an extra query-time layout. The
text walkers still skip the closed content for rendered text but preserve
it in unstyled Markdown conversion.

Release verification after merging c4299717: `8153a0bd`, Linux x86-64.
The release commands above passed 400/400 states (200/200 paired pages)
in 5.37 s with cached Chrome references. Every rectangle was within 1 CSS
pixel, all 400 innerText strings and control states matched exactly, and
the mean visual score was 99.80% (minimum 99.06%). The remaining pixel
differences include text rasterization and native control painting. No
candidate page reported a script or resource diagnostic. On the same
engine sources, `blood check` passed and `blood test --all-reaching`
passed 1,205/1,205 in 166.33 s. The release executable also passed
`node tests/smoke/smoke.mjs /tmp/bb --js` (36/36 in 0.75 s).

## Real CDP input

Generate the same 200 documents first, then from the repository root:

```sh
timeout 240 node tests/interactive/input.mjs chrome
timeout 240 node tests/interactive/input.mjs /tmp/bb replay
node tests/interactive/run.mjs input-score - replay
```

This separate run serves only generated files over loopback. Each browser
gets a fresh target and context per page; **before and after are the same
document**. The Chrome pass measures target centers as controls appear
(including dialogs and submenus), records CDP mouse move/press/release and
keyboard down/up packets, and rejects reference cases with no changed text
or widget state. Fields use keystrokes, not value assignments. Native
selects are reached by Tab and navigated with arrows, not by opening an
OS menu. Blood receives the recorded packets at exactly the same viewport
coordinates, not coordinates recomputed from its own layout. Runtime
evaluation reads geometry, text, state and focus only. There are no DOM
click calls, event dispatch scripts, retries or waits for the desired
outcome. This exercises the wire protocol, not the Playwright library.

Artifacts live in out/interactive/input, separate from the DOM run. Focus
is a separate diagnostic (id of the active element at capture, possibly
empty); the overall score uses the same four thresholds as the DOM run.
The optional trailing regex on both the replay and its score selects IDs.

### CDP input measurements

Linux x86-64, Chrome 151.0.7922.108 (headless), four jobs. All 200
Chrome traces had observable changes, with 400 valid screenshots (71.26 s).
All comparisons below use that single set of traces and Blood development
builds. Times include process startup; they are test durations, not
browser benchmarks.

| Revision | Before | After | Exact text | Live widget state | Geometry | Focus id |
|---|---:|---:|---:|---:|---:|---:|
| 86622f77 | 200/200 | 169/200 | 380/400 | 380/400 | 380/400 | 396/400 |
| 6334f434 | 200/200 | 189/200 | 400/400 | 400/400 | 400/400 | 400/400 |
| 487e087a | 200/200 | 200/200 | 400/400 | 400/400 | 400/400 | 400/400 |

The baseline replay took 4.09 s + 2.89 s (two disjoint subsets); the
second took 13.28 s during compilation. Keyboard navigation of single
selects, current editor and option values in paint, modal hit ordering,
and focus handoff accounted for the behavior differences. Eleven visual
misses remained in Material controls under the pointer. A separate local
probe found that headless Chrome reports no hardware pointer or hover
capability even when CDP is actively dispatching mouse events. Emulating
touch changes pointer to coarse without enabling hover.

The last replay used the headless target media defaults and the same
1,050 mouse and 1,376 key packets as the earlier runs. It took 5.48 s
plus 4.33 s to score. Mean visual agreement was 99.88%, minimum 99.44%;
all measured rectangles were within one CSS pixel. The targeted Blood
tests passed 132/132 and smoke with JS passed 36/36. This is coverage of
the generated interactions only, not a Playwright compatibility claim.

Filter grammar is deliberately restricted: literal text, `|`, and optional `^`/`$` anchors are supported (for example `^calendar-|^tabs-`); other regex operators are literals.
