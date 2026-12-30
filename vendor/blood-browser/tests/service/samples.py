"""Measure one owned worker until exit. No stack files, page arguments or perf.data."""
from collections import Counter
import json
import os
import re
import subprocess
import sys

# Closest engine frame owns library/allocator samples. Charge marking of
# DOM wrappers to the collector even if the leaf belongs to a binding.
domains = {
    'css_css.': 'style', 'layout_layout.': 'layout', 'engine_web.': 'bindings',
    'engine_js.': 'js', 'dom_dom.': 'dom', 'html_html.': 'html',
    'fonts_fonts.': 'fonts', 'netio_net.': 'net', 'net_net.': 'net',
    'app_app.': 'app', 'image_image.': 'image', 'paint_paint.': 'paint',
}
gc = ('engine_js.Runtime.collect', 'engine_js.collection', 'engine_js.mark_', 'engine_js.sweep',
      'engine_js.drain_marks')
counts = Counter()
hot = Counter()
contexts = Counter()
symbols = re.compile(r' blood\$([a-zA-Z0-9._]+)\$')


def sample(stack):
    leaf = ''
    owner = 'other'
    for name in stack:
        key = name.split('.', 1)[0]+'.'
        if key in domains:
            owner, leaf = domains[key], name
            break
    if any(s.startswith(gc) for s in stack):
        owner = 'gc'
        leaf = next(s for s in stack if s.startswith(gc))
    counts[owner] += 1
    if owner in ('bindings','dom','gc'):
        hot[leaf] += 1
    # Inclusive contexts; nested binding can synchronously force style.
    if 'engine_web.Host.ensure_style' in stack or 'engine_web.Host.ensure_layout' in stack:
        contexts['flush'] += 1
    if 'engine_web.timer_call' in stack:
        contexts['timer'] += 1
    if any(s.startswith(('engine_web.resize_step','engine_web.intersection_step','engine_web.notify_','engine_web.deliver_')) for s in stack):
        contexts['observer'] += 1
    if 'engine_js.Runtime.run_jobs' in stack:
        contexts['jobs'] += 1


def main():
    pid = int(sys.argv[1])
    if os.stat('/proc/'+str(pid)).st_uid != os.getuid():
        raise ValueError()
    tool = os.environ.get('PERF', 'perf')
    cmd = [tool,'record','--control','fd:0,2','--delay=-1','-N','-B','-q','-F','799',
           '-e','cpu-clock:u','--call-graph','fp','-p',str(pid),'-o','-']
    if os.getenv('PERF_SUDO') == '1':
        cmd[:0] = ['sudo','-n']
    with subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                          stderr=subprocess.PIPE) as record:
        record.stdin.write(b'enable\n')
        record.stdin.flush()
        if record.stderr.readline().strip() != b'ack':
            raise RuntimeError()
        print('ready', flush=True)
        with subprocess.Popen([tool,'script','-i','-','-F','pid,comm,ip,sym,dso'],
                              stdin=record.stdout, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                              text=True, errors='replace') as report:
            stack = None
            for line in report.stdout:
                if not line.startswith('\t'):
                    if stack is not None:
                        sample(stack)
                    header = line.split()
                    stack = [] if len(header)==2 and header[1]==str(pid) else None
                elif stack is not None:
                    m = symbols.search(line)
                    if m:
                        stack.append(m[1])
            if stack is not None:
                sample(stack)
            if report.wait() or record.wait() or not hot:
                raise RuntimeError()
    print(json.dumps(dict(counts=counts, hot=hot, contexts=contexts)))


if __name__ == '__main__':
    main()
