# Incremental layout gates

Use Node 24, Blood 0.0.21, and the lab's local fixtures. Build the apps once
with `timeout 700 tests/corpus/apps/build.sh`. From the repo root:

```sh
timeout 360 blood build tests/relayout -o /tmp/probe
timeout 400 node tests/relayout/run.mjs --bin /tmp/probe --jobs 6
timeout 600 node tests/relayout/run.mjs --bin /tmp/probe --jobs 6 --check
timeout 600 node tests/relayout/compare.mjs --before /tmp/base --after /tmp/new --jobs 6
```

Both corpus runners accept --category gen or apps, --only ID, --shard i/n.
Use feature-matched release builds of app.main for the last command.
Compare Markdown, text, anchor URLs and labels, viewport PNG bytes and
a sample of up to 64 elements' rectangles and computed properties.
Use only generated fixtures with these runners; they name failed cases.

The trace counts actual solves (including system font retries and
container query passes) until load, optional fixture readiness and a
final geometry read. "geometry" includes uncategorized callers. Times
are solver nanoseconds, not caller time, font I/O, style, or diff time.
Changed = new boxes whose local geometry differs (including baselines,
scroll extents and edges); match principal boxes by node, others by
slot. Not absolute positions or removals. Each document's first pass
is separate. PageOptions.trace_layout caps the trace at 10,000 rows.

--check also forces script edits after load. PageOptions.check_layout
compares every pass and paint patch with layout.run and a private copy
of the font DB. Check the entire published tree, including index maps,
NaN sentinels, pins, lines, fragments, text, ellipses and glyphs; caches
aren't output. Do not benchmark with checking enabled. The web package
also runs deterministic random edits against this oracle without I/O.

## Additional gates

```sh
timeout 240 blood test pkg/layout/incremental_tests.blood --seeds 3000
timeout 240 blood test pkg/engine/web/relayout_tests.blood
(cd tests/interactive && timeout 180 npm ci --ignore-scripts --no-audit --no-fund)
NODE_ENV=production timeout 90 node tests/interactive/generate.mjs
timeout 260 node tests/relayout/interactive.mjs --bin /tmp/probe
timeout 260 node tests/relayout/interactive.mjs --before /tmp/base --after /tmp/new
timeout 120 taskset -c 2,3 python3 tests/relayout/append.py /tmp/base /tmp/new
timeout 90 python3 tests/stylespeed/geometry.py /tmp/base /tmp/new
```

The seeded test compares after every edit: 50 changes per seed. The
interactive runner reads geometry on either side of the activation
sequence on the same document. With --before/--after it compares
separate CLI renders of both states, including PNG, Markdown, text,
live widget state and rectangles. For Chrome see tests/interactive. On large fixtures avoid running the
checker alongside compilers: each script turn, including verification,
is still subject to the usual deadline.

These gates use only generated and public fixtures; no recorded real
pages are included in this repository.

## Rollout decision

The CLI and service default to `web.PageOptions.layout_mode` =
`.Batch` after the interleaved release gates. This includes `.Demand` and `.Incremental`. To use the previous
paint patch and measured-run cache, choose `.Current`. Broader scheduling
changes remain experimental. The cold checker is independent of mode:

```blood
let p = web.Page.open(move io,web.PageOptions { scripts:true,layout_mode:.Batch,check_layout:true })
```

Omit check_layout for timings. There is no site-dependent policy and no experiment switch in the CLI.

## Which results survive

* `.Incremental` keeps existing load scheduling and restricts structural
  reuse to demand reads of a growing DOM after a clean pass. Growth is
  a cache selection hint, **not** an invalidation proof. `.Broad` also
  tries arbitrary structural reuse and defers unused refreshes after
  the initial post-load tree. Even there CSS image discovery, scroll
  clamping, animation, frame sizing and container feedback retain
  their dependencies.
* Single isolated CSS edits: use the actual cascade, not the name of
  the written property. Validate all inheritance edges and all DOM/box
  links before rebinding a branch. No pseudo-elements, anonymous
  wrappers or distribution in this path.
* Fixed/absolute movement: the explicit offsets give the new position
  directly. Check that the old and new extents are both covered by the
  padding box, unless the viewport excludes the whole box from overflow.
  An overflow clip **alone** isn't a safe boundary: scrollWidth,
  baselines, escaping abspos descendants or intrinsic sizes can change.
