"""Static style/geometry equality, including every public computed property.
Use the same probe source on both revisions. No page details or digests leave the process.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import subprocess

parser = argparse.ArgumentParser()
parser.add_argument('directory',type=Path)
parser.add_argument('before',type=Path)
parser.add_argument('after',type=Path)
parser.add_argument('--jobs',type=int,default=2)
args = parser.parse_args()
fonts = sorted(Path('/usr/share/fonts/truetype/liberation').glob('*.ttf'))
paths = sorted(args.directory.rglob('*.html'))
if not paths or not fonts:
    raise SystemExit('Missing inputs or fonts')


def get(build, page):
    try:
        proc = subprocess.run(['prlimit','--as=4294967296','--',build,page,'0',*fonts],
                              stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,timeout=100)
        if proc.returncode:
            return None
        last = proc.stdout.splitlines()[-1].split()
        if len(last)==3 and last[0]==b'check':
            return last[1:]
    except (subprocess.TimeoutExpired,OSError,IndexError):
        return None


def check(page):
    a,b = [get(exe,page) for exe in (args.before,args.after)]
    if not a or not b:
        return int(not a),int(not b),0,0,0
    return 0,0,int(a[0]!=b[0]),int(a[1]!=b[1]),int(a==b)


with ThreadPoolExecutor(max_workers=args.jobs) as ex:
    totals = list(map(sum,zip(*ex.map(check,paths))))
print('inputs',len(paths),'failed old/failed new/style diff/geometry diff/identical',totals)
if totals[-1]!=len(paths):
    raise SystemExit(1)
