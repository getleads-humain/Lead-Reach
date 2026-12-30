"""Isolate release-to-release shifts without starting a Node process between pairs."""
import argparse
from pathlib import Path
import random
from statistics import median
import tempfile

import run


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('baseline',type=Path)
    parser.add_argument('candidate',type=Path)
    parser.add_argument('-n',type=int,default=32)
    args = parser.parse_args()
    if args.n < 2:
        parser.error('need at least two pairs')
    run.fetch(False)
    rng = random.Random(4096)
    print('case\tbaseline_ms\tcandidate_ms\tmedian_speedup\tlow\thigh\twins')
    with tempfile.TemporaryDirectory() as d:
        for name,src,setup in run.cases(True):
            paths=[Path(d)/'script.js']
            paths[0].write_text(src)
            if setup:
                paths.append(Path(d)/'setup.js')
                paths[1].write_text(setup)
            expected=run.sample(['node','--jitless',run.here/'node.cjs',*paths])[3]
            times=[[],[]]
            for i in range(args.n):
                for j in (i%2,1-i%2):
                    exe=(args.baseline,args.candidate)[j]
                    _,ns,_,result=run.sample([exe.resolve(),'1',*paths])
                    if result!=expected:
                        raise ValueError(f'{name} checksum mismatch')
                    times[j].append(ns/1e6)
            ratios=[a/b for a,b in zip(*times)]
            boot=sorted(median(rng.choices(ratios,k=args.n)) for _ in range(5000))
            print(name, *(round(x,3) for x in (median(times[0]),median(times[1]),median(ratios),
                                              boot[124],boot[4874])), sum(x>1 for x in ratios),
                  sep='\t',flush=True)


if __name__=='__main__':
    main()
