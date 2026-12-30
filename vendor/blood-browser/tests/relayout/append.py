"""Alternate feature-matched CLI builds on DOM append / forced layout."""
from pathlib import Path
from statistics import median
import tempfile, json, subprocess, sys

with tempfile.TemporaryDirectory() as tmp:
    path = Path(tmp)/'append.html'
    for mode in ('block','table','edit'):
        table = mode == 'table'
        tag = 'tbody' if table else 'main'
        text = 'sample text across multiple words to wrap inside a paragraph'
        row = ('<tr><td>'+text+'</td><td>column</td></tr>' if table
               else '<div>'+text+'</div>')
        path.write_text('<!doctype html><style>main,table{width:205px}</style>'
                        + ('<table>' if table else '') + '<'+tag+' id=root>'
                        + row*1500 + '</'+tag+'>' + ('</table>' if table else ''))
        change = ("root.firstElementChild.style.paddingLeft = i+'px';" if mode == 'edit'
                  else 'root.insertAdjacentHTML("beforeend",'+json.dumps(row)+');')
        script = """(() => {
            const root = document.getElementById('root'), readings = [];
            for (let i=0;i<32;i++) {
              %s
              readings.push([root.offsetHeight,root.lastElementChild.offsetTop,
                             root.firstElementChild.offsetHeight,root.children.length]);
            }
            return readings;
        })()""" % change
        binaries = sys.argv[1:]
        values = {exe:[] for exe in binaries}
        first = None
        for i in range(5):
            for exe in binaries:
                out = json.loads(subprocess.check_output([exe,'eval','--timings','--wait-until','load',
                                     '--script',script,path.as_uri()],timeout=60))
                rows = out['data']
                if isinstance(rows,str):
                    rows = json.loads(rows)
                assert len(rows) == 32 and rows[-1][3] == (1500 if mode=='edit' else 1532)
                if first is None:
                    first = rows
                assert rows == first
                values[exe].append(out['timings']['layout']/1000)
            binaries.reverse()
        for exe,ms in values.items():
            print(mode,exe,'layout ms',median(ms),'range',min(ms),max(ms))
