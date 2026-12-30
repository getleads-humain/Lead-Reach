"""Real web bindings. Use Chrome only as a DOM test reference, not as implementation."""
import argparse
import html
import json
from pathlib import Path
import re
from statistics import median
import subprocess
import sys
import tempfile

here = Path(__file__).resolve().parent
repo = here.parents[1]
binary = repo / 'out/jsdom'
doc = '<!doctype html><html><head></head><body><div id=root></div><table><tbody id=t></tbody></table>'


def programs():
    for path in sorted((here/'dom').glob('*.js')):
        yield path.stem, "const root=document.getElementById('root');\n"+path.read_text(), 'run()'
    # domapi fixture, run its code as-is.
    rows = repo / 'tests/bench/rows.html'
    src = rows.read_text().split('<script>')[1].split('</script>')[0]
    yield 'rows', '', src+'\n;JSON.stringify(result)'


def chrome(tmp, setup, src):
    # A fresh browser and document per sample, outside the measured interval.
    # Indirect eval runs a classic script with a completion value.
    page = tmp/'test.html'
    page.write_text(doc+'<script>'+setup+'</script><script>\n'+
        'document.querySelectorAll("script").forEach(s=>s.remove());'+
        'var before=performance.now();var answer=(0,eval)('+json.dumps(src)+');'+
        'var elapsed=performance.now()-before;document.body.textContent=JSON.stringify([elapsed,String(answer)]);'+
        '</script></body></html>')
    with tempfile.TemporaryDirectory() as profile:
        proc = subprocess.run(['google-chrome','--headless','--no-sandbox','--disable-gpu',
            '--disable-background-networking','--no-first-run','--user-data-dir='+profile,
            '--dump-dom',page.as_uri()],capture_output=True,timeout=40,text=True,check=True)
    body = re.search(r'<body>(.*?)</body>',proc.stdout,re.S)
    if not body:
        raise ValueError('Chrome returned no body')
    ms,result = json.loads(html.unescape(body.group(1)))
    return ms,0,result


def blood(tmp, exe, setup, src):
    (tmp/'setup.js').write_text(setup)
    (tmp/'run.js').write_text(src)
    line = subprocess.check_output([exe,'1',tmp/'setup.js',tmp/'run.js'],timeout=35,text=True)
    ns,gc,result = line.strip().split('\t')
    if not int(ns):
        raise ValueError(json.loads(result))
    return int(ns)/1e6,int(gc)/1e6,json.loads(result)


def compare(args, tmp, name, setup, src):
    current,ref,old = [],[],[]
    for i in range(args.n):
        if not args.no_chrome:
            ref.append(chrome(tmp,setup,src))
        if args.baseline and i%2:
            old.append(blood(tmp,args.baseline,setup,src))
        current.append(blood(tmp,binary,setup,src))
        if args.baseline and i%2 == 0:
            old.append(blood(tmp,args.baseline,setup,src))
    def checksum(sample):
        return json.loads(sample[2])['nodes'] if name == 'rows' else sample[2]
    values = {checksum(x) for x in current+ref+old}
    if len(values) != 1:
        raise ValueError('result mismatch: '+str(values))
    def time(samples):
        return median(r[0] for r in samples) if samples else None
    def emit(label,ms,prev,browser,gc,result):
        fields = [ms,prev,prev/ms if prev and ms else None,browser,
                  ms/browser if browser else None,gc]
        print(label,*['-' if v is None else f'{v:.3f}' for v in fields],result,sep='\t',flush=True)
    emit(name,time(current),time(old),time(ref),median(x[1] for x in current),values.pop())
    if name == 'rows':
        for key in json.loads(current[0][2]):
            if key != 'nodes':
                def phase(samples):
                    return median(json.loads(x[2])[key] for x in samples) if samples else None
                emit('rows.'+key,phase(current),phase(old),phase(ref),None,'-')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('-n',type=int,default=5)
    parser.add_argument('--no-build',action='store_true')
    parser.add_argument('--no-chrome',action='store_true')
    parser.add_argument('--baseline',type=Path)
    parser.add_argument('names',nargs='*')
    args = parser.parse_args()
    if args.n < 1:
        parser.error('need at least one sample')
    if not args.no_build:
        binary.parent.mkdir(exist_ok=True)
        subprocess.run(['blood','build','jsdom.main','-o',binary],cwd=repo,check=True,timeout=300,stdout=sys.stderr)
    print('case\tblood_ms\told_ms\tspeedup\tchrome_ms\tb/c\tgc_ms\tresult')
    failed = False
    todo = set(args.names)
    with tempfile.TemporaryDirectory() as tmp:
        for name,setup,src in programs():
            if args.names and name not in todo:
                continue
            todo.discard(name)
            try:
                compare(args,Path(tmp),name,setup,src)
            except (subprocess.SubprocessError,ValueError,KeyError) as err:
                failed = True
                print(name,'FAIL',str(err)[:300].replace('\n',' '),sep='\t',flush=True)
    if todo:
        parser.error('unknown: '+','.join(sorted(todo)))
    return int(failed)


if __name__ == '__main__':
    raise SystemExit(main())
