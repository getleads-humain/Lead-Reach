"""Measure the screen's glyph transfer at known edge positions. Test only.

Run with Python, fonttools, Pillow and the lab's Chrome; pass a release
blood-browser executable to show its measurements alongside Chrome's.
No system font or access to the Internet is needed.
"""
import base64
from io import BytesIO
from pathlib import Path
import subprocess
import sys
import tempfile

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]


def bars(size):
    # At size px/em every design unit is 1/64 of a device pixel.
    glyphs = {'.notdef': TTGlyphPen(None).glyph()}
    cmap = {}
    for i in range(65):
        pen = TTGlyphPen(None)
        pen.moveTo((64, 0))
        pen.lineTo((64, 128+i))
        pen.lineTo((320+i, 128+i))
        pen.lineTo((320+i, 0))
        pen.closePath()
        cmap[0xe000+i] = name = f'g{i}'
        glyphs[name] = pen.glyph()
    f = FontBuilder(size*64, isTTF=True)
    f.setupGlyphOrder(list(glyphs))
    f.setupCharacterMap(cmap)
    f.setupGlyf(glyphs)
    f.setupHorizontalMetrics({g: (512, 64) for g in glyphs})
    f.setupHorizontalHeader(ascent=2048, descent=-1024)
    f.setupNameTable(dict(familyName='Bars', styleName='Regular'))
    f.setupOS2(sTypoAscender=2048, sTypoDescender=-1024, usWinAscent=2048, usWinDescent=1024)
    f.setupPost()
    buf = BytesIO()
    f.save(buf)
    src = base64.b64encode(buf.getvalue()).decode()
    return f"""<!doctype html><meta charset=utf-8><style>
    @font-face {{font-family:Bars;src:url(data:font/ttf;base64,{src})}}
    body{{margin:0;font:{size}px/64px Bars}}</style>""" + ''.join(map(chr, cmap))


def report(name, png):
    im = Image.open(png).convert('RGB')
    # Baseline at y=40. Sample the middle of the vertical and horizontal edges.
    def ink(x, y):
        return tuple(255-c for c in im.getpixel((x, y)))
    right = [ink(8*i+5, 38) for i in range(65)]
    top = [ink(8*i+3, 37) for i in range(65)]
    assert ink(3, 38) == (255,)*3 and top[0] == (0,)*3 and top[-1] == (255,)*3
    print(name, 'distinct RGB values X/Y:', len(set(right)), len(set(top)),
          'full vertical edge:', ink(4, 38), right[0])


with tempfile.TemporaryDirectory() as tmp:
    page = Path(tmp)/'index.html'
    for size in (32, 64):
        html = bars(size)
        page.write_text(html, encoding='utf8')
        subprocess.run([ROOT/'tests/run', 'chrome', '--url', page.as_uri(), '--width', '600',
                        '--height', '100', '--out', tmp], cwd=ROOT, timeout=30, check=True,
                       stdout=subprocess.DEVNULL)
        report(f'Chrome {size}', Path(tmp)/'ref.png')
        if len(sys.argv) > 1:
            data = subprocess.check_output([sys.argv[1], 'screenshot', '--viewport', '600x100',
                                            '--html', html], timeout=15)
            report(f'Blood  {size}', BytesIO(data))
