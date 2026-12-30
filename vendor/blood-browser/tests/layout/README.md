# Layout geometry lab

Run from the repository root with Blood on PATH, Node 22+ and Chrome.
The probe uses the real HTML parser, CSS engine, FontDb and layout.run. The
Chrome side uses tests/lab/cdp.mjs. Neither side gets the other's styles or
geometry. These are **static layout** checks, not paint, JS or resource-loading
tests. Prefer self-contained UTF-8 documents with inline stylesheets. The
probe loads Linux Liberation, DejaVu Sans and Droid Sans Fallback faces when installed and otherwise relies on
the engine fallback. The viewport defaults to 800 × 600 CSS px at scale 1.

```sh
blood pkg fetch
blood build layout.probe.main -o /tmp/layout-probe
node tests/layout/compare.mjs
node tests/layout/compare.mjs --only legacy --verbose
LAYOUT_WIDTH=1280 node tests/layout/compare.mjs --only nested-grid --strict
node tests/layout/compare.mjs path/to/local.html --verbose
node tests/layout/compare.mjs --bench
blood test pkg/layout --release
blood test pkg/layout -k 'mixed layout' --seeds 0:2000
```

Set LAYOUT_PROBE for another binary. Use --shard i/n (zero-based) for a
subset, --only GROUP or --only CASE to reproduce a generated case, --verbose
for each mismatch and --strict for nonzero exit on differences. All elements
are compared in document order, including html, head, body and elements that
generate no box. Tag and all four of x, y, width and height must agree (within
1 CSS px each). Missing/extra elements count as mismatches. Tree.page_rect
doesn't include paint transforms.

## Paired document modes

