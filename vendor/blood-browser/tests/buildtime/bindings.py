"""Interleave HTML API property access on complete releases, offline.

bench/js runs a plain JS realm; these complementary workloads actually
exercise the HTML native dispatcher. Input is local HTML, not a recording.
"""
import argparse
import json
from pathlib import Path
import statistics
import subprocess

HTML = '<!doctype html><title>demo</title><form><input value=sample><select><option>seen<option>pending</select></form>'
CASES = {
    'document': 'document.title.length + (document.hidden ? 2 : 1) + (document.body === body ? 1 : 0)',
    'element': 'field.tabIndex + (field.hidden ? 1 : 2) + (field.isContentEditable ? 1 : 3)',
    'form': 'field.value.length + (field.form === form ? 1 : 2) + (field.checked ? 1 : 2)',
    'mixed': 'document.readyState.length + field.value.length + form.length + select.selectedIndex',
}


def run(exe, expr):
    js = f"""const body=document.body, field=document.querySelector('input'), form=document.querySelector('form'), select=document.querySelector('select');
    let t=0; for(let i=0;i<35000;i++) t+= {expr}; t"""
    result = json.loads(subprocess.check_output([exe.resolve(), 'eval', '--json', '--timings',
                                                '--html', HTML, '--script', js], timeout=10))
    return result['data'], result['timings']['script'] / 1e3


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('baseline', type=Path)
    parser.add_argument('candidate', type=Path)
    parser.add_argument('-n', type=int, default=43)
    args = parser.parse_args()
    if args.n < 2:
        parser.error('need at least two pairs')
    bins = (args.baseline, args.candidate)
    ratios = []
    print('case baseline_ms candidate_ms median_speedup')
    for name, expr in CASES.items():
        expected = run(bins[0], expr)[0]
        if not isinstance(expected, int) or expected <= 0:
            raise ValueError(f'{name}: invalid baseline')
        times = [[], []]
        for i in range(args.n):
            for j in (i % 2, 1 - i % 2):
                check, ms = run(bins[j], expr)
                if check != expected:
                    raise ValueError(f'{name}: checksum mismatch')
                times[j].append(ms)
        ratios.append(statistics.median(a/b for a, b in zip(*times)))
        print(name, *(round(statistics.median(t), 2) for t in times), round(ratios[-1], 4), flush=True)
    print('geomean median speedup', statistics.geometric_mean(ratios))


if __name__ == '__main__':
    main()
