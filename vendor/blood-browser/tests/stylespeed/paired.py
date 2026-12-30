"""Interleave first-pass and repeated measurements of two release probes."""
from pathlib import Path
from statistics import median
import subprocess
import sys

rounds = int(sys.argv[4]) if len(sys.argv) > 4 else 6
assert rounds > 0
root, builds = Path(sys.argv[1]), sys.argv[2:4]
assert len(builds) == 2 and builds[0] != builds[1]
fonts = sorted(Path('/usr/share/fonts/truetype/liberation').glob('*.ttf'))
assert fonts
print('input build parse ua sheets firstStyle firstLayout style layout (median ms)')
for path in sorted(root.glob('*.html')):
    samples = {exe: ([], []) for exe in builds}
    for i in range(rounds):
        for exe in builds[::1 if i % 2 == 0 else -1]:
            output = subprocess.check_output([exe, path, '3', *fonts], text=True, timeout=90)
            setup, first, *warm = (r.split() for r in output.splitlines())
            assert setup[0] == 'setup' and len(warm) == 3
            samples[exe][0].append(list(map(int, setup[1:4] + first[1:3])))
            samples[exe][1].extend(list(map(int, r[1:3])) for r in warm)
    for exe, (fresh, warm) in samples.items():
        print(path.stem, exe, *(round(median(col)/1e6, 3) for group in (fresh, warm) for col in zip(*group)),
              flush=True)
