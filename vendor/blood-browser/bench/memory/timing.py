"""Summarize paired alternating generated trials. Never silently omit a miss."""
import sys
from statistics import median
from compare import read, same_pages, side, value


def distribution(xs):
    a = sorted(xs)
    tail = len(a) // 10
    return f'{a[tail]:.3f}/{median(a):.3f}/{a[-1-tail]:.3f}'


def summarize(rows, a, b, mode):
    mismatches = sum(value(a[k][mode], mode) is None or value(a[k][mode], mode) != value(b[k][mode], mode)
                     for keys in rows.values() for k in keys)
    print(mode, 'pages', len(rows), 'repetitions', sorted({len(keys) for keys in rows.values()}),
          'mismatched or failed trials', mismatches)
    if mismatches:
        return False
    for field, scale, unit in [('us', 1000, 'CPU ms'), ('ms', 1, 'wall ms'), ('peak', 2**20, 'MiB')]:
        def measurements(data, keys):
            return [data[k][mode][field] / scale for k in keys]
        x = [median(measurements(a, keys)) for keys in rows.values()]
        y = [median(measurements(b, keys)) for keys in rows.values()]
        print(f'  {unit} sum of medians: {sum(x):.2f} -> {sum(y):.2f}; ratio {sum(y)/sum(x):.3f};',
              'page ratios p10/50/90:', distribution([j/i for i, j in zip(x, y)]))
    return True


def main():
    data = read(sys.argv[1])
    a, b = side(data, 'base'), side(data, 'next')
    same_pages(a, b)
    modes = sorted(set(next(iter(a.values()))) - {'side', 'input', 'width', 'height', 'id', 'rep'})
    ok = True
    for huge in (False, True):
        group = {}
        for k in a:
            if k[0].startswith('gen/huge/') == huge:
                group.setdefault(k[0], []).append(k)
        if not group:
            continue
        print('huge' if huge else 'ordinary')
        for mode in modes:
            ok &= summarize(group, a, b, mode)
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
