"""The last assets: a progressive JPEG and web fonts (a renamed Latin subset of Lato, OFL). Needs pillow, fonttools and brotli."""
import sys
from PIL import Image
from fontTools import subset
from fontTools.ttLib import TTFont
Image.open('photo2.jpg').save('progressive.jpg', quality=70, progressive=True)
for src, stem, kinds in (('Lato-Regular', 'web', ('woff2', None)), ('Lato-Bold', 'web-bold', ('woff',))):
    f = TTFont(f'/usr/share/fonts/truetype/lato/{src}.ttf')
    o = subset.Options(); o.layout_features = ['kern', 'liga']; o.name_IDs = [1, 2]
    s = subset.Subsetter(o); s.populate(unicodes=range(0x20, 0x17F)); s.subset(f)
    for r in f['name'].names:
        if r.nameID == 1: r.string = 'LabWeb'
    for k in kinds:
        f.flavor = k; f.save(f'{stem}.{k or "ttf"}')
