# AVIF in Blood

No host capabilities, external codecs or FFI in the decoder. The separate
`probe` executable is for tests. The production path is `paint.probe` →
`avif.probe_web` for natural dimensions, then `Encoded.decode` →
`avif.decode_web` for **straight** sRGB RGBA8. Paint premultiplies once.
The web path ignores invalid and off-origin clean apertures, as Chrome 151
did in tests. `avif.probe` and `avif.decode` instead apply integral offsets
and reject invalid apertures. The raw test outputs `planar` (container)
and `keyframe` (low-overhead OBU stream) are uncropped, with planar samples
in Y, U, V, A order, omitting absent planes, little endian above 8 bits.

## Decisions and limits

* [AVIF](https://aomediacodec.github.io/av1-avif/): resolve the primary item via
  pitm, not the first mdat. Assemble iloc extents in order, including idat.
  Resolve one grid level in dimg order, with either one auxiliary alpha
  image/grid or one alpha item for each cell. For major brand avis, prefer
  the first nonfragmented AV1 track sample and its auxiliary track to the
  poster. No animation playback, inter-frame references, fragmented movies,
  progressive layer selection, gain maps, sample transforms or pixel aspect
  ratio correction. Not a validator; unknown boxes and properties may be
  ignored and a successful header probe does not promise decodable tiles.
* [AV1](https://aomediacodec.github.io/av1-spec/): shown independent first
  frame only. See NOTICE for the source of normative constants. The symbol
  decoder resets per tile. Prediction, entropy contexts and loop filter
  metadata use padded sample/4×4 grids. The superblock traversal bounds the
  partition recursion to 128→4; intra copy uses integer-luma block vectors.
  DCTs use eight lanes on common 8/10-bit sizes; CDEF and Wiener filtering
  use eight lanes. The decoder is single threaded.
* 128 MiB input and aggregate extent budget, 65,536 metadata work units,
  4,096 item IDs, 1,024 grid cells, 2,048 OBUs per item, 512 tiles per
  frame. Each axis ≤16,384 pixels, image ≤16,777,216 pixels; grid including
  clipped margins ≤33,554,432 pixels per layer. These are structural work
  bounds, not a wall-clock timeout. Full planes and filter scratch can
  still use hundreds of MiB near the limit.
* Matrix/TRC RGB ICC v2/v4 sampled and parametric curves, not LUT profiles
  or CMYK ICC. nclx is combined with sequence color info. Common SDR
  matrices use byte chroma and Q6 coefficients, including saturated blue.
  HDR uses the reference-white curve in [ST 2094-50, Annex C](https://doc.smpte-doc.org/st2094-50-private/main/),
  with CLLI peak or a 1,000 nit fallback, not dynamic tone-map metadata.
  No claim of exact Chrome color in all spaces.

## Reproducing the checks

From the repository root. Test data stays outside the checkout. Requires
Blood, curl, Python 3, dav1d, avifdec, ImageMagick, and for the generated
set avifenc, aomenc, FFmpeg and WideGamutRGB.icc (or set WIDE_ICC).
The Chrome checks use the lab's Node 24 CDP adapter.

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood check pkg/avif pkg/avif/probe pkg/paint
blood test pkg/avif pkg/paint
blood test pkg/engine -k AVIF
blood build --release --symbols pkg/avif/probe -o /tmp/av
d=$(mktemp -d)
python3 pkg/avif/vectors.py "$d/ivf"
mkdir "$d/libavif" "$d/linku"
curl -fsSL https://codeload.github.com/AOMediaCodec/libavif/tar.gz/5fe987bb5a79625e084b92675b7f4193a3ad815e |
    tar xz -C "$d/libavif" --strip-components=3 --wildcards '*/tests/data/*.avif'
curl -fsSL https://codeload.github.com/link-u/avif-sample-images/tar.gz/c666a368b73006246694919b5dbcc078317af6cc |
    tar xz -C "$d/linku" --strip-components=1 --wildcards '*.avif'
pkg/avif/fixtures.sh "$d/gen"
python3 pkg/avif/compare.py /tmp/av "$d"/ivf/*.ivf
python3 pkg/avif/compare.py /tmp/av "$d"/libavif/{,io/}*.avif
python3 pkg/avif/compare.py /tmp/av "$d"/linku/*.avif
python3 pkg/avif/compare.py /tmp/av "$d"/gen/av1/*
node pkg/avif/chrome.mjs /tmp/av "$d"/libavif/{,io/}*.avif
node pkg/avif/chrome.mjs /tmp/av "$d"/gen/raster/* "$d"/gen/av1/*.avif
python3 pkg/avif/bench.py /tmp/av "$d"/ivf/*{quantizer-32,allintra}.ivf
python3 pkg/avif/mutate.py /tmp/av 10000 \
  "$d"/libavif/{white_1x1,extended_pixi,draw_points_idat,animated_alpha_sample_without_shown_frame,clop_irot_imor}.avif \
  "$d"/ivf/*size-66x66.ivf "$d"/gen/av1/{screen,superres,segmentation}.ivf "$d"/gen/av1/d12-422.avif
```

## Measured 2026-12-24

Release decoder at f0b423c6 (timings, link-u, generated image and mutation runs at 11cc07d4 before the matrix-12 change). First frame only; no Argon streams.
`compare.py` compares bytes, not a perceptual score. dav1d CLI 1.4.1
for IVF; [avifdec 1.4.2](https://github.com/AOMediaCodec/libavif/releases/tag/v1.4.2)
with dav1d 1.5.3 for AVIF. Use the stated version first on PATH: Ubuntu's
avifdec 1.0.4 differed on reversed grid order. Y4M omits alpha unless 8-bit
444; in those cases the test recovers original-depth alpha from avifdec's
16-bit PNG output, undoing orientation. Reference rejections are **not** passes.

| Set | Exact | Different or decoder failed | Reference rejected |
|---|---:|---:|---:|
| Public AOM test-data AV1 IVF | 240 | 0 | 0 |
| libavif tests/data including io | 56 | 0 | 8 |
| link-u AVIF samples | 84 | 0 | 66 |
| Generated AVIF and IVF | 17 | 0 | 0 |

100,000 deterministic mutations, no observed trap or timeout. This is not
a proof against all malformed inputs.

`chrome.mjs` compares straight image output composited over white at
natural size against Chrome 151.0.7922.108 canvas, not the full lab metric.
Of the 56 libavif files Chrome displayed, 29 matched exactly; 6,146,585 of
6,219,088 pixels were within two levels on every channel. 55/56 had at
least 99% within two; the exception was the 16-bit sample-transform file.
All 14 generated AVIFs matched exactly. Of 29 other raster inputs, 26
matched exactly including CMYK, progressive, orientation, alpha, first
frames and ICO. Three wide-gamut inputs differed by at most two levels.
JPEG XL was not enabled: Chrome rejected a cjxl-produced test image.
Some legacy link-u inputs named 422 showed white in Chrome despite a
decodable picture in dav1d; we preserve the decoded image.

At bb5de96d, `tests/run minima --only avif --bin /tmp/bb-avif` had zero
pixel differences. `tests/run compare --category image --jobs 4 --keep
--bin /tmp/bb-avif` passed the visual check on 38/42, including the AVIF
format page with zero changes. Only 15/42 passed all checks: rectangle
differences include the format pages. This is not a before/after result.

`bench.py` above: median isolated decode including planar packing, vs
single-thread dav1d frame times using repeated copies of the same first
packet and a null muxer. Shared 8-vCPU VM; timings vary. The **3× target
was not met**. For 10-bit quantizer-32: 29.43 vs 3.92 ms (7.5×); 8-bit
quantizer-32: 14.76 vs 2.39 ms (6.2×); allintra: 19.95 vs 4.65 ms (4.3×).
Next targets are the scalar deblock, prediction and entropy loops.
