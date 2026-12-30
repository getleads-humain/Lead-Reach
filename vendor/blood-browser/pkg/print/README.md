# Printing

```sh
blood-browser pdf URL --paper A4 --margin '15mm 12mm' --header-footer -o report.pdf
blood-browser pdf URL --landscape --print-background --scale .85 --page-ranges '1,3-5,8-' -o slides.pdf
```

The same options are fields of a Pdf job and POST /v1/pdf: `paper`,
`margin`, `landscape`, `print_background`, `scale`, `page_ranges`,
`header_footer` and `tagged_pdf`. Default: letter portrait, 28pt insets, scale 1,
all pages, no furniture, backgrounds or tags. Width and height are screenshot options;
for custom paper use e.g. `--paper '6in 9in'`. A size without units means CSS
pixels. CSS @page overrides the requested paper and margins. Margins use
CSS top/right/bottom/left order. Scale changes available layout space and
content size together, not the physical sheet. Ranges are one-based, in
document order without duplicates. Headers use the document title, footers
use the original page number and total; leave at least 12px for each.

Use `--tagged-pdf` or send `"tagged_pdf": true` to `POST /v1/pdf` to tag
headings, paragraphs and table cells. This is the same basic structure as
CDP's `generateTaggedPDF`. It follows paint order and does not include
image descriptions. See [PDF support](../../docs/SUPPORT.md).

A stylesheet can also supply page labels, for example:

```css
@page {
  margin: 20mm;
  @top-left { content: "Project report"; font-size: 11pt }
  @bottom-center { content: counter(page) " / " counter(pages) }
}
@page :first { @top-left { content: "Cover" } }
```

CSS labels are independent of the command-line furniture; enabling both
in the same margin can cause overlap. Counters refer to the full document,
not just the pages selected by the user.

## Decisions and limits

* Load under print media, redo style/layout and resource selection when
  @page changes the content viewport. Sheet size and margins are uniform.
  All sixteen page-margin boxes support literal text,
  decimal page/pages counters, color and font size, including :first,
  :left and :right (odd pages on the right). They use a single sans-serif
  horizontal line clipped to the margin. Side boxes align at the top,
  middle or bottom of the content height; corner text aligns inward.
  No running elements, named pages or full margin box layout. An inherited print-color-adjust:exact
  keeps author backgrounds even without --print-background.
* Fragment the continuous layout at vertical cuts, prioritizing forced
  breaks, lines, replaced elements and table rows. Repeat a table's header by
  replaying its clipped band. This isn't full CSS fragmentation: no reflow
  per fragment or recto/verso blank pages. Simple block columns are repacked
  per sheet. Root-level viewport-fixed overlays with nonnegative stacking
  order and their links repeat on each selected sheet. They paint above
  the page flow; ordering with other positioned content, fixed descendants
  of other stacking contexts, overlapping columns, scroll containers and
  nested tables can disagree with a browser. Extremely tall or expensive
  layouts are rejected.
* `paint.print_part` uses the same scene, clipping and stacking walk as
  screenshots. Ordinary glyphs and pictures refer back to the layout and
  image store. Embedded foreignObject text is recorded with its shaped
  run because its temporary fragment IDs cannot be replayed against
  the outer layout. Overflow ellipses retain only the visible prefix
  and the ellipsis, not the hidden tail, in the Unicode map. Subset the **instantiated outlines**, not untrusted files:
  simple TrueType contours for quadratic paths, CID CFF1 charstrings for
  cubics. This flattens composites and drops hints. ToUnicode maps clusters,
  including ligatures. Vertical/bidi text, colour fonts, and text drawn
  as shapes (e.g. stroked SVG labels) have limited selection fidelity.
* PDF axial and radial shadings, paths and clips are vector. Repeating tiles,
  soft shadows and gradients without a direct shading equivalent can use
  sampled primitives. Transparent groups use forms. Filter chains, blend
  operators and SVG masks are not fully represented. JPEG pass-through is
  for upright grayscale/RGB images. Links and heading destinations use
  transformed bounds, and links in repeated table headers are replayed.
  A rotated or wrapped link still has an axis-aligned bounding rectangle.
  The outline nests headings by level, skipping unselected destinations.

## Reproduce

[Updated results and per-document timings](followup.md) · [Earlier run](results.md).

From the repository root with Node 22+, Chrome, qpdf and poppler-utils:

```sh
timeout 500 blood build app.main -o /tmp/bb
timeout 300 node pkg/print/verify.mjs /tmp/bb --compare
timeout 180 python3 -B pkg/print/robust.py /tmp/bb 500
```

Without --compare the verifier runs focused regression checks. With it,
60 deterministic local corpus documents go through both print pipelines.
Every PDF from Blood is checked by qpdf; pdftoppm renders both sides at
96 dpi. Visual agreement uses the lab pixel metric averaged across all
sheets per document, with a zero for every missing or extra sheet.
Text uses the lab character trigram similarity on pdftotext -layout.
Timings include spawning the release CLI, loading from the local server
and writing the file, not validation or Chrome. KEEP_PDF=1 retains all
PDFs and renders in a temporary directory.