* A definite block with unchanged content width can absorb horizontal
  padding changes locally if line constraints, placement and ancestor
  overflow are proved unchanged. Require ordinary left-aligned block
  ancestors and recompute coordinates from the formatting context to
  avoid accumulating fractional deltas.
* On structural edits, rebuild the skeleton and revalidate single-run
  paragraph/cell inputs by exact bytes, metrics, shaping options and
  font DB generation. No hash-only hits. Reuse intrinsic widths before
  column distribution. Replay line records **before** alignment, settling
  and elision, only if the actual line constraints are identical. Pending
  floats, existing floats and clamp budgets disable replay. Leave margin
  collapsing, positioning, overflow and table track distribution to the
  regular solver. Appending avoids reshaping and rebreaking a stable
  prefix but not the linear structure and placement walks.
* One-shot pages retain no solver state. On eligible edits retain at most
  one previous generation, with ceilings on boxes, text, items, fonts,
  leaf count and rows. This costs extra memory on repeatedly edited
  pages. Multi-run or complex inline contexts, changed text and changed
  fonts still need the ordinary shaping path on structural edits.

## Partial geometry and repeated inline reads

The probe accepts BB_REFLOW_MODE=current, incremental, demand, batch or broad.
Demand adds the following to incremental:

* Answer viewport sizes directly. An element outside the document or
  under display:none has no box. Do not clear the pending layout when
  making an isolated read. Container feedback and shadow distribution
  require the general path.
* For computed style, avoid geometry for static insets and definite
  dimensions only when the constraint proof and CSS serialization
  agree. offsetWidth still needs edge snapping at the actual position.
* Don't invalidate layout when a background-only resource completes
  or the full set of changed animation samples is provably paint-only.
* Repeated inline, range and offset queries index a large line owner
  on the second read. Cache fragment occurrences in line order, not
  stale coordinates. Retain one owner with at most 65,536 occurrences;
  drop the index when the tree is replaced.

```sh
timeout 240 taskset -c 2,3 python3 tests/relayout/reads.py /tmp/incremental /tmp/demand
timeout 600 env BB_REFLOW_MODE=demand node tests/relayout/run.mjs --bin /tmp/probe --check --jobs 3
timeout 300 env BB_REFLOW_MODE=demand node tests/relayout/interactive.mjs --bin /tmp/probe
```

Public microbenchmarks, release build, script ms (including
forced layout), median of five alternating runs of the Incremental and
Demand variants. Each pair's returned arrays must be identical.
These are isolated loops, not end-to-end page timings.

| Read | Incremental | Demand | A/A spread (max − min) |
| --- | ---: | ---: | ---: |
| 3,000 inline fragments | 16.765 | 4.563 | 9.253 |
| Viewport width | 17.104 | 1.856 | 2.163 |
| Definite computed width | 21.593 | 1.917 | 4.737 |
| Hidden element | 15.847 | 2.074 | 3.117 |

## Attribute journals, independent reads and long blocks

Use `BB_REFLOW_MODE=batch` with the probe. Mutation causes distinguish
inline style, class, data/ARIA, other attributes, text, mixed changes and
missing journal entries. A diagnostic category never authorizes reuse.

* After the existing style and transition pass, compare the changed
  entries against the pre-pass style indices. The check is over the
  actual cascade, not an assumption that effects stop at each writer.
  Require a complete CSS-only journal, stable pools and unchanged
  pseudo IDs. Rebind all paint IDs atomically, including those on text,
  discarded whitespace and anonymous table/block wrappers. Otherwise
  leave layout dirty. Style-dependent resource discovery still runs.
* A non-fixed offset parent needs the style chain and the existence
  of the box, not its position. A definite in-flow offset extent needs
  no sibling geometry if the existing used-value proof succeeds, the
  principal box must exist and there is no edge or zoom arithmetic.
  No partial read consumes pending work. In checking mode compare
  the answer with a normal solve.