Run `node tests/layout/compare.mjs --only quirks --strict` and repeat with
`--only standards`. The [40 sources](quirks.mjs) cover the
[Quirks Mode standard](https://quirks.spec.whatwg.org/) and Chrome's
legacy HTML behavior. We omit the doctype, then add the HTML doctype to
the same input. A fresh Chrome page separates the two groups; compatibility
mode is checked when collecting references. The probe passes the parsed
document mode into stylesheet parsing, including unitless lengths.

For broken images run both `--only broken-quirks` and
`--only broken-standards`. Each mode has 144 cases that vary the source,
label, display and declared dimensions. The invalid data URL requires no
network. Use `--only flex-icon` for 90 SVG sizing cases in flex containers.

## Grid sizing matrix

Run `node tests/layout/compare.mjs --only track-columns --strict` and
repeat for `track-rows`, `track-pairs` and `grid-label`. The [generator](grid_tracks.mjs)
combines 0, px, %, auto, min-content, max-content, fit-content() and fr
as both arguments to minmax(), plus all eight standalone forms. It uses
min-content, max-content, and two definite sizes on each axis. Invalid
declarations (fr minima and nested fit-content()) test the implicit auto
fallback, not support for a nonstandard track grammar. A second sweep
places the tracks next to one another, adding partial and multiple flex
factors and bounded or flexible maxima (14 × 14 × 4 × 2). The label cases
check zero-minimum auto tracks inside inline-flex buttons, links and divs,
with empty or fixed-width leading tracks and both ordinary and nonshrinking
auto flex bases.

## Thai word data

After the font package supplies cluster-safe breaks, layout refines Thai
runs using a suffix-sharing trie. Regenerate with
`python3 -B tools/gen_thai.py path/to/thaidict.txt`. The generator pins
the Unicode ICU 78.1 dictionary by SHA-256 and can download that file
when no path is given. Only the word data is used; segmentation runs in
Blood without any ICU library. See [license](../../UNICODE-LICENSE.txt).

## Web-platform-tests

```sh
node tests/layout/wpt.mjs --fetch
LIMIT=5000 node tests/layout/wpt.mjs --pixels
```

The first command prepares a dedicated sparse checkout at ~/.cache/layout-wpt
and samples up to 100 documents per family. The pin comes from
tests/lab/wpt.json. Set WPT to another clean checkout at the same revision
and omit --fetch to reuse it. The second command covers all currently eligible
cases: static HTML match reftests, excluding scripts, external stylesheets,
Ahem, images and other unsupported inputs (see wpt.mjs for the filters).
The rectangle score compares **rectangles against Chrome**, not the WPT
reference images or testharness verdicts. If Chrome fails twice, every engine rectangle
for the document counts as a miss. A probe crash fails the run.

--pixels also requests a byte-for-byte comparison of the two rendered RGBA
buffers in every eligible, single-match HTML pair. --pixels-only skips Chrome.
Use SUITES=css-grid,css-tables to restrict directories. --verbose prints the
file paths of failures; --strict exits nonzero on any difference. For iterations
on the same machine and browser, set LAYOUT_CACHE to a fresh temporary
directory to reuse Chrome geometry, including any failed references. Discard
it after changing browser, fonts or environment. It is not used by default.

See [the twelve-directory comparison](../../docs/CONFORMANCE.md#layout-static-wpt-geometry-and-exact-reftests-2026-12-24)
for the current methodology and results.

## Historical measurements at 2bb787f

Chrome 151.0.7922.108, release probe, December 24 2026:

| Set | Matching rectangles | Entire documents |
| --- | ---: | ---: |
| Generated + regressions + lab minima | 4,288 / 4,291 | 584 / 587 |
| css-flexbox | 10,637 / 11,763 | 491 / 680 |
| css-grid | 21,884 / 31,244 | 721 / 1,108 |
| css-tables | 1,645 / 2,183 | 57 / 104 |
| CSS2 | 3,126 / 3,676 | 152 / 235 |

Chrome timed out twice on each of the two subgrid/line-names-parent-auto-repeat
references. Both are included as failures. The three generated failures
(legacy-3, legacy-8, legacy-13) are CSS text-align:center inherited through a
table. The UA reset to start correctly stops legacy HTML centring from
propagating to cells but also stops ordinary CSS inheritance.

--bench runs layout 15 times after one warm-up on 5,000 blocks each with
one distinct line of text (10,003 boxes and 5,000 glyph runs). It excludes
HTML, CSS, font file loading, paint and dropping the resulting tree. Median
4.40 ms, minimum 4.04 ms on an 8-vCPU Linux VM. This is not an allocation-free
result: there are still buffers per shaped run and temporary grid/table vectors.

## Boundaries

* Box generation uses an explicit stack and flattens deep descendants at
  MAX_DEPTH, rather than recursing through 10,000 levels. The deep-tree test
  checks that the descendants remain addressable, not exact geometry past the cap.
* Grid placement caps each axis at 1,024 tracks. Subgrid inherits track sizes,
  gaps and names, but not all parent intrinsic contribution semantics.
  Grid lanes, orthogonal sizing, complex baselines and some automatic table
  widths remain incomplete.
* Ruby handles a simple base and annotation. Vertical layout projects geometry
  but doesn't rotate glyphs. Multicolumn flow breaks at line or child
  boundaries, not within arbitrary nested blocks. Native widget metrics are
  estimates. Tree.scroll_to reapplies sticky and fixed offsets; callers must
  use it rather than changing scroll fields directly.

## Multi-section site geometry

Run the real loader, page geometry APIs and screenshot path, separately from
glyph/pixel comparisons:

```sh
blood build layout.sites.main -o /tmp/site-probe
node tests/layout/sites.mjs /tmp/geometry.json
node tests/layout/sites.mjs /tmp/shop.json site-shop
```

SITE_PROBE selects the executable. The last optional argument is a generated
site category. Use a fresh output pathname for each environment. Chrome
references are cached next to the file as .chrome; remove the cache after
changing fonts, browser version, templates or viewport. Inputs are served
by the local lab server. The JSON stores expected/actual scroll dimensions
and path-keyed rectangle lists, plus the actual bitmap width and height.
The shotSize column compares dimensions with the lab's capture policy,
wrongSize counts scroll errors over 1px, and dy is the sum of absolute
height errors in CSS px. Missing paths are failures. This tool does not
compare bitmap contents. See docs/CONFORMANCE.md for results.

## Website reductions

After building the same site probe, run `node tests/layout/website.mjs`.
It serves synthetic pages and a local SVG on a temporary loopback port;
no site checkout, recordings or third-party network required. It compares
the loaded page's DOM rectangles against Chrome within 1 CSS px. For
scroll ports it additionally requires exact scrollWidth and scrollHeight.
The separate apps/web integration run measures scripts and pixels too.
## Rounding at intrinsic boundaries

`node tests/layout/rounding.mjs` generates 400 seeded toolbar groups,
each with two to four block wrappers around atomic inline-flex links.
It runs the same groups under five different shrink-to-fit parents and
checks **both** Chrome and Blood for wrapping and unequal link/wrapper
widths, without the usual 1 px tolerance. A separate native property
checks the parent also equals the sum including gaps:

```sh
blood test pkg/layout -k 'keep atomic labels' --seeds 0:400
```

Quantize text to 1/64 px at the intrinsic boundary, not after each glyph,
and never round an already sized atomic box up again at flex placement.
The inline break tolerance is one layout unit; increasing it can hide
drift on short rows but not on longer rows.

### Cold layout memory

Build the release probe as above, then run `node tests/layout/memory.mjs`
(optionally pass the number of repeated elements, default 20000).
Each case uses a fresh process. Sizes are bytes. Compare `allocated`
(cumulative allocations during layout) separately from `peak`
(process peak RSS including parsing, styling and fonts) and the resident
samples immediately before and after layout. The hidden case distinguishes
storage reserved for DOM nodes from storage touched for actual boxes.

### Percentage heights through flex items

Run `node tests/layout/percentage.mjs BIN` with the release browser.
The 60 cases share one page; Chrome and
Blood load a data-URL SVG with a 3:1 intrinsic ratio. Compare both image
and wrapper offset dimensions across nested percentages, max-height,
border-box padding, and auto and absolute heights. The ordinary geometry
probe has no image loader. Broken-image fallback and hidden-until-found
cases instead run in the static suite (`--only alt-line` and
`--only until-found`).
