# Parser checks

Run from the root with Blood on PATH. The release driver copies just the
parser, Unicode and RegExp sources and their support files to an isolated
workspace in `out/jsparse`. No test source is evaluated.

```sh
tests/test262/parse.sh --shard 0/1
tests/test262/parse-fixtures.sh
python3 tests/test262/parse.py --bundles --dump
python3 tests/test262/parse.py --fuzz 500000
```

The first command builds the driver and fetches the pinned Test262
`test/language` directory. Run it again after changing Blood files.
For offline runs, pass `--suite PATH/TO/test/language`. Shards are zero-based
over sorted files (e.g. `--shard 0/8`). The report counts strict and sloppy
variants separately; modules and raw tests run once. Parse/early negatives
must fail, resolution and runtime negatives must parse. A mismatch gives
a nonzero exit; see `out/jsparse/failures-I-N` for paths and diagnostics.

The second command fetches versioned npm fixtures, with package scripts
disabled. Dump mode writes Blood's flat arena to `NAME.tree` and an Acorn
preorder listing to `NAME.tree.acorn` in the output directory. The automated
comparison checks operator kinds, byte positions and immediate operator
children for binary, logical, assignment and conditional expressions, not
every AST field. The benchmark times parsing and resolution including the
source copy, not I/O or dumping. It uses the median of five samples of at
least 8 MB each per file. Corpus throughput divides total minified bytes by
the sum of per-file times for one copy each. TypeScript is not minified.

## Measurement at c6eb5f0 (Linux x86-64, Blood 0.0.21)

- Test262 `3bdf15a6e251c469fea90cc613486b84272785a7`: 8,554/8,554
  negatives, 36,423/36,461 positives. The 38 remaining variants use the
  decorators proposal (including auto-accessors), outside the ES2026 AST
  contract. They remain in the denominator and the failure log.
- All seven fixtures parsed; no differences among 109,223 operator trees.
  Minified corpus: 82.26 MB/s. React 151.42, Vue 87.10, jQuery 87.28,
  Lodash 83.77, Three 89.75, D3 64.36 MB/s. TypeScript 126.38 MB/s.
  Rates vary with VM load. This is not an 80 MB/s floor per bundle.
- 500,013 deterministic malformed-byte, token, mutation and depth inputs,
  no traps. The fuzz driver saves a failing framed input as `crash.bin`.
- `std.mem.size_of<js.ast.Node>()` is 20 bytes. Lists, names, references,
  scopes, function records and retained source are separate from that size.
  The parser builds inner functions eagerly: their references are needed
  to compute captures even when bytecode compilation is deferred.
