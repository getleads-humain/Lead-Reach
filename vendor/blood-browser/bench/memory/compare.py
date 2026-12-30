"""Summarize rank.mjs JSONL. Per-page output is restricted to generated IDs."""
import argparse
import json
from pathlib import Path
from statistics import median


def read(path):
    data = {}
    for raw in Path(path).read_text().splitlines():
        item = json.loads(raw)
        key = (item['id'], item['rep'], item['side'])
        if key in data or not item['id'].startswith('gen/'):
            raise ValueError('duplicate or non-generated ID')
        data[key] = item
    if not data:
        raise ValueError('empty run')
    return data


def side(data, label):
    return {k[:2]:v for k,v in data.items() if k[2] == label}


def ident(r):
    return r['input'], r['width'], r['height']


def same_pages(x, y):
    if x.keys() != y.keys() or any(ident(r) != ident(y[k]) for k,r in x.items()):
        raise ValueError('different inputs or incomplete run')


def value(r, mode):
    if r['exit'] != 0:
        return None
    if mode == 'probe':
        return r['sample']['digest']
    if mode == 'shell':
        return None
    return r['hash']


def stats(rows):
    by_mem = sorted(r['peak'] for r in rows)
    return 'peak MiB median {:.2f} p90 {:.2f} max {:.2f}; median CPU {:.2f} ms'.format(
        median(by_mem)/2**20, by_mem[int(.9*(len(rows)-1))]/2**20, by_mem[-1]/2**20,
        median(r['us'] for r in rows)/1000)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('before')
    parser.add_argument('after', nargs='?')
    parser.add_argument('--shell')
    parser.add_argument('--stages')
    parser.add_argument('--top', type=int, default=10)
    args = parser.parse_args()
    data = read(args.before)
    base = side(data,'base')
    after = side(read(args.after),'base') if args.after else side(data,'next')
    if after:
        same_pages(base, after)
    modes = sorted(set(next(iter(base.values()))) - {'side','input','width','height','id','rep'})
    misses = set()
    for mode in modes:
        xs = [p[mode] for p in base.values()]
        good = [p for p in xs if p['exit'] == 0]
        print(mode, 'before', len(good), '/', len(base), stats(good) if good else '')
        if not after:
            continue
        ys = [p[mode] for p in after.values()]
        good = [p for p in ys if p['exit'] == 0]
        print(mode, 'after ', len(good), '/', len(after), stats(good) if good else '')
        if mode == 'shell':
            continue
        bad = [k for k in base if value(base[k][mode],mode) is None or value(base[k][mode],mode) != value(after[k][mode],mode)]
        misses.update(bad)
        print('  matched',len(base)-len(bad),'/',len(base), 'misses:', [k[0] for k in bad[:20]])
    rows = after or base
    if 'screenshot' in modes:
        ref = side(read(args.shell),'base') if args.shell else None
        sample = side(read(args.stages),'base') if args.stages else None
        if ref:
            same_pages(rows,ref)
            ratios = [ref[k]['shell']['peak']/v['screenshot']['peak'] for k,v in rows.items()
                      if not ref[k]['shell']['exit'] and not v['screenshot']['exit'] and v['screenshot']['peak']]
            if ratios:
                print('shell / browser: n',len(ratios),'median',round(median(ratios),2),'below 3',sum(x<3 for x in ratios),'below 1',sum(x<1 for x in ratios))
        if sample:
            same_pages(rows,sample)
        stages = ['start','parse','style','layout','paint','encode','hwm']
        arrays = ['dom','style_arrays','boxes','fragments','runs','bitmap','images','fonts','heap','shape_tables','syntax','source','code','net']
        print('MiB, sorted by final screenshot peak: before after shell',*(stages+arrays if sample else []))
        for k,r in sorted(rows.items(), key=lambda item:-item[1]['screenshot']['peak'])[:args.top]:
            peaks = [base[k]['screenshot']['peak'],r['screenshot']['peak'],ref[k]['shell']['peak'] if ref else 0]
            vals = [round(x/2**20,2) for x in peaks]
            if sample and not sample[k]['probe']['exit']:
                snap = sample[k]['probe']['sample']
                vals += [round(snap[x]/1024,2) for x in stages]
                vals += [round(snap[x]/2**20,2) for x in arrays]
            print(k[0], *vals)
    raise SystemExit(bool(misses))


if __name__ == '__main__':
    main()
