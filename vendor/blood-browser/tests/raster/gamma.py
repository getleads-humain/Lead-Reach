"""Measure grayscale text transfer using an unhinted font of known vertical bars.
Test only. Requires fonttools, Node and Chrome. No system font or text shaping dependency.
"""
from pathlib import Path
from subprocess import run, check_output
from tempfile import TemporaryDirectory
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

# At 64px/em, glyph i ends 2 + i/64 pixels from the left. One sample
# in the middle of the right-hand edge gives the transfer for i/64.
with TemporaryDirectory() as tmp:
    root = Path(tmp)
    glyphs = {'.notdef': TTGlyphPen(None).glyph()}
    cmap = {}
    for i in range(65):
        pen = TTGlyphPen(None)
        x = 128 + i
        pen.moveTo((64, 0))
        pen.lineTo((64, 1024))
        pen.lineTo((x, 1024))
        pen.lineTo((x, 0))
        pen.closePath()
        cmap[0xe000 + i] = f'g{i}'
        glyphs[f'g{i}'] = pen.glyph()
    f = FontBuilder(4096, isTTF=True)
    f.setupGlyphOrder(list(glyphs))
    f.setupCharacterMap(cmap)
    f.setupGlyf(glyphs)
    f.setupHorizontalMetrics({g: (512, 64) for g in glyphs})
    f.setupHorizontalHeader(ascent=2048, descent=-1024)
    f.setupNameTable(dict(familyName='Bars', styleName='Regular'))
    f.setupOS2(sTypoAscender=2048, sTypoDescender=-1024, usWinAscent=2048, usWinDescent=1024)
    f.setupPost()
    f.save(root / 'bars.ttf')
    html = """<!doctype html><style>
    @font-face {font-family:bars;src:url(bars.ttf)}
    body {margin:0;font:64px/64px bars}
    </style>"""
    colors = [0, 36, 73, 109, 146, 182, 219, 255]
    for v in colors:
        bg = 'white' if v < 128 else 'black'
        html += f'<div style="background:{bg};color:rgb({v},{v},{v})">' + ''.join(map(chr, cmap)) + '</div>'
    (root / 'index.html').write_text('<meta charset=utf-8>' + html)
    png = root / 'bars.png'
    run(['google-chrome', '--no-sandbox', '--headless', '--disable-gpu', '--disable-lcd-text', '--font-render-hinting=slight', '--window-size=640,640',
         '--force-device-scale-factor=1', '--virtual-time-budget=2000', f'--user-data-dir={root}/profile',
         f'--screenshot={png}', (root / 'index.html').as_uri()], check=True, timeout=30, capture_output=True)
    code = """import {readPng} from './png.mjs'; import {readFileSync} from 'node:fs';
    process.stdout.write(readPng(readFileSync(process.argv[1])).px)"""
    px = check_output(['node', '--input-type=module', '-e', code, png], cwd=Path(__file__).parent)
    for j, v in enumerate(colors):
        y = 64*j + 32
        bg = 255 if v < 128 else 0
        row = [px[(y*640 + 8*i + 2)*4] for i in range(65)]
        transfer = [round(255*(sample-bg)/(v-bg)) for sample in row]
        print(v, transfer)
        assert transfer[0] == 0 and transfer[-1] == 255, 'font failed to load'
