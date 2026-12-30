"""Feed hostile documents to the real Pdf worker job. Run from repo root:
timeout 180 python3 -B pkg/print/robust.py /tmp/bb 500
"""
from collections import Counter
from pathlib import Path
import random
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tests/robust'))
from cases import generate, tweak
from worker import Pool


def check(binary, count):
    pool = Pool(binary, 32)
    outcomes = Counter()
    try:
        for i in range(count):
            kind = ('pdf', 'html', 'css', 'svg', 'pdf', 'woff', 'jpg', 'png', 'ttf', 'pdf')[i % 10]
            job = generate(kind, i)['job']
            job.update(what='Pdf', print_background=True, scripts=False, header_footer=i % 2 == 0)
            if job.get('html') is not None:
                r = random.Random(i)
                rule = r.choice(['size: A4 landscape', 'margin:1pt', 'size: 50px 90px; margin:0', 'size:99999in'])
                job['html'] = '<style>@page{' + tweak(r, rule) + '}</style>' + job['html']
            result = pool.run(job)
            outcomes[result.get('bug', result.get('status'))] += 1
            if 'bug' in result:
                print(i, kind, result, flush=True)
    finally:
        pool.close()
    print(outcomes)
    return int(bool(set(outcomes) - {'None', 'BadJob'}))


if __name__ == '__main__':
    sys.exit(check(sys.argv[1], int(sys.argv[2]) if len(sys.argv)>2 else 500))
