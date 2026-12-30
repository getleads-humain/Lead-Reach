"""Time or verify a synchronous style write, layout and geometry read."""
from pathlib import Path
from statistics import median
import subprocess
import sys

root, exe, count = Path(sys.argv[1]), sys.argv[2], int(sys.argv[3])
fonts = sorted(Path('/usr/share/fonts/truetype/liberation').glob('*.ttf'))
assert fonts
for path in sorted(root.glob('*.html')):
    for mode in ('--paint', '--layout'):
        run = subprocess.run([exe, path, str(count), mode, *fonts], text=True,
                             stdout=subprocess.PIPE, timeout=160)
        if run.returncode:
            print(path.stem, mode, run.stdout, flush=True)
            run.check_returncode()
        rows = [r.split() for r in run.stdout.splitlines() if r.startswith('edit ')][1:]
        if not count:
            checks = [r for r in run.stdout.splitlines() if r.startswith('verify ')]
            assert len(checks) == 3
            print(path.stem, mode, *checks, flush=True)
        else:
            assert len(rows) == count
            print(path.stem, mode, rows[0][3], *(round(median(int(r[i]) for r in rows)/1e6, 4)
                  for i in (1, 2)), sorted({r[6] for r in rows}), flush=True)
