#!/usr/bin/env python3
"""Compare glyph ids, advances and offsets for the local ICU Khmer and Myanmar
word lists (tools/gen_sea_words.py) against HarfBuzz. Test tooling only.
Usage: python tools/fonts/sea.py BIN DICT_DIR FONT_DIR [COUNT]
Requires uharfbuzz. Both Noto fixtures have 1000 design units per em.
"""
import pathlib
import random
import subprocess
import sys
import tempfile
import uharfbuzz as hb


def check(script, dictionary, start, end):
    raw = (pathlib.Path(sys.argv[2]) / dictionary).read_text(encoding="utf-8-sig")
    words = [w.strip() for w in raw.splitlines() if w.strip() and
             all(start <= ord(ch) <= end for ch in w.strip())]
    if len(sys.argv) > 4:
        words = random.Random(980).sample(words, min(len(words), int(sys.argv[4])))
    path = pathlib.Path(sys.argv[3]) / ("NotoSans" + script + "-Regular.ttf")
    face = hb.Face(path.read_bytes())
    assert face.upem == 1000
    font = hb.Font(face)
    with tempfile.TemporaryDirectory() as d:
        cases = pathlib.Path(d) / "words.txt"
        cases.write_text("\n".join(words), encoding="utf-8")
        rows = subprocess.check_output([sys.argv[1], "positions", path, cases], text=True, timeout=90).splitlines()
    assert len(rows) == len(words)
    same, widths = 0, 0
    for word, row in zip(words, rows):
        b = hb.Buffer()
        b.add_utf8(word.encode())
        b.guess_segment_properties()
        hb.shape(font, b)
        ref = [(g.codepoint, p.x_advance, p.x_offset, p.y_offset)
               for g, p in zip(b.glyph_infos, b.glyph_positions)]
        got = [tuple(round(float(x)) for x in part.split(":")) for part in row.split(",") if part]
        same += ref == got
        widths += sum(g[1] for g in ref) == sum(g[1] for g in got)
    print(script, len(words), "glyphs and placement", same, "widths", widths)


check("Khmer", "khmerdict.txt", 0x1780, 0x17FF)
check("Myanmar", "burmesedict.txt", 0x1000, 0x109F)
