"""Aggregate perf script -F pid,comm,ip,sym,dso for one CLI render per process.
Use cpu-clock:u --call-graph fp. No stacks or recording data are written.
"""
from collections import Counter, defaultdict
import re
from statistics import median
import sys

gc = ('engine_js.Runtime.collect', 'engine_js.Runtime.collect_young', 'engine_js.collection',
      'engine_js.mark_older', 'engine_js.mark_roots', 'engine_js.drain_marks',
      'engine_js.mark_ephemerons', 'engine_js.sweep')
groups = [
    ('engine_js.parse.', 'parser'), ('engine_js.', 'JS'),
    (('css_css.', 'engine_web.styles_changed', 'engine_web.Host.ensure_style',
      'engine_web.push_sheet', 'engine_web.styles_before'), 'css'),
    (('layout_layout.', 'engine_web.Host.ensure_layout'), 'layout'),
    ('engine_web.Host.close', 'close'),
    ('fonts_fonts.', 'fonts'), ('dom_dom.', 'dom'),
    ('engine_web.', 'web'), ('html_html.', 'html'),
    (('paint_paint.', 'raster_raster.'), 'paint'),
    (('image_image.', 'avif_avif.'), 'image'),
    (('netio_net.', 'net_net.'), 'network'), ('app_app.', 'app')
]


def sample(symbols, counts, nested, hot):
    # First engine frame attributes allocator/stdlib time to its caller.
    # Include synchronous style/layout even when triggered from a DOM getter.
    owner = 'unknown'
    for s in symbols:
        for prefix, label in groups:
            if s.startswith(prefix):
                owner = label
                break
        if owner != 'unknown':
            break
    # Attribute helper routines (including host roots) under a collection
    # to the collector. Keep the leaf as the optimization lead.
    if any(f in gc for f in symbols):
        owner = 'gc'
    if owner != 'unknown':
        hot[owner][s] += 1
        hot['all'][s] += 1
    counts[owner] += 1
    if 'engine_web.dispatch' in symbols:
        nested[owner] += 1
        if 'engine_web.Host.ensure_style' in symbols:
            hot['task split']['forced style'] += 1
        elif 'engine_web.Host.ensure_layout' in symbols:
            hot['task split']['forced layout'] += 1
        else:
            hot['task split'][owner] += 1
    # Inclusive contexts (may overlap). Keep these out of the exclusive totals.
    if 'engine_js.Runtime.run_jobs' in symbols:
        hot['jobs'][owner] += 1
    if 'engine_web.timer_call' in symbols:
        hot['timers'][owner] += 1
    if 'engine_web.Host.ensure_style' in symbols and 'engine_web.dispatch' in symbols:
        hot['forced style'][owner] += 1
    elif 'engine_web.Host.ensure_layout' in symbols and 'engine_web.dispatch' in symbols:
        hot['forced layout'][owner] += 1


def report(runs):
    # Rank by the median count, not the fastest or slowest profile.
    for title, part in [('functions', 'all'), ('tasks', 'task split')]:
        rows = [hot[part] for _, _, hot in runs]
        names = set().union(*rows)
        leaders = sorted(names, key=lambda k: (-median(row[k] for row in rows), k))
        print(title, 'median samples, A/A spread')
        for k in leaders[:10]:
            values = [row[k] for row in rows]
            print(k, median(values), max(values) - min(values))


def read(stream, aggregate):
    stats = defaultdict(lambda: (Counter(), Counter(), defaultdict(Counter)))
    stack = []
    pid = None
    for line in stream:
        if not line.startswith('\t'):
            if pid:
                sample(stack, *stats[0 if aggregate else pid])
            head = line.split()
            pid = head[1] if len(head) == 2 and head[0] == sys.argv[1] else None
            stack = []
        elif pid:
            m = re.search(r' blood\$([^$ ]+)\$', line)
            if m:
                stack.append(m[1])
    if pid:
        sample(stack, *stats[0 if aggregate else pid])
    if not stats:
        raise SystemExit('No samples for this executable')
    return list(stats.values())


def main():
    if '--repeat' in sys.argv:
        import gzip
        profiles = sys.argv[sys.argv.index('--repeat') + 1:]
        if len(profiles) < 3:
            raise SystemExit('Pass three gzipped perf script outputs after --repeat')
        runs = []
        for filename in profiles:
            with gzip.open(filename, 'rt') as stream:
                runs.extend(read(stream, True))
        report(runs)
        return
    aggregate = '--aggregate' in sys.argv
    for counts, nested, hot in read(sys.stdin, aggregate):
        print('samples', sum(counts.values()), 'inside task', sum(nested.values()))
        for owner, n in counts.most_common():
            print(owner, n, nested[owner], hot[owner].most_common(20 if aggregate else 4))
        if aggregate:
            print('top ten', hot['all'].most_common(10))
            for name in ['task split', 'jobs', 'timers', 'forced style', 'forced layout']:
                print('inclusive', name, sum(hot[name].values()), hot[name].most_common())


if __name__ == '__main__':
    main()
