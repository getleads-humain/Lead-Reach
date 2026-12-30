"""Local platform smoke tests at the revision pinned in tests/lab/wpt.json.

Use WPT's actual testharness and completion statuses. No testdriver, external network, or generated worker variants. A file without a
successful nonempty completion report cannot pass. All failures are retained.
"""
import argparse
from html import escape
from contextlib import ExitStack
import os
import sys
import urllib.request
import concurrent.futures
import json
from pathlib import Path
import re
import subprocess
import tempfile
from urllib.parse import urljoin, urlsplit

AREAS = """html/webappapis html/browsers/history webstorage WebCryptoAPI
workers webmessaging IndexedDB hr-time user-timing performance-timeline console""".split()
PIN = json.loads((Path(__file__).parents[1] / 'lab/wpt.json').read_text())['commit']
REPORTER = """
;setup({output:false});
add_completion_callback(function(tests, status) {
  window.__bbDone = [status.status, tests.map(function(t) { return [t.status,t.message] })];
});
"""
EXTERNAL = re.compile(r'<script\b[^>]*?\bsrc\s*=\s*["\']?([^\s"\'>]+)[^>]*>\s*</script\s*>', re.I)


def fixture(root, path, harness, server=None, external=False):
    key = '/' + path.relative_to(root).as_posix()
    if not server and '.sub.' in key:
        return
    if any(x in key for x in ('/resources/', '/support/', '-manual', '-crash', '/support-files/')):
        return
    if not key.endswith(('.html', '.window.js', '.any.js')):
        return
    text = path.read_text(errors='replace')
    if 'testdriver' in text or 'test_driver.' in text:
        return

    def source(url):
        if server and '.sub.' in url.path:
            with urllib.request.urlopen(server + url.path, timeout=5) as r:
                return r.read().decode("utf-8-sig")
        return (root / url.path.lstrip('/')).read_text(errors='replace')

    def script(src):
        url = urlsplit(urljoin(key, src))
        if url.scheme or url.netloc:
            raise ValueError()
        if external:
            if url.path == '/resources/testharnessreport.js':
                return ''
            tag = '<script src="' + escape(url.geturl(), quote=True) + '"></script>'
            if url.path == '/resources/testharness.js':
                tag += '<script>' + REPORTER + '</script>'
            return tag
        if url.path == '/resources/testharness.js':
            body = harness + '\n' + REPORTER
        elif url.path == '/resources/testharnessreport.js':
            body = ''
        else:
            local = (root / url.path.lstrip('/')).resolve()
            if not local.is_relative_to(root) or not local.is_file():
                raise ValueError()
            body = source(url)
        return '<script>' + body.replace('</script', '<\\/script') + '</script>'

    try:
        if key.endswith('.js'):
            g = re.search(r'META:\s*global=([^\n]+)', text)
            if g and 'window' not in g[1]:
                return
            deps = re.findall(r'META:\s*script=([^\s]+)', text)
            return ('<!doctype html><meta charset=utf-8><title>Test</title><body><div id=log></div>' +
                    script('/resources/testharness.js') +
                    ''.join(script(src) for src in deps) + script(key))
        if '/resources/testharness.js' not in text or 'type="module"' in text:
            return
        if server and '.sub.' in key:
            text = source(urlsplit(key))
        html = EXTERNAL.sub(lambda m: script(m[1]), text)
        if REPORTER in html:
            return html
    except (ValueError, OSError):
        return


