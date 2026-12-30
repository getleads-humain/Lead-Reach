"""Compare two local CLI builds using only checked-in photographs."""
import base64
from io import BytesIO
import json
from pathlib import Path
from statistics import median
import subprocess
import sys
import tempfile

from PIL import Image

assets = Path('tests/corpus/assets').resolve()
inputs = [assets / name for name in ['photo1.jpg', 'photo2.jpg', 'photo3.jpg', 'progressive.jpg']]
assert all(path.is_file() for path in inputs)
builds = sys.argv[1:]
assert builds
with tempfile.TemporaryDirectory() as tmp:
    path = Path(tmp) / 'index.html'
    for mode in ('below', 'one', 'four'):
        style = 'padding-top:900px' if mode == 'below' else ''
        src = f'<!doctype html><body style="margin:0;{style}">'
        for img in inputs[:1 if mode == 'one' else 4]:
            src += f'<img width="512" height="320" src="{img.as_uri()}">'
        path.write_text(src)
        pixels = None
        values = {exe: [] for exe in builds}
        for i in range(8):
            for exe in builds[::1 if i % 2 == 0 else -1]:
                cmd = [exe, 'screenshot', '--timings', path.as_uri()]
                result = json.loads(subprocess.check_output(cmd, timeout=30))
                png = base64.b64decode(result['base64'])
                raw = Image.open(BytesIO(png)).convert('RGBA').tobytes()
                if pixels is None:
                    pixels = raw
                assert pixels == raw
                assert (raw != b'\xff' * len(raw)) == (mode != 'below')
                if i:
                    t = result['timings']
                    values[exe].append([t['paint']/1000, t['encode']/1000, len(png)])
        for exe, samples in values.items():
            print(mode, exe, 'paint ms, encode ms, bytes:', *map(median,zip(*samples)),flush=True)
