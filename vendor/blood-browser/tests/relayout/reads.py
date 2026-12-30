"""Public microbenchmarks. Same geometry, alternated release binaries."""
import json
from pathlib import Path
from statistics import median
import subprocess
import sys
import tempfile

binaries = sys.argv[1:]
if len(binaries) != 2:
    raise SystemExit('reads.py BASE CANDIDATE')
with tempfile.TemporaryDirectory() as tmp:
    path = Path(tmp)/'reads.html'
    for mode in ('fragments','viewport','style','hidden','offset','parent','batch'):
        if mode == 'fragments':
            markup = '<main style="width:700px">' + '<span>some words </span>'*3000 + '</main>'
            source = """(() => {
              const result=[];
              for (const n of document.querySelectorAll('span')) {
                const b=n.getBoundingClientRect();
                result.push([n.offsetTop,b.x,b.y,b.width]);
              }
              return result;
            })()"""
        else:
            markup = '<div id=x>probe</div><div hidden><p id=y>hidden</p></div>' + '<p>more words to break</p>'*1500
            if mode=='batch':
                markup='<main id=x>before<div id=y>words</div>after</main>'+ '<p>more words to break</p>'*1500
            read = {
                'viewport': 'document.documentElement.clientWidth',
                'style': 'getComputedStyle(x).width',
                'hidden': 'y.offsetHeight',
                'offset': 'x.offsetWidth',
                'parent': 'x.offsetParent === document.body',
                'batch': 'y.getBoundingClientRect().width'
            }[mode]
            change = ("x.style.color=i%2?'red':'blue'; y.style.opacity=(i%2)?'1':'0.5'" if mode=='batch'
                      else "x.style.width=(100+i)+'px'")
            source = """(() => {
              const result=[],x=document.getElementById('x'),y=document.getElementById('y');
              for(let i=0;i<40;i++) {
                %s;
                result.push(%s);
              }
              result.push(x.offsetWidth);
              return result;
            })()""" % (change,read)
        path.write_text('<!doctype html><meta charset=utf-8>'+markup)
        times = {b: [] for b in binaries}
        first = None
        for _ in range(5):
            for b in binaries:
                out = json.loads(subprocess.check_output([b,'eval','--timings','--wait-until','load',
                                     '--script',source,path.as_uri()],timeout=60))
                rows = out['data']
                if isinstance(rows,str):
                    rows = json.loads(rows)
                assert len(rows)==(3000 if mode=='fragments' else 41)
                if mode not in ('fragments','batch'):
                    assert rows[-1]==139
                if first is None:
                    first = rows
                assert rows==first
                times[b].append(out['timings']['script']/1000)
            binaries.reverse()
        for b,v in times.items():
            print(mode,b,'script ms',median(v),'range',min(v),max(v),flush=True)
