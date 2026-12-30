"""Host smoke test: execute actual script writes and force layout, offline."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile

with tempfile.TemporaryDirectory() as tmp:
    path = Path(tmp)/'edits.html'
    path.write_text('<!doctype html><style>body{margin:0} #a{display:block;width:180px}</style>'
                    '<div id=a>Measuring text across a line break and a new width.</div>' +
                    '<p>Unchanged paragraph with text</p>'*1000)
    script = """(() => {
        let a = document.getElementById('a'), result = [];
        for (let i=0;i<30;i++) {
          a.style.paddingLeft = (3+i)+'px';
          let width = a.offsetWidth;
          a.style.backgroundColor = i%2 ? 'red' : 'blue';
          result.push([width,a.getBoundingClientRect().width,a.offsetHeight]);
        }
        return result;
    })()"""
    previous = None
    for exe in sys.argv[1:]:
        data = json.loads(subprocess.check_output([exe,'eval','--timings','--script',script,path.as_uri()],
                                                  timeout=60))
        result = data.get('data',data.get('result',data.get('text')))
        if isinstance(result,str):
            result = json.loads(result)
        if previous is not None:
            assert previous == result
        assert result and len(result) == 30
        for i,(width,rect,h) in enumerate(result):
            assert width == rect == 183+i and h > 0
        previous = result
        print(exe, data['timings'])
