"""Steady-state classic kernels, separate from run.py's cold one-shot eval."""
import argparse
import json
from pathlib import Path
from statistics import median
import subprocess
import run


def timed(exe, src):
    if exe == 'node':
        # performance is the same monotonic clock interface in both hosts.
        cmd = ['node', '--jitless', '-e', src + '\nconsole.log(JSON.stringify(result))']
        return json.loads(subprocess.check_output(cmd, timeout=30, stderr=subprocess.PIPE))
    cmd = [exe, 'eval', '--html', '<script>'+src+'</script>', '--wait-until', 'load',
           '--script', 'result', '--json']
    row = json.loads(subprocess.check_output(cmd, timeout=30, stderr=subprocess.PIPE))
    if row.get('notes'):
        raise ValueError(row['notes'])
    return row['data']


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base', type=Path)
    parser.add_argument('candidate', type=Path)
    parser.add_argument('-n', type=int, default=9)
    parser.add_argument('--loops', type=int, default=16)
    args = parser.parse_args()
    run.fetch(False)
    for name, fn in [('richards', 'runRichards'), ('deltablue', 'deltaBlue')]:
        src = ('function BenchmarkSuite(){} function Benchmark(){} function alert(msg){throw Error(msg)}\n'
               + run.fixture(name).read_text() + f'''
{fn}();
var startTime=performance.now();
for(var iteration=0;iteration<{args.loops};iteration++) {fn}();
var result=[performance.now()-startTime,iteration];
''')
        samples = [[], [], []]
        for i in range(args.n):
            for j in [i % 2, 1-i % 2, 2]:
                ms, count = timed([args.base, args.candidate, 'node'][j], src)
                if count != args.loops or ms <= 0:
                    raise ValueError('incomplete run')
                samples[j].append(ms/count)
        old, new, ref = map(median, samples)
        print(f'{name} ms: {old:.3f} -> {new:.3f}, A/A spread {max(samples[0])-min(samples[0]):.3f}, '
              f'jitless {ref:.3f}, ratio {new/ref:.2f}x, paired wins '
              f'{sum(b<a for a,b in zip(*samples[:2]))}/{args.n}')


if __name__ == '__main__':
    main()
