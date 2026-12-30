"""Generate offline tests of retained compilation state, with visible checksums."""
from pathlib import Path
import sys


def make(index, rows=320):
    # Repeated strings should share atoms. Each script has a fresh literal,
    # its own locals, and an escaped closure that still works after GC.
    body = ''.join(f'v += {i%19} + {i%23};\n' for i in range(rows))
    return f'''<script>
    (()=>{{
      let v={index};
      {body}
      callbacks.push(function retained() {{ return v + "text-{index}".length; }});
      total += callbacks.at(-1)();
    }})();
    </script>'''


def page(chunks):
    return '''<!doctype html><meta charset=utf-8><title>Scripts</title>
    <body><p>waiting</p><script>var callbacks=[], total=0;</script>''' + ''.join(chunks) + '''
    <script>
      let again=0; for(let f of callbacks) again+=f();
      document.querySelector('p').textContent = [total,again,callbacks.length].join(':');
    </script>'''


if __name__ == '__main__':
    dest = Path(sys.argv[1])
    dest.mkdir(exist_ok=True, parents=True)
    (dest/'compiled.html').write_text(page(make(i) for i in range(320)))
    (dest/'lazy.html').write_text(page(make(i).replace('let v=', 'function unused(){return 42} let v=') for i in range(320)))
    (dest/'strings.html').write_text(page(make(i,1).replace('let v=', 'let o={' + ','.join(f'key{k}:"value{k}"' for k in range(512)) + '};let v=') for i in range(128)))
    # A linked script can fail before its first instruction (global
    # lexical redeclaration). The competing binding must remain unmodified.
    (dest/'rejected.html').write_text(page(['<script>let guard=7;</script>'] +
        [make(i).replace('<script>', '<script>let guard=0;') for i in range(320)] +
        ['<script>total=guard;</script>']))
    # Exercise multiple word regions and verify holes, stored values and
    # length. No giant literal and no disk reads from the test script.
    (dest/'dense.html').write_text(page(['''<script>
        let cells=[];
        for (let i=0;i<2000000;i+=2) cells[i]=i;
        total=[cells.length, cells[65536],cells[1999998], 65537 in cells].join("/");
        </script>''']))
