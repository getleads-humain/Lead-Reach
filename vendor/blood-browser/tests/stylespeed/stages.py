"""Aggregate offline stages. No site names, inputs, subprocess logs or hashes printed."""
from pathlib import Path
import argparse
import statistics
import subprocess
import tempfile

NAMES = ['parse','UA','sheet/index','style','layout','paint','encode']


def run(exe, page, verify=False):
    args = [exe,page,'0']
    if not verify:
        args.append('--stages')
    args += sorted(Path('/usr/share/fonts/truetype/liberation').glob('*.ttf'))
    with tempfile.TemporaryFile() as log:
        proc = subprocess.run(['/usr/bin/time','-f','%M','prlimit','--as=4294967296','--',*args],
                              stdout=subprocess.PIPE, stderr=log, timeout=90, check=False)
        if proc.returncode:
            raise ValueError('probe failed')
        log.seek(0)
        rss = int(log.read().splitlines()[-1])
    setup, frame, last = (r.split() for r in proc.stdout.splitlines())
    if verify:
        assert last[0] == b'check'
        return last
    assert setup[0] == b'setup' and frame[0] == b'iter' and last[0] == b'stages'
    return [int(x)/1e6 for x in setup[1:4]+frame[1:3]+last[1:3]]+[rss],last[-1]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('directory',type=Path)
    parser.add_argument('builds',type=Path,nargs='+')
    parser.add_argument('--rounds',type=int,default=5)
    parser.add_argument('--verify',action='store_true')
    a = parser.parse_args()
    pages = sorted(a.directory.glob('*.html'))
    if not pages or a.rounds < 1:
        raise SystemExit('No samples')
    results = {exe:[] for exe in a.builds}
    failed = mismatch = 0
    for page in pages:
        samples = {exe:[] for exe in a.builds}
        png, checks = set(),set()
        try:
            for i in range(a.rounds):
                for exe in a.builds[::1 if i%2==0 else -1]:
                    times, fingerprint = run(exe,page)
                    samples[exe].append(times)
                    png.add(fingerprint)
            if a.verify:
                for exe in a.builds:
                    checks.add(tuple(run(exe,page,True)))
        except (ValueError,subprocess.TimeoutExpired):
            failed += 1
            continue
        if len(png)>1 or len(checks)>1:
            mismatch += 1
        for exe in a.builds:
            results[exe].append(list(map(statistics.median,zip(*samples[exe]))))
    print('inputs',len(pages),'failed',failed,'different',mismatch)
    for i, rows in enumerate(results.values()):
        if not rows:
            continue
        *times,rss = zip(*rows)
        stages = sorted(zip(NAMES,map(sum,times)),key=lambda t:-t[1])
        print('build',i+1,'total ms per stage (sum of page medians)')
        print(' '.join(f'{name}={value:.2f}' for name,value in stages))
        print('total',round(sum(map(sum,times)),2),'median/max RSS KiB',statistics.median(rss),max(rss))
    if failed or mismatch:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
