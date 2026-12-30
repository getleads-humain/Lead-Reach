# ECMAScript regular expressions

Run from the root with Blood 0.0.21 on PATH and Node 24 (measurements:
v24.22.1, Unicode 17). No Node or host calls in the matcher. The standalone
driver builds just the pure regexp files and base under out/regexp.

- `blood test --release --engine native pkg/engine -k regexp`: parser, matcher,
  allocation budget on warmed scratch, GC, runtime and interpreter tests.
- `tests/regexp/run.sh matrix`: **44,129/44,129** against Node. Includes 139
  hand-picked cases, quantifier/capture combinations, every byte in long
  scans, and all aliases from the Unicode tables. Both this and random
  mode compare syntax acceptance, match/no-match, and both offsets of
  every capture (including absent captures). Both input widths run on
  Latin-1 subjects. UTF-16 offsets also check the matched substrings.
- `tests/regexp/run.sh 100000 123456`: **100,100/100,139** on the harder
  random grammar and malformed patterns, including the same hand-picked cases.
  The command fails on any difference; no expected-failure filter.
  23 differences involve nested duplicate names (e.g. Node accepts
  (?<n>(?<n>a)|b) although both groups can participate). Seven involve
  searching inside a surrogate pair, five involve scoped flags, and four
  involve single characters in case-insensitive v string sets. We keep
  the grammar, code-point boundaries, local modifiers and case folding
  rather than adopting engine quirks. See regexp_tests.blood for minimal
  examples. These differences are not counted as passes.
- `tests/regexp/run.sh fuzz 42 100000`: **200,041** cases without a trap
  or width disagreement. Includes unpaired surrogates, very deep syntax,
  huge bounds and explosive searches. 123,456 compile refusals, 5 Budget.
- `blood build jsprobe.main -o out/jsprobe && node tests/regexp/builtins.mjs`:
  **2,720/2,720** complete scripts against Node. Compares exec, lastIndex,
  flags/source, indices, named groups, legacy statics, test, escape,
  search, match, matchAll iteration, split, replace and replaceAll including
  JS callbacks. JSON serializes the observations, not the regexp itself.

## test262

Runtime results on 3b7cfb1 plus the regexp changes, test262 pin
3bdf15a6e251c469fea90cc613486b84272785a7. Count strict and sloppy
separately. No skips or process failures. These are **not** all passing.

    python3 tests/test262/run.py built-ins/RegExp --report out/regexp/test262.json
    python3 tests/test262/run.py built-ins/String/prototype/{match,matchAll,replace,replaceAll,search,split} language/literals/regexp annexB/built-ins/RegExp --report out/regexp/strings.json

- built-ins/RegExp: **2,024/3,792**. Of 1,768 failures, 1,234 report
  "Not a function" (notably the generated property tests' regExpUtils.js
  uses String.fromCodePoint.apply and Array.prototype.join). Another 428
  report missing Object or Array. Sixteen parse failures use the separate
  regexp-buffer-boundaries feature (\A, \z, \Z), not enabled for ES2026.
  Rerun as core built-ins land; missing prerequisites can mask matcher
  failures. Other failures include wrong exception types and missing
  eval, class, switch and cross-realm support.
- String methods above: **294/676**; language/literals/regexp **432/480**;
  annexB/built-ins/RegExp **54/126**.

## Search timings

`tests/regexp/run.sh bench`: ns/input, one run, 100,000 iterations per
row after warm-up, release build, Latin-1. Compare repeated exec calls on
precompiled expressions (including all matches of global patterns), not
constructors or end-to-end String methods. Comma split measures finding
the delimiters. The runner compares checksums of match ends. Node makes
JS result arrays; Blood reuses captures. Short timings vary between runs.

| Pattern | Blood | Node |
| --- | ---: | ---: |
| trim | 151 | 151 |
| comma split | 177 | 855 |
| URL | 78 | 63 |
| email | 56 | 56 |
| HTML tag | 169 | 204 |
| template | 114 | 153 |
| date | 53 | 58 |
| [a-z]+ | 68 | 639 |
| .*x | 87 | 502 |
| \s+ | 65 | 825 |

## Integration and limits

Use js.regexp.compile on UTF-16. For HTML pattern use v and wrap the
pattern in ^(?:...)$ for a whole-value match. For JS literals use
Runtime.new_regexp; the original source and flags live on the object.
The runtime shares up to eight compiled patterns (no GC references);
a cache miss recompiles, never shares lastIndex. Natives implement the
symbol protocol via ordinary property accesses and calls.

Execution is an iterative bytecode loop. After a small linear allowance,
the matcher memoizes branch and repetition states, including live loop
counts and empty checks, when no backreference depends on capture history.
Assertion bodies are not memoized. The linear path is conditional on
the state table fitting; very large counted products, backreferences
and assertion work are still bounded by the step and stack budgets.
Memo bits and backtracking frames each have a 128 MiB ceiling. Budget
terminates the JS execution, not a false negative. Compilation caps source
at 1,048,576 units, nesting at 1,000 per grammar, groups at 65,535 and
charges expanded sets and name lookups against a work limit.

To regenerate the 22,806 bytes of packed Unicode data, run
`node tests/regexp/gen_regexp_unicode.mjs UCD_DIR` with Unicode 17
PropertyValueAliases.txt, CaseFolding.txt, emoji-sequences.txt and
emoji-zwj-sequences.txt. Node supplies the property reference sets only
at generation time. The checked-in data is sufficient to build.
