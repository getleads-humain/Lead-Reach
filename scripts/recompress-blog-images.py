#!/usr/bin/env python3
"""Recompress public/blog PNGs for the deploy package.

Downscales anything wider than 1344px to 1344px (keeps aspect ratio) and
quantizes to an adaptive 256-colour palette PNG. Paths and formats stay
unchanged so no code references break. Run once, commit the result.
"""
from PIL import Image
import glob
import os

MAX_W = 1344
total_before = 0
total_after = 0
changed = 0

for path in sorted(glob.glob("public/blog/**/*.png", recursive=True)):
    size_before = os.path.getsize(path)
    total_before += size_before
    im = Image.open(path)
    if im.width > MAX_W:
        h = round(im.height * MAX_W / im.width)
        im = im.resize((MAX_W, h), Image.LANCZOS)
    # Quantize to adaptive 256-colour palette (RGB PNGs only)
    if im.mode in ("RGB", "RGBA"):
        q = im.quantize(colors=256, method=Image.MEDIANCUT, dither=Image.FLOYDSTEINBERG)
    else:
        q = im
    tmp = path + ".tmp.png"
    q.save(tmp, "PNG", optimize=True)
    size_after = os.path.getsize(tmp)
    if size_after < size_before * 0.95:  # keep only if meaningfully smaller
        os.replace(tmp, path)
        changed += 1
        total_after += size_after
    else:
        os.remove(tmp)
        total_after += size_before

print(f"files: {len(glob.glob('public/blog/**/*.png', recursive=True))}, changed: {changed}")
print(f"total: {total_before/1e6:.1f} MB -> {total_after/1e6:.1f} MB")
