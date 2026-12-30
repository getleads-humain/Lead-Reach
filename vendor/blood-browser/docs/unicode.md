# Text and web font APIs

Unicode 17.0.0, Blood 0.0.21. No runtime data files or system text libraries.
The byte offsets below refer to **logical UTF-8**, not JavaScript UTF-16 indices.

- `fonts.bidi_levels(text, .None)` finds the base per paragraph; use `.Some(rtl)` to
  supply it. Every byte of a scalar has its level. For each wrapped line call
  `bidi_line_runs(text, levels, start, end, base)` to reset trailing whitespace.
  `bidi_reorder(levels)` is L2 only; both return half-open runs in visual order.
  Shape the logical span of each run with its direction. `bidi_mirror(c)` is
  the fallback for odd levels, not a second mirror after a font already mirrored.
- `fonts.line_breaks(text)` returns 0/1/2 (no/optional/mandatory) **before**
  each byte. The final boundary is implicit; entry zero never starts a new line.
  `line_breaks_with(text, LineBreakOptions { ... })` takes `word_break`
  (.Normal, .BreakAll, .KeepAll), `strictness` (.Auto, .Normal, .Loose, .Strict,
  .Anywhere), `cjk` for Chinese/Japanese, and `every_space` for break-spaces.
  Collapse whitespace first. Overflow wrapping is a separate layout decision.
  `plain: true` is the untailored conformance mode. Thai, Lao and Khmer use
  cluster boundaries, keeping preposed vowels with the following consonant.
  This is a fallback, not word identification by dictionary.
- `script_runs(text)` returns logical byte spans. It intersects Script_Extensions,
  treats unconstrained Common and Inherited as neutral and matches paired punctuation
  (128 pending openers). For unresolved sets use the first script in ISO code order.
  Try `run.script.new_tag()` if nonzero, then `.tag()`; `.iso()` gives ISO 15924.
  Tags are big-endian u32s. `wants_emoji(cluster)` is a font preference, not
  verification of membership in the list of recommended sequences.
