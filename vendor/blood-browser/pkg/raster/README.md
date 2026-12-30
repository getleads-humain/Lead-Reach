# CPU rasterizer

`Canvas` draws to packed premultiplied RGBA8 in sRGB. Supply straight `base.Color`
values, but premultiply decoded bitmap samples before passing them here. The
transform composes on the right. Clip geometry is frozen in device space at
clip time. Layers apply the saved clip on composite, once, so filters can sample
outside it. For unbounded canvas operators such as copy, draw into a source-over
layer with the operator on the layer itself.

- `Path.arc` and `ellipse_arc` take a **sweep**, not an end angle, in radians.
  Positive is clockwise in device coordinates. `parse_svg_path` returns the
  correctly parsed prefix; SVG endpoint rotation is in degrees. `bounds` solves
  for curve extrema, while raster windows use conservative control bounds.
- Fill edges are flattened to 0.03 device pixel tolerance, capped at 500
  chords per curve. Inside each 32-row band the sweep splits at endpoints
  and crossings, then integrates the changing boundaries into sparse signed
  area cells. This evaluates the fill rule before averaging, even for
  self-intersections. Beyond 1,024 active edges or 262,144 edge visits in
  a band the remainder uses signed area directly; fractional overlaps can
  be approximate there.
- Width zero is a one-device-pixel hairline. Its dash lengths use the larger
  transformed axis scale, an approximation under anisotropic transforms.
  Gradients expect stops in order. Interpolation defaults to premultiplied;
  set `straight` for Canvas 2D and SVG.
- `mask` returns uncorrected coverage with integer origin. Include fractional
  translation in its matrix and in the glyph cache key. `draw_mask` uses device
  coordinates, applies measured text contrast for the foreground, and does
  not modify the cached bytes. General shadows do not use text contrast.
- Upright rectangular shadows use integrated Gaussian weights; rounded ones
  subtract the missing corners by quadrature. General shadows and layer
  filters use a separable Gaussian below sigma 2 and three running boxes
  above. For large RGBA layers with both sigmas at least 24, average
  premultiplied samples first and interpolate the result. The grid retains
  at least twelve samples per sigma, with a transparent partial edge tile.
  Blur support is bounded to 2,048 pixels per side. Oversized surfaces
  (over 64 Mi pixels or 131,072 on an axis) and glyph masks (over 16 Mi pixels
  or 16,384 on an axis) are empty.

## Reproduce

From the repository root with the pinned Blood toolchain:

```sh
blood check
blood test pkg/raster --release --slowest 3
blood test pkg/paint
blood build raster.probe.main -o /tmp/probe
/tmp/probe --bench
node tests/raster/compare.mjs /tmp/probe
python3 tests/raster/gamma.py  # optional; requires fontTools, Chrome and Node
```

The Chrome runner uses 40 seeded scenes per category, software Canvas 2D and
160 by 160 images. The error for one pixel is the greatest absolute difference
in any premultiplied RGBA byte. Use `--only dash --save /tmp/diffs` for side by
side raster, reference and amplified RGB differences. No equality threshold
is implied. The font experiment instead takes a real screenshot of a generated
unhinted font with edge positions known to 1/64 pixel.

On this Linux VM (Chrome 151.0.7922.108, Node 24, Blood 0.0.21), 840 scenes
took 22.23 s, mean 0.2039, worst 255. Nearest and 1:1 images matched exactly;
smooth reduction averaged 0.065, worst 2. Radial and conic gradients differed
by at most 1. Largest means were layer blur (0.786) and dashes (0.707); the
largest individual discrepancy was a dashed cubic (seed 1, dash scene 9).
Dash positions depend on the curve length approximation. Text transfer at
half coverage measured 125/255 for black and 143/255 for white. This does
not measure font hinting or shaping.

A release run on the same VM measured 17,998 MP/s opaque rectangles, 7,479
MP/s translucent rectangles, 3,617 MP/s filled ellipses, 1,781 ns to make a
small A mask and 437 ns to draw it. These are warm repeated draws on one
surface; mask rates count bounding-box pixels. The deterministic fuzz test
exercises 1,024 inputs including NaN, infinities and degenerate paths.
