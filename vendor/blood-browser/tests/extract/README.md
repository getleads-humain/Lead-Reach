# Extraction checks

From the repository root, `blood test pkg/extract --show-output --timeout 90`.
The Blood runner lives in `pkg/extract/conformance_tests.blood` so it participates
in ordinary package testing. The JSON lines are input HTML and independently
specified expected output, not snapshots. The document URL is
`https://example.org/a/`. Mode selects Markdown (md), main content (main),
text, table JSON or CSV, or one disabled option. Markdown includes the final LF.

Cases marked roundtrip also pass through Blood md (GFM, trusted fixture HTML
enabled for sub/sup/kbd), then html.parse again. Compare visible text after
collapsing spaces, not the structure. Don't expect text equality when the
conversion deliberately adds labels, drops a gutter or turns math into TeX.
For example, the HTML parser closes a paragraph before a dialog, so even
a closed dialog between two words inside a paragraph leaves a block break.
The independent fuzz test uses a fixed seed, malformed HTML tokens and
3,000 inputs. A separate DOM test goes 50,000 levels deep.

## Local manual comparison and timing

Use saved HTML pages. The script compares converter counts and saves both
outputs for reading; it does not fetch or update expectations. Example with
the system documentation installed on the development VM:

```sh
tmp=$(mktemp -d)
npm install --prefix "$tmp" --ignore-scripts --no-audit turndown@7.2.0
export NODE_PATH="$tmp/node_modules"
for page in /usr/share/doc/ninja-build/manual.html \
            /usr/share/doc/restic/html/050_restore.html \
            /usr/share/doc/nano/faq.html \
            /usr/share/doc/libexpat1-dev/expat.html/reference.html; do
    out="$tmp/$(basename "$page").md"
    EXTRACT_PAGE="$page" EXTRACT_OUTPUT="$out" timeout 240 blood test pkg/extract \
        --release -k 'saved page' --timeout 90 --show-output
    node tests/extract/compare.cjs "$page" "$out"
    diff -u "$out.turndown" "$out" >"$out.diff" || test $? = 1
done
```

Timing uses input HTML bytes, 100 calls after parsing and a warm-up. No I/O,
parse or CSS computation in the timed loop. These are sample pages, not an
aggregate web benchmark. Differences inspected:

- Restic: both writers retained private-use heading permalink glyphs. Fixed
  in extract by closing inline formats while still in heading context and
  recognizing single icon glyphs on fragment links. See the last heading cases.
- Nano: seven fewer bracketed links because the label was itself an address;
  these are emitted as angle-bracket autolinks.
- Ninja and Expat: fenced examples here versus indented blocks in Turndown.
  Raw heading counts also catch comment lines inside examples. Head titles
  are intentionally omitted, and relative links resolved.
