"""Run via parse.sh. Test262 parse-phase negatives must fail, even resolution
and runtime negatives must parse. Shards are zero-based over sorted files.
The native executable consumes binary records so embedded NUL, BOM, CR and
malformed UTF-8 reach the parser unchanged. No source under test is executed.
"""
import argparse
import collections
from pathlib import Path
import random
import re
import statistics
import struct
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'out/jsparse'
PIN = '3bdf15a6e251c469fea90cc613486b84272785a7'
SUITE = OUT / ('test262-' + PIN) / 'test/language'
FIXTURES = [
    'react/umd/react.production.min.js', 'vue/dist/vue.global.prod.js',
    'jquery/dist/jquery.min.js', 'lodash/lodash.min.js',
    'three/build/three.module.min.js', 'd3/dist/d3.min.js',
    'typescript/lib/typescript.js',
]


def run(records, command='parse'):
    with tempfile.NamedTemporaryFile(dir=OUT) as f:
        for mode, data in records:
            f.write(struct.pack('<BI', mode, len(data)))
            f.write(data)
        f.flush()
        result = subprocess.run([OUT/'parse', command, f.name], stdout=subprocess.PIPE, timeout=100)
        rows = result.stdout.split(b'\n')[:-1]
        if result.returncode or (command != 'dump' and len(rows) != len(records)):
            if len(rows) < len(records):
                mode, data = records[len(rows)]
                (OUT/'crash.bin').write_bytes(struct.pack('<BI', mode, len(data)) + data)
            raise RuntimeError(f'Native driver exited {result.returncode} after {len(rows)} inputs; see crash.bin')
        return [r.decode(errors='replace') for r in rows]


def language(shard, suite):
    if suite == SUITE and not suite.exists():
        archive = OUT / 'test262.tar.gz'
        subprocess.run(['curl', '-fsSL', '--retry', '2', '-o', archive,
                        'https://codeload.github.com/tc39/test262/tar.gz/' + PIN], timeout=120, check=True)
        subprocess.run(['tar', 'xzf', archive, '-C', OUT, '--wildcards',
                        '*/test/language/*'], timeout=120, check=True)
    i, n = map(int, shard.split('/'))
    assert 0 <= i < n and suite.is_dir()
    records, expected = [], []
    for path in sorted(suite.rglob('*.js'))[i::n]:
        if path.name.endswith('_FIXTURE.js'):
            continue
        data = path.read_bytes()
        meta = re.search(rb'/\*---(.*?)---\*/', data, re.S)
        if not meta:
            raise ValueError(f'No frontmatter: {path}')
        header = meta[1]
        flags = re.search(rb'^flags:\s*\[([^\]]*)\]', header, re.M)
        flags = set(re.findall(rb'\w+', flags[1])) if flags else set()
        negative = bool(re.search(rb'^\s+phase:\s*(?:parse|early)\b', header, re.M))
        modes = ([2] if b'module' in flags else [1] if b'onlyStrict' in flags
                 else [0] if flags & {b'noStrict', b'raw'} else [0, 1])
        for mode in modes:
            records.append((mode, data))
            expected.append((path.relative_to(suite), mode, negative))
    answers = run(records)
    counts, failed = collections.Counter(), collections.Counter()
    with (OUT / ('failures-' + str(i) + '-' + str(n))).open('w') as f:
        for (file, mode, neg), row in zip(expected, answers):
            which = 'negative' if neg else 'positive'
            counts[which] += 1
            if row.startswith('error ') != neg:
                failed[which] += 1
                print(file, ('sloppy', 'strict', 'module')[mode], row, file=f)
    for k in sorted(counts):
        print(f'{k}: {counts[k]-failed[k]}/{counts[k]} ({100*(1-failed[k]/counts[k]):.3f}%)')
    print(f'{sum(failed.values())} failures / {len(records)} variants, shard {shard}')
    return bool(failed)


def bundles(dump):
    bad = 0
    total_time = total_size = 0
    for name in FIXTURES:
        file = OUT / 'node_modules' / name
        data = file.read_bytes()
        mode = 2 if '.module.' in name else 0
        record = [(mode, data)]
        # Five independent samples of at least 8 MB, including tree construction,
        # resolution and input copying, excluding driver start and file I/O.
        rows = run(record * 5, 'bench')
        row = rows[0]
        if not row.startswith('ok '):
            print(name, row)
            bad += 1
            continue
        nodes, ns, iters = map(int, row.split()[1:])
        ns = statistics.median(int(x.split()[2]) for x in rows)
        if name != 'typescript/lib/typescript.js':
            total_time += ns / iters
            total_size += len(data)
        print(f'{name}: {len(data)} bytes, {nodes//iters} nodes, {len(data)*iters*1000/ns:.2f} MB/s', flush=True)
        if dump:
            target = OUT / (name.split('/')[0] + '.tree')
            target.write_text('\n'.join(run(record, 'dump')))
            subprocess.run(['node', Path(__file__).with_suffix('.cjs'), file, target,
                            'module' if mode else 'script'], check=True, timeout=90)
    if total_time:
        print(f'Minified corpus (one copy each): {total_size*1000/total_time:.2f} MB/s')
    return bad


def fuzz(count):
    rng = random.Random(262)
    words = b'x 1 / g ( ) [ ] { } let a yield await const async function var class extends => this . #x new if ++ /x/ ? : = += ??. ... , ; " `'.split()
    seeds = [b'async (a=1,...r)=>a', b'class A extends B { #x; get x(){ return this.#x } }',
             b'for(let {x} of y) x++;', b'({[x]:y,...r}=a)', b'function f(x=()=>1){var x;return x}']
    records = [(0, a*5000 + b'x' + b*5000) for a,b in
               [(b'(', b')'), (b'{', b'}'), (b'[', b']'), (b'!', b''), (b'new ', b''),
                (b'function f(){', b'}'), (b'if(x)', b''), (b'1**', b''), (b'1+', b''),
                (b'1||1&&1|1^1&1==1<1<<1+1*1**(', b')'),
                (b'f(', b')'), (b'a=>', b''), (b'`${', b'}`')]]
    for i in range(count):
        if i % 3 == 0:
            s = rng.randbytes(rng.randrange(200))
        elif i % 3 == 1:
            s = b' '.join(rng.choices(words, k=rng.randrange(1, 50)))
        else:
            s = rng.choice(seeds)
            j = rng.randrange(len(s))
            s = s[:j] + rng.choice(words) + s[j+rng.randrange(5):]
        records.append((rng.randrange(3), s))
    run(records)
    print(f'{len(records)} fuzz cases without trap')
    return 0


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--shard', default='0/1')
    parser.add_argument('--suite', type=Path, default=SUITE)
    parser.add_argument('--bundles', action='store_true', help='run parse-fixtures.sh first')
    parser.add_argument('--dump', action='store_true', help='also dump and compare with Acorn')
    parser.add_argument('--fuzz', type=int)
    args = parser.parse_args()
    raise SystemExit(bundles(args.dump) if args.bundles else fuzz(args.fuzz)
                     if args.fuzz else language(args.shard, args.suite))