* For a long uniform list of ordinary text blocks, keep the flow
  continuation **before** the trailing margin collapses. Compare
  ancestor constraints, styles, font generation, box identities and
  text bytes before moving any arrays. Continue at the first new
  sibling, carrying both signed margin extrema. Don't settle old
  coordinates a second time or re-emit their glyphs. This removes
  repeated preparation, flow and run emission on that prefix, not
  the linear box build, validation or final overflow pass. Floats,
  grid/table sizing, structural selectors that change earlier styles,
  generated content and heterogeneous blocks use the general path.

To exercise both guards:

```sh
timeout 240 blood test pkg/layout/prefix_tests.blood pkg/layout/batch_tests.blood --seeds 500
timeout 180 taskset -c 2,3 python3 tests/relayout/reads.py /tmp/demand /tmp/batch
timeout 180 taskset -c 2,3 python3 tests/relayout/append.py /tmp/demand /tmp/batch
```

With release builds before and after the batch changes (Demand mode
vs the Batch default), five alternating trials on two CPUs gave these medians and baseline
ranges (max minus min). Both scripts require identical geometry arrays.
These are costs of the measured stage in milliseconds, not page times.

| Public fixture | Stage | Demand | Batch | A/A spread |
| --- | --- | ---: | ---: | ---: |
| 40 pairs of paint changes, then rect | script | 28.176 | 1.354 | 6.854 |
| 40 width changes, then offsetWidth | script | 19.825 | 0.864 | 8.966 |
| 40 width changes, then offsetParent | script | 15.070 | 0.914 | 3.442 |
| 32 appended blocks after 1,500 | layout | 43.460 | 18.446 | 20.257 |
| 32 appended table rows after 1,500 | layout | 69.262 | 63.282 | 33.703 |

No demonstrated table speedup. Track sizing still requires walking
the earlier rows. In particular, a new cell may widen every row.

## Continuing a solve (Batch)

A page with scripts keeps one generation of the solver's state: text
styles, items, segments, runs, constraints already asked for and their
answers. `Tree.try_restyle` (`pkg/layout/resume.blood`) continues from
there when only styles, or nodes that `splice.blood` can give new boxes,
have changed. What it relies on:

* **What changed is compared, never assumed.** Every box's old and new
  style by content, pseudo-elements, natural sizes, fonts, viewport. The
  journal only says which nodes to look at. `Work.by` names the element
  whose style a box without one of its own shows.
* **Where it stops.** A changed box is laid out again inside the nearest
  independent box around it, under the constraints that box had. If its
  height, content height, baselines and intrinsic widths come out the
  same, under every constraint its container ever tried, nothing outside
  can tell. Otherwise go on to the next one. No list of "safe" boundary
  styles is needed: fixed, clipped and contained boxes stop it by result.
  Out-of-flow boxes are all placed again and laid out only if need be.
* **Nodes without boxes** (scripts, styles, comments, hidden subtrees,
  what is inside SVG) come and go without any layout.
* **Changed children** get new boxes for the nearest block, flex, grid or
  cell container only; unchanged children keep theirs with everything in
  them. New boxes go to the end of the arena, so `Tree.spliced` says it
  isn't in document order; painting starts from a new solve.
* **Fonts.** `FontDb.settled` answers whether a family list can have
  changed since a version. A font that arrives, fails or is declared, in
  this document or in a frame, only touches text that names its family.
* **Letters across inline edges** are kerned as one text while there is no
  room between. An edge that opens or closes remakes its paragraph.
* When it can't continue, `Tree.relayout` makes all boxes again but takes
  over text, metrics and, if every input is equal, the whole last tree.

`Tree.refused` says why a solve wasn't continued.

**The check** (`check_layout`) compares box by box through the tree, so
arenas may differ (`Tree.same_result`); `Tree.difference` says in numbers
where they do. Two seeded tests in `pkg/layout/generation_tests.blood`
do random edits of styles, text, structure, fonts and viewport, a quarter
of them in quirks mode. **Add every new layout property to their value
lists**.

```sh
blood test 'layout.resumed solves give the boxes of a cold layout' --seeds 0:1000
blood test 'layout.any sequence of edits gives the boxes of a cold layout' --seeds 0:1000
```

These seeded tests, the generated pages, the apps and the interactive
pages found no difference between continued and full layouts. Load-only
checks miss things: compare every layout until the page settles.
