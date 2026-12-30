"""Median PNG times in milliseconds, encoded bytes, verified by decode."""
from pathlib import Path
import subprocess
import sys

fonts = sorted(Path('/usr/share/fonts/truetype/liberation').glob('*.ttf'))
for path in sorted(Path(sys.argv[1]).glob('*.html')):
    cmd = [sys.argv[2],path,sys.argv[3],'--png',*fonts]
    out = subprocess.check_output(cmd,text=True,timeout=90)
    print(path.stem, *(f'{name} {int(ns)/1e6:.3f} {size}'
          for _, name, ns, size in (row.split() for row in out.splitlines() if row.startswith('png '))),flush=True)
