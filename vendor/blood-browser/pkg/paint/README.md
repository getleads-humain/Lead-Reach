# Painting a page

`render(tree, doc, styles, mut db, images, options)` returns a premultiplied RGBA8
`raster.Bitmap`. Coordinates in the tree and `options.clip` are CSS pixels. The
clip need not start at the origin. Pass the same font database as layout.
For repeated screenshots call `render_with(mut cache, ...)` instead. Reuse the
cache across bands of a tall page. One raster surface holds at most 2^26 pixels,
65,535 columns and 131,072 rows in this entry point.

- Use a new `Cache.new()` for a new page or when discarding or reassigning
  image slots or font IDs. Keys are indices, not content hashes.
- Register a raster file with `probe(move bytes)`, a parsed SVG document as
  `.Vector(move doc)`, and premultiplied canvases or frames as `.Pixels(move bm)`.
  Keep the index in `Images.by_url` for CSS and in `Images.by_node` for each
  replaced element. `Picture.natural()` includes the EXIF rotation.
- `cache.prepare(tree, doc, styles, images, options)` is optional, after layout.
  It decodes to the largest visible size requested by replaced elements,
  backgrounds and masks before drawing. The fallback in `render_with` covers
  other uses and decodes again only for a larger requested resolution.
- `render_jobs` accepts a caller-provided scheduler. It batches visible,
  unclipped or simply clipped bitmap requests, then checks the exact target
  resolution again when drawing. The CLI and CDP supply scoped workers.
  Complex and oversized requests still decode on demand.
- `png_balanced(move bitmap)` packs opaque pixels as RGB, filters Up and
  compresses at level 1. Transparent output stays RGBA. See
  [measured time/size tradeoffs](../../tests/stylespeed/incremental.md).
- `png_encode(move bitmap)` unpremultiplies, applies SIMD Up filtering and
  uses a fixed-Huffman DEFLATE block with one match candidate per hash.
  It trades file size for latency on typical pages. `jpeg_encode(move bitmap,
  quality)` flattens transparency on white. Both return bytes or fail with
  `image.Error`. Do not unpremultiply the bitmap before calling them. These
  are package entry points; the app has its own encoder selection.

## Design and limits

`scene.blood` computes absolute positions, stacking items and conservative ink
bounds before drawing. `resolved.blood` lowers normalized CSS longhands when
a typed paint field is not populated. `render.blood` walks each item by CSS
phase, replaying ancestor overflow clips for positioned descendants. The
viewport is anonymous and has no computed style. No scrollbars are drawn. Text selection uses selected byte intervals in
`Cache.selection`, supplied by the page before painting. Text transformed
or collapsed during layout can still need offset remapping.

The paint walk stops at depth 256. SVG references share a 100,000-visit
budget and a depth limit of 64. SVG uses the original DOM; independent vector
images run the CSS engine once per cached viewport. Spatial transform lists project flat layers with a bounded inverse map.
Preserved descendants share camera and ancestor transforms. Sibling planes
sort stably by center depth; intersecting polygons are not split. SVG filters
are a sequential subset, not a general named-input graph. Text in SVG uses a
single run, not full tspan or textPath layout. Clip-path children share a fill
rule. Controls are approximations, not native widgets. Ellipsis uses the visual
run advances, not a full bidi re-layout. Multiple CSS masks use source-over.
The fixture comparisons, measured limits and commands are in tests/paint.

Screenshots default to **grayscale** text on every host, regardless of
fontconfig or the desktop display. Use `--text-aa lcd`
(HTTP `"text_aa": "lcd"`) only for a known RGB stripe target. This permits filtered RGB
coverage for upright, small text on an opaque screen surface. Layers,
print, transparent backdrops, soft clip edges and text masks still use
grayscale. The cache distinguishes the two. Run
`node tests/paint/text-aa.mjs "$BIN"` to check rendered pixels.

Collapsed opaque double borders can cross both rails at a joint.
SVG supports two-axis Gaussian blur, linear component transfer and
luminance-to-alpha in the sequential filter path. SVG matrix primitives
use linear-light RGB by default; separate primitive subregions for
positive alpha intercepts are not yet implemented.
