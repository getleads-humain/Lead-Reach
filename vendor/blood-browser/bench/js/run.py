"""Cold JS comparisons. Run from anywhere; use --fetch once for pinned third party scripts."""
import argparse
import hashlib
import json
from pathlib import Path
import statistics
import subprocess
import sys
import tempfile

here = Path(__file__).resolve().parent
repo = here.parents[1]
bin_path = repo / 'out/jsbench'


def fixture(name):
    return here / 'fixtures' / (name + '.js')


def fetch(download):
    fixture('x').parent.mkdir(exist_ok=True)
    for line in (here / 'fixtures.lock').read_text().splitlines():
        name, url, sha = line.split()
        path = fixture(name)
        if download and not path.exists():
            data = subprocess.check_output(['curl','-fsSL','--max-time','30',url], timeout=35)
            if hashlib.sha256(data).hexdigest() != sha:
                sys.exit('bad download: ' + name)
            path.write_bytes(data)
        if not path.exists() or hashlib.sha256(path.read_bytes()).hexdigest() != sha:
            sys.exit('missing or altered fixture: ' + name + ' (run --fetch)')


def cases(external):
    for path in sorted((here/'kernels').glob('*.js')):
        yield path.stem, path.read_text(), ''
    if not external:
        return
    setup = 'function BenchmarkSuite(){} function Benchmark(){} function alert(msg){throw Error(msg)}'
    for name, fn in [('richards','runRichards'),('deltablue','deltaBlue')]:
        yield name, fixture(name).read_text() + '\n;' + fn + '(); "ok"', setup
    for name, probe in [('react','React.version'),('react-dom','ReactDOM.version'),
                        ('vue','Vue.version'),('jquery','jQuery.fn.jquery'),('lodash','_.VERSION')]:
        lib = fixture(name).read_text()
        if name == 'react-dom':
            lib = fixture('react').read_text() + '\n;' + lib
        dom = (here / 'dom.js').read_text()
        yield name, lib + '\n;' + probe, dom
        if name != 'react':
            render = name.split('-')[0]
            yield render+'-render', lib+'\n;'+(here/'render'/(render+'.js')).read_text(), dom


def sample(cmd):
    p = subprocess.run(cmd, capture_output=True, timeout=9, text=True)
    if p.returncode:
        raise ValueError(f'{cmd[0]} exit {p.returncode}: {p.stderr[-450:]}')
    realm, ns, gc, result = p.stdout.strip().split('\t')
    if not int(ns):
        raise ValueError(json.loads(result).splitlines()[0])
    return int(realm), int(ns), int(gc), json.loads(result)


def compare(paths, count, render, baseline):
    rows = []
    for i in range(count):
        ref = sample(['node',here/'node.cjs',*paths])
        cold = sample(['node','--jitless',here/'node.cjs',*paths])
        # Alternate order to distribute load and frequency drift.
        if baseline and i % 2:
            old = sample([baseline,'1',*paths])
        ours = sample([bin_path,'1',*paths])
        if baseline and i % 2 == 0:
            old = sample([baseline,'1',*paths])
        if baseline and old[3] != ref[3]:
            raise ValueError(f'baseline checksum mismatch {old[3]} vs {ref[3]}')
        if ref[3] != cold[3] or ref[3] != ours[3] or (render and ref[3] != '100:row 99'):
            raise ValueError(f'checksum mismatch blood={ours[3]} jitless={cold[3]} node={ref[3]}')
        rows.append((ours[1],cold[1],ref[1],ours[0],ours[2],old[1] if baseline else 0))
    b,j,n,r,g,previous = [statistics.median(c)/1e6 for c in zip(*rows)]
    extra = f'\t{previous:.3f}\t{previous/b:.2f}' if baseline else ''
    return f'{b:.3f}\t{j:.3f}\t{n:.3f}\t{b/j:.2f}\t{b/n:.2f}\t{r:.3f}\t{g:.3f}\t{ours[3]}{extra}'


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--fetch',action='store_true')
    p.add_argument('--local',action='store_true',help='only in-tree kernels')
    p.add_argument('--baseline', type=Path, help='older release jsbench binary to compare')
    p.add_argument('--no-build',action='store_true')
    p.add_argument('-n',type=int,default=5)
    p.add_argument('names',nargs='*')
    args = p.parse_args()
    if args.n < 1:
        p.error('need at least one sample')
    if not args.local:
        fetch(args.fetch)
    if not args.no_build:
        bin_path.parent.mkdir(exist_ok=True)
        subprocess.run(['blood','build','jsbench.main','-o',bin_path],cwd=repo,check=True,
                       stdout=sys.stderr,timeout=240)
    extra = '\tbaseline_ms\tspeedup' if args.baseline else ''
    print('case\tblood_ms\tjitless_ms\tnode_ms\tb/j\tb/n\trealm_ms\tgc_ms\tresult'+extra)
    failed = False
    selected = set(args.names)
    with tempfile.TemporaryDirectory() as tmp:
        for name, src, setup in cases(not args.local):
            if args.names and name not in selected:
                continue
            selected.discard(name)
            paths = [Path(tmp)/'script.js']
            paths[0].write_text(src)
            if setup:
                paths.append(Path(tmp)/'setup.js')
                paths[1].write_text(setup)
            try:
                status = compare(paths,args.n,name.endswith('-render'),args.baseline)
            except (ValueError,subprocess.TimeoutExpired) as e:
                status = 'FAIL\t'+str(e).replace('\n',' ')[:400]
                failed = True
            print(name,status,sep='\t',flush=True)
    if selected:
        p.error('unknown: '+','.join(sorted(selected)))
    return int(failed)


if __name__ == '__main__':
    sys.exit(main())
