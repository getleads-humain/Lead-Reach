# HTML parser checks

Run from the repository root with `~/.blood/bin` on PATH. Only the two fetch
commands need network access. The suite checkout lives in the ignored
`third_party/checkouts`. Its pin, 9329e64694e7835d0dcff9811e22856ef6ad16f9,
is the last html5lib-tests commit before the tree fixtures moved to WPT.

```sh
blood pkg fetch
tests/html5lib/fetch.sh
blood test pkg/html pkg/dom --release --slowest 5
tests/html5lib/run.py
tests/html5lib/run.py --shard 1/4 -v
tests/html5lib/run.py --chunk-size 1
tests/html5lib/run.py --filter tree-construction
tests/html5lib/run.py --wpt-trees "$WPT/html/syntax/parsing/resources" --chunk-size 1
tests/html5lib/run.py --mutate /path/to/*.html
tests/html5lib/run.py --bench /path/to/*.html
```

Shards are one-based and partition the expanded cases before filename filtering.
The runner exits nonzero for **any** mismatch. No expected-failure list.
It builds a disposable Blood workspace from base/dom/html. Only the conformance
binary adds a tokenizer sink at the tree-builder callbacks. The benchmark and
mutation binaries do not instrument the parser. The Python side reads fixtures,
compares results and translates the limited scripted fixture operations (literal
writes, attribute edits, element selection and reparenting). This isn't a JS
engine. The script flag also controls noscript parsing. Fragment cases use
the fragment API; chunking splits whole-document bytes and tokenizer text
(between scalar values, after newline normalization).

## Measured here

| Suite | Matched | Notes |
|---|---:|---|
| Tokenizer | 7018/7036 | All initial states. Includes XML infoset coercion cases. |
| Tree, scripting off | 1780/1784 | Includes the fragment contexts. |
| Tree, scripting on | 1765/1769 | Includes the scripted subdirectory. |
| Tree combined | 3545/3553 | |
| Encoding | 83/83 | Encoding detection on raw bytes, including late changes. |
| Serializer | 104/230 | html5lib token streams, not DOM round trips. |
| Total | 10750/10902 | Same results with and without `--chunk-size 1`. |

These are comparisons of observable output, **not** diagnostic codes, counts or
locations. The eight tree differences and eleven tokenizer differences are
processing instructions: this parser implements the newer HTML PI states,
including EOF without emission, instead of always treating them as bogus
comments. Four tokenizer inputs are lone surrogates that Blood UTF-8 strings
cannot represent. Three expect optional coercion to an XML infoset.
The newer WPT `.dat` files at 38815ba225aac5315b7a87d3f9e300f48053e2e7
matched 3904/3904 (1959 off, 1945 on), including PI cases. This is the
tree fixture directory only, not a browser WPT result.

The html5lib serializer accepts incomplete streams and has its own output
options. The adapter passes the tokens through the production tag and leaf
writers. It does **not** implement optional-tag omission, minimized attributes,
choice of quote character, encoding injection, whitespace filters or other
html5lib formatting options. DOM serialization uses explicit tags, quoted
attributes and the current HTML escaping rules. Test inner/outer markup,
template contents, shadow-root inclusion, raw text and XML via the Blood tests.

`--mutate` compares full and randomly chunked parses of 500 corrupted
16 KiB windows per supplied file. All 1500 passed on the three local files
below. Unit fuzz tests also cover raw bytes, all decoder families, malformed
tag sequences, fragment parsing and 100,000 nested divs (16 ms in the release
test on this VM). These are regression checks, not a proof against all inputs.

Release `--bench` includes sniffing, decoding, DOM construction and teardown,
not file I/O. One warmup; at least three iterations per sample. Medians of
three samples on local WHATWG documents, in decimal MB/s:

| File | Bytes | Nodes | MB/s |
|---|---:|---:|---:|
| Encoding Standard (encoding.html) | 621263 | 17466 | 261.5 |
| HTML single-page (full.html) | 16101186 | 743894 | 135.4 |
| HTML parsing chapter (parsing.html) | 883633 | 35015 | 129.1 |

```bash
tests/html5lib/run.py --bench /tmp/dl/e/{encoding,full,parsing}.html /tmp/dl/e/{encoding,full,parsing}.html /tmp/dl/e/{encoding,full,parsing}.html
tests/html5lib/run.py --mutate /tmp/dl/e/*.html
```

## Parser decisions and limits

* Network bytes: BOM, transport charset, 1024-byte prescan, then **windows-1252**.
  Valid UTF-8 alone is not a declaration. Use `parse_text` for text already
  decoded. Whole-input `parse` replays a late incompatible charset; streaming
  callers retain the original bytes and restart with `Parser.late_encoding()`
  if nonempty. See `pkg/html/parser.blood` for the nested write protocol.
* The open stack is iterative. Beyond 512 open elements ordinary children are
  placed as siblings to protect downstream consumers. Equal-formatting-entry
  searches are limited to 256 entries. Selectedcontent cloning has a 16 MiB
  estimated per-parser budget. Dynamic selection updates belong to the DOM.
* `serialize` assumes scripting for noscript. `serialize_with` can override this
  and opt into serializable or explicitly listed shadow roots.
* `parse_xml_checked` fails with a normalized byte offset; `parse_xml` returns
  a parsererror document instead. The first-party Blood XML scanner handles
  lexical validation. Tree construction resolves namespaces, enforces one
  root and balanced tags, and never loads external resources. No DTD validation
  or user-defined entity expansion. The DOM stores unfamiliar namespaces as
  Ns.Other; namespace declarations and prefixes survive, but the DOM cannot
  distinguish every arbitrary URI after node moves.
* Regenerate tables from WHATWG data with
  `python3 tools/gen_entities.py entities.json` and
  `python3 tools/gen_encodings.py encodings.json indexes.json`.
