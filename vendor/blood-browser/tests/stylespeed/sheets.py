"""Fresh engine per pass. Compare author parse and index times after text extraction."""
import argparse
from pathlib import Path
from statistics import median
import subprocess

parser = argparse.ArgumentParser()
parser.add_argument('directory',type=Path)
parser.add_argument('before',type=Path)
parser.add_argument('after',type=Path)
parser.add_argument('--pairs',type=int,default=10)
parser.add_argument('--repeat',type=int,default=5)
a = parser.parse_args()
assert a.pairs > 0 and a.repeat > 0
print('input build rules firstParse firstIndex parse index (median ms)')
for i,path in enumerate(sorted(a.directory.glob('*.html'))):
    samples = [[[],[]],[[],[]]]
    counts = set()
    for j in range(a.pairs):
        for k in (j%2,1-j%2):
            cmd = [(a.before,a.after)[k],path,str(a.repeat),'--sheets']
            out = subprocess.run(cmd,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=60)
            if out.returncode:
                raise SystemExit('failed probe')
            rows = out.stdout.splitlines()
            assert len(rows) == a.repeat+1
            for n,row in enumerate(rows):
                tag,p,b,count = row.split()
                assert tag == b'sheets'
                counts.add(int(count))
                samples[k][int(n>0)].append((int(p),int(b)))
    assert len(counts) == 1
    for b,groups in enumerate(samples):
        print(i,b,next(iter(counts)),*(round(median(v)/1e6,3) for group in groups for v in zip(*group)),flush=True)