- `grapheme_breaks(text)` and `word_breaks(text)` include 0 and the end once;
  slice consecutive offsets and use `is_word_like(segment)` to classify spans.
  These are default [UAX 29](https://unicode.org/reports/tr29/) boundaries,
  not locale dictionary segmentation. Convert offsets to UTF-16 for JS.
- `unorm.nfc`, `nfd`, `nfkc`, `nfkd`, `lower`, `upper`, `case_fold` take
  UTF-8 strings. For JS, preserve lone surrogates and process well-formed
  spans between them. `lower_locale(s, lang)` and `upper_locale(s, lang)`
  recognize tr, az and lt. `title(initial, lang)` maps the supplied initial,
  leaving the caller to copy the rest unchanged for CSS capitalize. Also
  `case_fold_turkic(s)`, `simple_fold(c)`, `id_start(c)`, `id_continue(c)`.
  Add ECMAScript's dollar and underscore rules in the lexer.
- Pass `fonts.unwrap(bytes)` to the ordinary web font loader for
  [WOFF](https://www.w3.org/TR/WOFF/) or [WOFF2](https://www.w3.org/TR/WOFF2/).
  An empty result means decoding failed. It returns sfnt or TTC, not a
  validation of every OpenType table. Recognized raw sfnt/TTC inputs are copied.
  Caps: 64 MiB each for input, Brotli output and reconstructed font; 1,024 faces,
  4,095 tables per face and 65,536 total directory references. Shared tables
  are reconstructed once. Output collections use TTC v1 without DSIG metadata.

## Reproduce

From the repository root:

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood pkg fetch
python3 tools/gen_unicode.py
blood check
blood test pkg/fonts pkg/unorm
mkdir -p out
blood build uniconf.main -o out/uniconf
data="$HOME/.cache/blood-browser/ucd-17.0.0"
for suite in bidi bidichar line word grapheme emoji variation norm fold case; do
    out/uniconf "$suite" "$data" || exit 1
done
out/uniconf bench
```

The generator fetches missing inputs, verifies SHA-256 including the conformance
files and prints byte counts per array. Unicode data is under the
[Unicode License V3](../UNICODE-LICENSE.txt). Two/three-stage deduplicated
arrays and small pools occupy **94,757 bytes** for fonts (including the
256-byte measured ASCII pairing table) and **79,552 bytes** for unorm.
These are array payloads, not a prediction of linked binary size.

| Suite | Passed / checked |
|---|---:|
| BidiTest (each applicable base, levels and visual order) | 770,241 / 770,241 |
| BidiCharacterTest | 91,707 / 91,707 |
| LineBreakTest (plain, interior positions) | 19,338 / 19,338 |
| WordBreakTest | 1,944 / 1,944 |
| GraphemeBreakTest | 766 / 766 |
| emoji-test (fully-qualified, one cluster and emoji preference) | 3,944 / 3,944 |
| emoji-variation-sequences (both selectors) | 742 / 742 |
| NormalizationTest (20,034 rows × 20 equalities, plus 1,094,978 other scalars) | 1,115,012 / 1,115,012 |
| CaseFolding | 1,618 / 1,618 |
| UnicodeData and unconditional SpecialCasing (non-surrogate rows) | 40,569 / 40,569 |

Release build on a Linux VM, decimal MB/s of UTF-8 input, including allocation:
ASCII bidi 13,119, ASCII line 555; mixed bidi 78, line 122, scripts 75,
words 164, graphemes 111, NFC 104, folding 147. See `pkg/uniconf/bench.blood`
for repeated 15,104- and 20,480-byte paragraphs. These are isolated hot-buffer
measurements, not page timings.

## Differential checks

With Node 24 and Chrome 151.0.7922.108, at zero CSS width:

```sh
for mode in '' 'break-all'; do node tools/linebreak_chrome.mjs "$mode" pairs; done
for mode in '' break-all keep-all 'loose cjk' 'strict cjk'; do
    node tools/linebreak_chrome.mjs "$mode" 10000 43
done
```

Both printable ASCII pair runs matched 8,836/8,836 (each pair between x and z).
Random strings matched 9,996/10,000 default, 9,905 break-all, 9,976 keep-all,
9,851 loose Japanese and 9,996 strict Japanese. This compares sets of visible
line starts, not all CSS behavior. The generator skips dictionary scripts and
hard breaks. Differences include unattached repeated emoji modifiers, combining
marks around break-all boundaries and loose CJK prefix/suffix punctuation.

`out/uniconf unwrap INPUT OUTPUT` writes a decoded font; `out/uniconf font-bench INPUT`
runs 20 decodes. Local test-only FontTools 4.69.1 + Brotli 1.2.1 round trips:
DejaVuSans.ttf as WOFF and WOFF2 with no transforms, glyf/loca, hmtx only,
and all three. Compared all 6,253 glyphs per file (bounds, coordinates, contour
ends, flags, instructions), hmtx, other non-head tables and sfnt checksum.
C059-Roman.otf matched for WOFF and WOFF2 including CFF. No fonts needed at runtime
for the unit tests: they cover a synthetic two-face WOFF2 collection with shared
transformed tables, corruptions, and loading the project's repackaged test face.
Measured 193 MB/s WOFF (379,400 compressed bytes), 32 MB/s WOFF2 with all
transforms (258,868 compressed bytes).

## Intl (engine/js/intl*.blood)

Native ECMA-402 implementations, not a JS polyfill. Installation is in
`realm.blood` after the primitive prototypes. Realm intrinsics 100–112
and state kinds 100–111 are used by Intl. Constructors capture normalized
options once. Internal objects and bound functions live in traced hidden
slots. There is no file access or system ICU dependency at runtime. No
CLDR row is parsed during realm creation. Large data columns are compressed
**per locale** and inflated by Blood std as needed, not cached across
formatters. Default locale en-US, default zone UTC.

- One decimal quantizer works on the shortest decimal digits of doubles
  and directly on BigInts and decimal strings. It supplies the rounded
  operands to CLDR plural relations. Duration fractions use integer
  nanoseconds. The parts stream drives both formatted strings and parts.
- Dates use the engine's civil arithmetic. The generator extracts CLDR
  skeletons indexed by field widths plus localized names, style patterns,
  joiners and hour cycles. ICU offset changes are sampled weekly with
  binary search to UTC minutes (1970–2040 inclusive), then interned and
  delta-coded. Outside that range offsets freeze at the end values; two
  transitions inside one sample interval can be missed. Names are best
  for UTC and major cities; others fall back to offset labels.
- Collation uses separate primary, accent, and case weights, numeric
  runs, expansions and locale-specific primary orders. This is a subset
  of root collation, not a complete DUCET. CLDR exemplar order covers
  common Han characters, with scalar fallback outside the repertoire.
  `fonts.sentence_breaks` uses existing Unicode 17 SB records.
  `fonts.intl_word_breaks` adds script and punctuation tailoring without
  changing the default UAX #29 API. Segments use original JS strings
  and report UTF-16 indices.
- Limitations: no dictionary segmentation, incomplete contractions and
  accent ordering, partial DisplayNames and unit vocabulary, locale
  fallback and interval elision. Calendar arithmetic focuses on Gregorian
  dates, with Buddhist years and an approximate modern Persian cycle.
  `supportedValuesOf` reflects the pinned ICU inventories, **not** a
  guarantee of every calendar, tailoring, name or zone alias. No Temporal.
  The date space folding for en-US targets Chrome 151 rather than Node
  24's different parts and range whitespace. Input limits include 512
  bytes per locale tag, 20,000 decimal characters, a million code units
  for segmentation and 100,000 list elements.

### Regenerate and measure

Node 24.22.1, full ICU 78.3 (CLDR 48.0, tzdb 2026e). Unicode data under
the repository's Unicode license. Use the pinned npm data in a temporary
directory; no JS package is needed by the browser or its build.

```sh
npm install --prefix /tmp/intl --no-audit --no-fund cldr-core@48.0.0 cldr-bcp47@48.0.0 cldr-misc-full@48.0.0
NODE_PATH=/tmp/intl/node_modules node pkg/unorm/intl-data.cjs
blood test pkg/engine/js/intl_tests.blood pkg/fonts/sentence_tests.blood
python3 tests/test262/run.py intl402 --report out/it.json
# tests/test262/run.py builds out/jsprobe (or blood build jsprobe.main -o out/jsprobe)
ctors='NumberFormat DateTimeFormat PluralRules ListFormat Collator RelativeTimeFormat DurationFormat Locale Segmenter DisplayNames'
CHROME=google-chrome node pkg/unorm/intl-diff.cjs $ctors >out/chrome.tsv
node pkg/unorm/intl-diff.cjs $ctors >out/it.tsv
```

The differential runner builds deterministic JS expressions, 64 per
script, and compares JSON-serialized results with exact string equality.
It counts a missing batch as failures. Cases include parts, ranges,
extensions, sizes and precision, style combinations, localized names,
zones and mixed-script strings. The same random seed is used for every
locale. These are sampled comparisons, not exhaustive conformance results.
Inspect mismatches in `out/{intl,chrome}-<constructor>.json`.

`tests/test262/run.py intl402` at test262 pin
`3bdf15a6e251c469fea90cc613486b84272785a7` passed 2,510 of 2,588 executed
variants (96.99%, 16.5 s including incremental build); 78 failed, 4,284
Temporal variants skipped by the repository runner. No probe exits or
timeouts. Includes 504/506 NumberFormat, 334/366 DateTimeFormat,
208/208 DurationFormat, 112/116 PluralRules and 154/158 Segmenter.
Remaining failures include non-Gregorian calendars, time zone alias
preservation, locale metadata, foreign-realm tests, and Array/TypedArray
not forwarding locale arguments. The 512 Unicode 17 SentenceBreakTest
rows also matched via `out/jsprobe` (compare the UTF-16 offsets of all
non-terminal breaks against the segment iterator's indices).

Reference matches: count out of 512 expressions in each cell; the exact
rate is count/512. Chrome 151.0.7922.108 (Linux, en-US) is the first
row. All remaining rows use Node 24.22.1. Column order as in `$ctors`.

```text
Locale     NF  DTF   PR   LF   Co  RTF  Dur  Loc  Seg   DN
Chrome   512  512  512  512  512  512  512  512  512  512
en-US    512  469  512  512  512  512  512  512  494  512
en-GB    512  503  512  512  512  512  512  512  494  512
de       512  486  512  512  512  512  512  512  494  512
fr       511  493  512  512  512  512  512  512  494  512
es       504  495  512  512  512  512  512  512  494  512
it       512  503  512  512  512  512  512  512  494  512
pt-BR    511  503  512  512  512  512  512  512  494  512
nl       508  501  512  512  512  512  512  512  494  512
sv       512  483  512  512  512  512  512  512  494  512
da       504  483  512  512  503  512  512  512  494  512
nb       512  486  512  512  503  512  512  512  494  512
fi       512  478  512  512  512  512  512  512  494  512
pl       509  496  512  512  512  512  512  512  494  512
cs       510  477  512  512  512  512  512  512  494  512
tr       505  494  512  512  512  512  512  512  494  512
ru       510  486  512  512  512  512  512  512  494  512
uk       501  486  512  512  512  512  512  512  494  512
el       512  459  512  512  512  512  512  512  494  512
he       492  473  512  512  512  512  512  512  494  512
ar       491  477  512  512  512  512  512  512  494  512
fa       502  443  512  512  512  512  512  512  494  512
hi       512  491  512  512  512  512  512  512  494  512
bn       494  477  512  512  512  512  512  512  494  512
th       512  477  512  512  512  512  512  512  494  512
vi       512  488  512  512  512  512  512  512  494  512
id       512  480  512  512  512  512  376  512  494  512
ja       512  487  512  512  512  512  512  512  494  512
ko       512  476  512  512  512  512  512  512  494  512
zh-CN    512  453  512  512  502  512  512  512  494  512
zh-TW    512  457  512  512  502  512  512  512  494  512
en-IN    512  506  512  512  512  512  512  512  494  512
en-CA    512  491  512  512  512  512  512  512  494  512
en-AU    472  502  512  512  512  512  512  512  494  512
fr-CA    503  492  512  512  512  512  512  512  494  512
es-MX    463  499  512  512  512  512  512  512  494  512
pt-PT    512  502  512  512  512  512  512  512  494  512
de-CH    501  497  512  512  512  512  512  512  494  512
ro       502  503  512  512  512  512  512  512  494  512
hu       512  493  512  512  512  512  512  512  494  512
ca       512  481  512  512  512  512  512  512  494  512
ar-EG    502  477  512  512  512  512  512  512  494  512
sr       511  486  512  512  512  512  512  512  494  512
sr-Latn  511  492  512  512  512  512  512  512  494  512
fil      503  505  512  512  512  504  326  512  494  512
ms       512  503  512  512  512  512  512  512  494  512
```

- NumberFormat: 22784/23040 (98.89%)
- DateTimeFormat: 21889/23040 (95.00%)
- PluralRules: 23040/23040 (100.00%)
- ListFormat: 23040/23040 (100.00%)
- Collator: 23002/23040 (99.84%)
- RelativeTimeFormat: 23032/23040 (99.97%)
- DurationFormat: 22718/23040 (98.60%)
- Locale: 23040/23040 (100.00%)
- Segmenter: 22230/23040 (96.48%)
- DisplayNames: 23040/23040 (100.00%)

Overall: 227815/230400 (98.88%) Node; 5120/5120 Chrome.

Wall times: 66.5 s Node, 19.8 s Chrome (including launching headless
Chrome once per constructor). The generator reproduced the checked-in
457,943-byte table byte-for-byte in 17.8 s. With scripts, tests, notes
and the small changes to existing files the addition is about 593 KiB.
