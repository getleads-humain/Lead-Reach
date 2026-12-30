"""Render independently, compare sRGB channels. No Chrome data enters the probe."""
from pathlib import Path
import subprocess as sp
import sys
import tempfile
from PIL import Image, ImageChops

HERE = Path(__file__).resolve().parent
probe = sys.argv[1]
out = Path(sys.argv[2]).resolve()
out.mkdir(exist_ok=True, parents=True)
font = sp.check_output(["fc-match", "-f", "%{file}", "Arial"], text=True, timeout=5)

for path in sorted(HERE.glob("*.html")):
    ref = out / (path.stem + "-chrome.png")
    ours = out / (path.stem + "-blood.png")
    sp.run([probe, path, ours, font], check=True, timeout=20)
    with tempfile.TemporaryDirectory() as profile:
        sp.run(["google-chrome", "--headless", "--no-sandbox", "--disable-gpu", "--disable-lcd-text", "--font-render-hinting=slight",
                "--hide-scrollbars", "--no-first-run", "--disable-background-networking",
                "--force-device-scale-factor=1", "--window-size=360,240",
                f"--user-data-dir={profile}", f"--screenshot={ref}", path.as_uri()],
               check=True, timeout=20, capture_output=True)
    a, b = [Image.open(p).convert("RGB") for p in (ref, ours)]
    assert a.size == b.size == (360, 240)
    diff = ImageChops.difference(a, b)
    diff.save(out / (path.stem + "-diff.png"))
    r, g, b = diff.split()
    visible = sum(ImageChops.lighter(r, ImageChops.lighter(g, b)).histogram()[17:])
    print(f"{path.stem}: {visible} / 86400 ({visible/864:.3f}%)", flush=True)

page = out / "article.html"
page.write_text('<!doctype html><body style="margin:0;background:#f4f4f4">' + "".join(
    f'<div style="position:absolute;left:{20+i%3*420}px;top:{16+i//3*116}px;'
    'width:372px;height:88px;border:2px solid #cceeff;background:#ffffff;'
    'font-family:Arial;font-size:16px;line-height:21px;color:#123456">'
    'A page of news and ideas, gathered in one place. Read the latest articles, '
    'find local events and explore the archives for more stories.</div>'
    for i in range(18)))
sp.run([probe, page, out / "article.png", font, "bench"], check=True, timeout=40)
