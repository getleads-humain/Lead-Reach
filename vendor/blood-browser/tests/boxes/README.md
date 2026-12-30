# Box positions against Chrome

`node tests/boxes/run.mjs BROWSER` lays out small pages (`cases/*.html`) and compares every marked box with the answers recorded from Chrome (`cases/*.txt`). `known.txt` lists the lines that still differ. The recorded widths of text need the same fonts as the machine that recorded them (Liberation Sans for Arial).

- `record.mjs [case...]` asks Chrome again. It needs `playwright-core` (`PLAYWRIGHT=path`).
- `column.mjs BROWSER FIRST COUNT` does the same for flex columns with items of fixed height.
- `random.mjs BROWSER FIRST COUNT` compares random layouts, made by `gen.mjs` from a seed, with Chrome, and shrinks each difference to its smallest form.
