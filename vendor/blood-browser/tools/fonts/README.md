# Font probes

Run from the root of the workspace. The browser package has no file or process
capabilities. Only the separate development program in `pkg/fontcheck` reads
installed font files; set `FONTDIR` to change the directory it scans.

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood build fontcheck.main -o /tmp/fontcheck
/tmp/fontcheck bench
node tools/fonts/compare.mjs /tmp/fontcheck
node tools/fonts/color.mjs /tmp/blood-browser
node tools/fonts/faces.mjs /tmp/fontcheck
INLINE=1 VERBOSE=1 node tools/fonts/faces.mjs /tmp/fontcheck
blood test pkg/fonts
blood test pkg/fonts -k 'font fuzz' --engine native --release --seeds 10000
```

The Node tools need a built-in WebSocket and a local Chrome (override with
`CHROME`). They use DevTools on a blank document at device scale one. No page
or font downloads. Set `VERBOSE=1` to print mismatches.

* `compare.mjs`: 14 families × 15 sizes × three styles × 15 strings. Compare
  the width of a single run to an inline span at x=0, its baseline to a
  zero-height inline-block, and ascent + descent to
  the height of the span, **not** to the line box including leading. At 16px
  Arial, Chrome returns 3.5625px for “i” but 35.546875px for ten. These are
  fractional advances, not ten rounded glyphs. The probe rounds the run end
  up to a 1/64px layout unit. The engine returns the fractional sum; it does
  not round each run to the layout grid. Linear advances use a fixed-point
  scale, separately from positioning deltas.
* `color.mjs`: takes a release **browser**, not the measurement binary.
  Uses the synthetic COLR, sbix and CBDT fixtures as data URLs. Checks
  foreground and palette alpha, strike bearings, repeated uses, and that
  clipping a background to text does not poison the normal glyph cache.
* `faces.mjs`: compare PostScript names from the index to
  `CSS.getPlatformFontsForNode` for 23 scalars × ten family names. By default
  each scalar has its own inline-block. `INLINE=1` leaves neighbours in the
  same inline formatting context. Missing coverage counts separately: matching
  a glyph-zero face isn't evidence of rendering that script.
* `bench`: release build, one 73-byte ASCII string, 100,000 calls per sample.
  The first pass cycles 64 sizes, defeating the 32-entry result cache but
  keeping the face, plan and pair caches warm. The second repeats one size.
  Both include producing an owned glyph vector. The string contains a possible
  ligature; e.g. DejaVu Sans needs the full substitution path.
* The seeded test exercises arbitrary bytes, truncated fixtures and mutated
  fonts (including collections), not only the sfnt directory reader. Passing
  a seed range isn't a proof over all inputs.

## Calling the library

Use the contracts in `docs/ARCHITECTURE.md`. A partial `index_file` read must
extend through the names, cmap and metric/axis tables. Check `has_file` and
retry if needed. `save_index` excludes web fonts and the built-in face.
`load_index` takes the current size and mtime of each path; it does not read
files. Supply `missing()` files via `add_file` and lay out again.

* `stack(q)` lists the named choices. `fallback_order(q, ch)` also includes
  system fallbacks for the scalar, without requesting a download. Family
  aliases and order reflect this Ubuntu installation, not arbitrary
  fontconfig XML or language preferences.
* `instance(id, settings)` takes (axis tag string, design coordinate) pairs;
  unspecified coordinates are inherited. Keep the resulting FaceId with the
  glyphs. Offsets and advances are in pixels, clusters are UTF-8 byte offsets.
  Shape one direction and face at a time. Indic reordering is basic, not a
  full implementation of every script's syllable grammar.
* `outline` returns the unemboldened y-up path; paint uses the run's synthetic
  flags. `color_ops(id, glyph, palette, foreground)` returns COLR operations
  in em space. Use the same face's outlines for clips. `bitmap(id, glyph,
  size)` hands the PNG, bearings and strike ppem to the image consumer.
  The font package doesn't decode images or render SVG. These two optional
  APIs need a colour-aware caller; normal outline drawing remains monochrome.

## Rebuilding data

The following Python scripts use fonttools, not linked by the browser:

```sh
python tools/fonts/make_fixtures.py
python tools/fonts/make_chartab.py /path/to/Unicode-17-UCD
python tools/fonts/subset.py "$(fc-match -f '%{file}' 'Liberation Sans:style=Regular')"
```

The last command makes the renamed Page Fallback subset (17,808 font bytes
on the development VM). See `pkg/fonts/OFL.txt` for the copyright and OFL,
and `UNICODE-LICENSE.txt` for the Unicode data licence.

### Outline and hinting comparison

Run `node tools/fonts/ink.mjs BIN [OUT] [--full]` with the lab fonts installed.
This uses the lab's own Chrome driver and pixel test on each of 92 lines per
family (23 sizes × four styles). Each line has a 19em + 10px crop and a
1.6em line box rounded up. Passing the 99% gate is **not** pixel identity.
OUT keeps PNG pairs and prints individual line misses. Synth is an
@font-face exposing only local Liberation Sans Regular, so the other three
styles must be synthesized. On this Linux setup Chrome's generic monospace
is Liberation Mono with the lab viewport's DevTools override, but resets
to DejaVu Sans Mono on full capture. Both explicit names are tested too.

`python3 tools/fonts/bars.py [BIN]` builds a tiny unhinted font in a
temporary directory to isolate coverage from shaping. Its 65 glyphs
advance by eight pixels and vary the right and top edges independently
of layout in 1/64px steps. Compare the number of distinct RGB values
and the fringe of a vertical black-on-white edge. The script needs
fonttools and Pillow; the engine does not. Use a runner with the same
Chrome flags when comparing two browsers. Lab format 6 uses grayscale AA and slight hinting.

### Script and AA diagnostics

* `FONTDIR=... node tools/fonts/indic.mjs /tmp/fontcheck` compares 300
  word widths in nine scripts, using the local generated corpus, installed
  Noto faces and the regular weight at 32px. Include the fonts from both
  /usr/share/fonts and /usr/local/share/fonts in FONTDIR. Differences
  exceeding 1/64px are printed. Advances alone do not validate marks.
* `node tools/fonts/rtl.mjs BIN` checks the viewport independently of the
  full-page capture. The two numbers on each line compare Chrome viewport
  to Chrome full, then Chrome viewport to the candidate viewport. It also
  prints the left edges of three known-width RTL bars. Diagnostic only.
* `node tools/fonts/cached_lcd.mjs BIN` measures opt-in LCD mode against
  the historical format 5 cache. Requires all 625 old references; does
  not capture any. The published default scores use regular tests/run
  compare and format 6. Do not mix the two reference sets.
* `node tools/fonts/balance.mjs BEFORE AFTER` compares the line ends of
  400 synthetic paragraphs with Chrome. It repeats them below a cleared
  float in the same formatting context. The first 400 isolate the cost
  function; the repetition detects accidentally disabling balance for
  the rest of the page.
* `node tools/fonts/alphabet.mjs BEFORE AFTER` uses separate 24px cells
  for 67 letters, digits and punctuation marks. Measures eight real
  families at four styles, with a second score for just 10–13px.
  Counts are non-tolerated pixels, **lower** is better. Use alongside
  the line pass rate from `ink.mjs`: snapping one common crossbar can
  improve a short sentence while making the rest of the alphabet worse.
