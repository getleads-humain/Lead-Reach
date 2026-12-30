"""Reproducible whole-script Map and Set timings, including fresh realm setup.
First: blood build jsprobe.main -o out/jsprobe
"""
from pathlib import Path
from statistics import median
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
TRIALS = 7
NODE = """
const vm = require('node:vm');
const source = require('node:fs').readFileSync(process.argv[1], 'utf8');
for (let i=0; i<Number(process.argv[2]); ++i) {
    const start = process.hrtime.bigint();
    const result = vm.runInNewContext(source);
    const elapsed = process.hrtime.bigint() - start;
    if (result !== 262144) throw new Error('bad count ' + result);
    console.log(String(elapsed));
}
"""


def bench(kind, key, insert, lookup):
    source = f"""(function() {{
        var m = new {kind}(), keys = [], hits = 0;
        for (var i = 0; i < 4096; i++) {{
            var k = {key};
            keys.push(k);
            m.{insert};
        }}
        for (var j = 0; j < 262144; j++) {{
            if (m.{lookup}(keys[j & 4095])) hits++;
        }}
        return hits;
    }})()"""
    with tempfile.TemporaryDirectory() as work:
        script = Path(work) / 'collection.js'
        script.write_text(source)
        manifest = Path(work) / 'cases'
        manifest.write_text(f'{script}\teval\t\t\tsync\n' * TRIALS)
        blood = subprocess.check_output([ROOT / 'out/jsprobe', manifest], text=True, timeout=30)
        timings = []
        for line in blood.splitlines():
            ns, result = line.split('\t', 1)
            if result != '"result: 262144"':
                raise ValueError(result)
            timings.append(int(ns))
        node = subprocess.check_output(['node', '-e', NODE, script, str(TRIALS)], text=True, timeout=30)
        reference = list(map(int, node.splitlines()))
        if len(timings) != TRIALS or len(reference) != TRIALS:
            raise ValueError('incomplete run')
        print(f'{kind:3} {key:7} {median(timings)/1e6:8.2f} {median(reference)/1e6:8.2f}')


if __name__ == '__main__':
    print('kind key     Blood ms  Node ms')
    for expr in ('i', '"k"+i'):
        bench('Map', expr, 'set(k,1)', 'get')
        bench('Set', expr, 'add(k)', 'has')