def batch(args, items):
    results = {}
    with tempfile.TemporaryDirectory() as work:
        base = Path(work)
        rows = []
        for i, (name, html) in enumerate(items):
            path = base / f'{i}.html'
            path.write_text(html)
            url = ''
            if args.online:
                scheme = 'https' if '.https.' in name else 'http'
                url = f'\t{scheme}://localhost:{args.ports[scheme][0]}/{name}'
                if args.navigate and name.split('?')[0].endswith('.html'):
                    url += '\tnavigate'
            rows.append(f'{name}\t{path}{url}\n')
        while len(results) < len(rows):
            manifest = base / 'manifest'
            manifest.write_text(''.join(rows[len(results):]))
            try:
                command = [args.exe, manifest, str(args.wait_ms)]
                if args.wpt_js and name.split('?')[0].endswith('.js'):
                    # One variant per process. A long timeout is only granted
                    # when the upstream fixture explicitly requests it.
                    command.append('long' if '<meta name=timeout content=long>' in html else 'normal')
                run = subprocess.run(command,
                                     env=args.env, capture_output=True, timeout=90)
                output, err = run.stdout, run.stderr.decode(errors='replace')[-500:]
            except subprocess.TimeoutExpired as e:
                output, err = e.stdout or b'', 'timeout'
            for line in output.splitlines():
                try:
                    ns, status = line.split(b'\t', 1)
                    report = json.loads(status)
                    try:
                        report = json.loads(report)
                    except ValueError:
                        pass
                    results[items[len(results)][0]] = dict(ns=int(ns), report=report)
                except (IndexError, ValueError):
                    break
            if len(results) < len(rows):
                results[items[len(results)][0]] = dict(error=err or 'probe failure')
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('wpt', type=Path)
    parser.add_argument('exe', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--jobs', type=int, default=5)
    parser.add_argument('--online', action='store_true', help='use local wptserve, not the public internet')
    parser.add_argument('--only', default='', help='regular expression on relative paths')
    parser.add_argument('--navigate', action='store_true', help='load HTML documents including response headers from wptserve')
    parser.add_argument('--serve-scripts', action='store_true', help='also send harness and static dependencies through net')
    parser.add_argument('--wait-ms', type=int)
    parser.add_argument('--wpt-js', action='store_true',
                        help='separate run: expand META query variants and apply WPT timeouts to generated JS pages')
    args = parser.parse_args()
    if args.navigate:
        args.serve_scripts = True
    if args.serve_scripts and not args.online:
        parser.error('--serve-scripts needs --online')
    args.env = os.environ.copy()
    if args.wait_ms is None:
        args.wait_ms = 1500 if args.online else 250
    if not 0 < args.wait_ms <= 6000:
        parser.error('wait must be 1..6000 ms')
    root = args.wpt.resolve()
    rev = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=root, text=True).strip()
    if rev != PIN:
        parser.error('expected WPT at ' + PIN)
    args.out.mkdir(exist_ok=True, parents=True)
    harness = (root / 'resources/testharness.js').read_text()
    unit = 'variants' if args.wpt_js else 'files'
    print(f'area eligible completed passing-{unit} passing-subtests completed-subtests')
    with ExitStack() as stack:
        server = None
        if args.online:
            if subprocess.check_output(['git', 'status', '--porcelain'], cwd=root, timeout=30):
                parser.error('expected a clean, trusted WPT checkout')
            sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'fetchapi'))
            from wpt import servers
            tmp = Path(stack.enter_context(tempfile.TemporaryDirectory()))
            def report(request, response):
                response.headers.set(b'Content-Type', b'application/javascript')
                response.content = REPORTER.encode()
            handlers = {'/resources/testharnessreport.js': report} if args.navigate else {}
            args.ports = servers(root, tmp, stack, get_handlers=handlers)
            args.env['WEBPROBE_CA'] = str(tmp / 'ca.pem')
            server = f'http://localhost:{args.ports["http"][0]}'
        pool = stack.enter_context(concurrent.futures.ThreadPoolExecutor(args.jobs))
        for area in AREAS:
            rows = []
            for path in sorted((root / area).rglob('*')):
                if not re.search(args.only, path.relative_to(root).as_posix()):
                    continue
                if path.is_file() and (html := fixture(root, path, harness, server, args.serve_scripts)):
                    name = path.relative_to(root).as_posix()
                    variants = ['']
                    if args.wpt_js and name.endswith('.js'):
                        text = path.read_text(errors='replace')
                        variants = re.findall(r'(?m)^//\s*META:\s*variant=([?#]\S*)', text) or ['']
                        if re.search(r'(?m)^//\s*META:\s*timeout=long\s*$', text):
                            html = html.replace('<title>Test</title>', '<meta name=timeout content=long><title>Test</title>', 1)
                    rows.extend((name+variant, html) for variant in variants)
            if not rows:
                continue
            results = {}
            size = 1 if args.wpt_js else 8
            for part in pool.map(lambda x: batch(args, x), [rows[i:i+size] for i in range(0, len(rows), size)]):
                results.update(part)
            good = total = passing = complete = 0
            for row in results.values():
                report = row.get('report')
                if isinstance(report, list) and len(report) == 2 and report[0] == 0 and report[1]:
                    complete += 1
                    passing += all(t[0] == 0 for t in report[1])
                    good += sum(t[0] == 0 for t in report[1])
                    total += len(report[1])
            (args.out / (area.replace('/', '_') + '.json')).write_text(json.dumps(results, indent=1))
            print(area, len(results), complete, passing, good, total, flush=True)


if __name__ == '__main__':
    main()
