# CSS

`Engine.new(Media {})` installs the HTML defaults. Pass the author sheets in
cascade order to `set_sheets`, **not** including the UA sheet. Use `set_user_sheets` separately for preference sheets. The page loader
does I/O and places each imported sheet before its parent. Parsing CSS never
starts a request. `Sheet.at_rules` preserves descriptors, raw rule text and
preludes even for consumers outside CSS (such as fonts, animation and print).
`AtRule.descriptor` reads descriptors without treating them as style properties.

Use `Engine.style_all` before reading styles. Index `Styles.of_node` by
`NodeId.ix`; check for `NO_STYLE`, then index `pool` and `texts`. A hidden
element still has a style. Pool slot zero is reserved for the anonymous
viewport. Length expressions must be resolved against the same Styles that
owns them. Pseudo styles use the host node and `Pseudo` as a key.

`restyle` consumes **no** DOM log entries: the document version difference
selects a suffix. Local changes invalidate a subtree, widening to siblings
for structural selectors. With incomplete logs, relational dependencies
such as :has(), media changes or many accumulated dead style slots, we
rebuild instead. A full pass also handles changes not represented by DOM
mutations, such as a URL fragment or directly edited node flags. Don't
reuse old pool indices across passes. Sibling sharing compares the matched
declaration blocks, relative cascade order, inherited style and relevant
attributes, not just an element hash. SVG compares all presentation attributes.
Block identities are interned per sheet at indexing time. The ancestor
bit mask is only a negative filter.

When the journal is complete, the page first calls `Engine.unchanged`
to advance over detached mutations or redundant class/style writes. The
journal is still available to the caller. Class and ID changes test both
old and new keys. Data, ARIA and a limited set of presentation attributes
use the nonlocal selector index too. ID and resource edits aren't marked
as style-only changes for layout. Hash collisions widen the work; the
index never proves a positive match.

For mixed journals, the list parent already covers positional changes
within the list. State tests like `:empty + p` can also require the
parent's siblings. For a structural edit, a descendant-relative `:has()`
or `:focus-within` outside the changed subtree needs a matching subject
on the path to the root. Index one required key per such subject. Missing
keys let the edit stay local; a possible match, unkeyed subject,
sibling-relative search, scope boundary or automatic direction can
prevent the shortcut. Moving a node logs both the old and new parent.

The web loader moves top-level rule trees into the cascade and keeps
source text for CSSOM. Before rebuilding, it reclaims these trees by
author index, then flattens any edited CSSOM trees. A replacement loader
response invalidates the old index. Imports retain a pristine copy because
inclusion can modify layers and scopes. Use `copy_rules` for an independent consumer (print) after the
current style pass, never between reclaim and `set_sheets`.
A constructed sheet that several trees adopt has its rules in the first of its entries only. The others
name that one in `Sheet.same`: read rules through `rule_at` or `holder`, never through `sheets[i].rules`.

Layout handoff: only a valid `Styles.local_edit` permits remapping a
previous tree. Check that its version precedes the style version by
exactly `local_delta` writes, and still check the leaf, generated content,
geometry and external resource dependencies. The CSS update doesn't make
a stale layout clean. All pool references are local to the current style
epoch. For custom properties use `computed_text` and `custom_props`: the
internal maps are sparse overlays, not complete lists.

The experimental widening of the attribute/position fast path (fdcdff2b)
and top-level rule loans across sheet reindexing (0d6cd408) are **not**
in the default engine. They need separate scripted replay qualification.
In particular, import scope and layer modifiers must remain per inclusion,
and prior rule storage must never overwrite a CSSOM edit.

For CSSOM use `Decls.parse`, `get`, `important`, `set`, `remove`,
`serialize` and `to_block`. `Block` preserves declaration order and duplicates
for the cascade. `Rule.serialize` writes a flattened rule; `Sheet.serialize`
returns the original sheet source. `computed_text` does not use layout. In
particular, percentages, auto dimensions, grid tracks and origins can differ
from a browser's *used* pixel values.

## Local checks

From the repository root with Blood on PATH:

```
blood check
blood test pkg/css pkg/layout pkg/paint
blood test pkg/css -k 'CSS fuzz' --seeds 50000 --release
node pkg/css/proof/compare.mjs
node pkg/css/proof/compare.mjs --bench
node pkg/css/proof/compare.mjs --bench --paired
node pkg/css/proof/render.mjs BIN
```

The Node tool builds the Blood probe in an isolated temporary workspace so
the engine package needs no I/O capabilities. The comparison uses Chrome over
a DevTools pipe, 300 local documents made by varying 15 declaration sets,
all enumerable Chrome computed properties, exact string comparison, and
a second rate for values different from an unstyled div. It's not WPT.
The benchmark times only style_all (not DOM construction, parsing, indexing
or teardown), median of seven release runs with 10,000 siblings, 5,000
class selectors and either 20 or 5,000 used classes. The original fixture
cycles through 768 declaration sets. `--paired` alternates five fresh processes
per case with a second fixture using 5,000 distinct declaration sets, and
prints per-process times and their medians.

The render probe needs a built Blood browser. It checks background pixels
after fetching a relative image from a local external sheet, with and without
substitutions. Then it compares line breaks against headless Chrome in 39
short monospace paragraphs. The pretty heuristic avoids a dangling final
word when an earlier break still fits the suffix; it skips inline objects,
floats and clamping. Balance retains the six-line limit and may choose
different breaks from Chrome when more than one partition fits.

SVG presentation attributes enter the same cascade below author rules. SVG
number-to-unit conversion applies to length and angle slots, not to CSS
properties generally or numbers inside math functions. Relative units compute
in element context. SVG geometry and paint use the cascaded values.

For `calc-size()`, layout asks `Styles.size_basis` for the innermost basis
and supplies the measured value to `Styles.used_size`. Do the arithmetic in
the box-sizing coordinate space, converting to border-box at the boundary.
An unresolved intrinsic measurement is not a zero length.

## Limits

- The page adapter supplies measured content boxes through `Engine.feedback`
  and reruns style and layout at most six times. The package alone starts
  with definite sizes. Container style queries support custom properties,
  boolean combinations and scalar ranges; scroll-state queries and arbitrary
  standard property comparisons are missing.
- Shadow sheets use `Sheet.in_tree`; set `owner` on inline sheets for implicit
  @scope. The engine discovers inline shadow styles absent from the supplied
  sheet list. Automatic slot matching and part forwarding have depth limits;
  manual slot assignment and full interactive state are not implemented here.
  Visited links do not expose history.
- Registrations support primitive types and lists, not the complete Properties
  & Values API or animation interpolation. Scope selectors and boundaries
  are compiled once, with nearest-root proximity; nested re-entry is partial.
- First-letter boxes handle common punctuation and graphemes. First-line
  paint does not reshape soft lines for different fonts. Selection painting
  uses byte ranges and does not fully track collapsed or transformed text.
  File selector buttons paint author text, solid background and borders but
  retain native intrinsic sizing.
  The directionality matcher approximates the strong character classes.
- Keyword aliases, shorthands and shorthand serialization are not exhaustive.
  Text metric units use estimates. Only transforms representable by the 2-D
  layout interface are applied. Color conversions reduce to sRGB for paint.
- Inputs are bounded (e.g. complex selectors, nested functions, variable
  expansion and track repetition). Seeded fuzzing tests recovery; it does
  not prove absence of traps.
