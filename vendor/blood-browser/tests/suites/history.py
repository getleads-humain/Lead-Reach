"""Generate main-only history and the latest failure queue from suites/run JSON."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime
import hashlib
import json
from pathlib import Path
import re
import subprocess
from matrix import HERE, ROOT, PLAN, OUT
from results import compare

SCHEDULE = {name: (timeout, count) for group in PLAN.values() for name, timeout, count in group}
HISTORY = HERE / 'history'
# Ordered by specificity. These are investigation queues, not assertions that
# an entire bucket has a common root cause.
RULES = [
    ('EADDRINUSE|No such file or directory.*node_modules|Executable doesn.t exist', 'suites', 'Fixture or binary'),
    ('ERR_CERT_AUTHORITY_INVALID|certificate verify failed', 'intercept', 'Certificate policy'),
    ('page crashed|status 101|SIGSEGV|panic: runtime error', 'engine', 'Page or process crash'),
    ('bluetooth|gatt', 'cdp', 'Bluetooth simulation'),
    ('unhandled.prompt|user.prompts|handle.user.prompt', 'cdp', 'Dialog handling'),
    ('coverage', 'cdp', 'Instrumentation'),
    ('devtools|extensions?', 'cdp', 'DevTools and extensions'),
    ('webauthn|virtual.authenticator', 'webdriver', 'Virtual authenticator'),
    ('get.element.attribute', 'webdriver', 'Attribute reflection'),
    ('(get|set).window.rect|maximize.window|minimize.window|fullscreen.window', 'webdriver', 'Window management'),
    ('(execute.script|execute.async|script/|script_).*(realm|evaluate|call_function|disown)', 'webdriver', 'BiDi script realms and values'),
    ('locate.nodes|find.element|shadow.root', 'webdriver', 'Element discovery'),
    ('browsing.context|browsingContext/', 'webdriver', 'BiDi browsing context'),
    ('cli-codegen', 'cdp', 'Recorder output and teardown'),
    ('(locator|selector)-generator.*beforeEach', 'cdp', 'Recorder setup'),
    ('inspector/|_showRecorder', 'cdp', 'Inspector and pause'),
    ('trace.viewer|tracing|trace_viewer', 'cdp', 'Tracing'),
    ('oopif|frame|popup|worker|targetcreated|opener', 'worlds', 'Contexts and targets'),
    ('certificate|client.cert|insecurecert', 'intercept', 'TLS and client certificates'),
    ('cookie|storage|partition', 'intercept', 'Cookie or storage state'),
    ('request|response|network|proxy|route|download|auth|/har|socket', 'intercept', 'Network and interception'),
    ('input.files|set.files|filechooser|upload|directories|lastModified', 'cdp', 'File inputs'),
    ('CSP|content.security', 'engine', 'Content security policy'),
    ('screenshot|video|screencast|pdf|print', 'cdp', 'Capture and print'),
    ('keyboard|touch|drag|pointer|scroll|click|actionability|send.keys|perform.actions', 'engine', 'Input or geometry'),
    ('accessibility|aria|role|locator|selector', 'engine', 'Queries and accessibility'),
    ('emulat|permission|timezone|viewport|locale|geolocation', 'cdp', 'Emulation and permissions'),
    ('evaluate|expose.function|handle|console|binding|script|exception', 'cdp', 'Runtime and bindings'),
    ('chromium/|browser.type|browsertype|launch|connect|profile', 'cdp', 'Launch and connection'),
    ('extension|serviceworker|webmcp|webrtc', 'engine', 'Platform APIs'),
    ('navigation|navigate|history|wait.for|goto', 'intercept', 'Navigation and waits'),
]


def classify(name, test, row):
    # Framework tracebacks mention request/response even on non-network
    # errors. Classify API areas by ID, using error text for signatures only.
    diagnostic = test + ' ' + row.get('error', '')[:350]
    driver = name.startswith(('wpt-', 'selenium', 'puppeteer-native', 'journey-selenium',
                              'demo-selenium', 'journey-puppeteer-native'))
    for pattern, owner, area in RULES:
        use_error = area in ('Fixture or binary', 'Certificate policy', 'Page or process crash', 'Recorder setup')
        if re.search(pattern, diagnostic if use_error else test, re.I):
            return ('webdriver' if driver and owner == 'cdp' else owner, area)
    parts = test.split('::')[0].split('/')
    area = parts[1] if name.startswith('wpt-') and len(parts) > 2 else parts[-1]
    return ('webdriver' if driver else 'engine', area)


def repro(name, test):
    if name.startswith(('page', 'library')):
        match = re.search(r'\b[A-Z]+-\d+\b', test)
        if match:
            return match.group()
        test = test.split(' › ')[-1].split('::')[-1]
        return re.escape(test).replace('\\ ', ' ') + '$'
    if name.startswith(('puppeteer', 'chromedp')):
        test = test.partition('::')[-1]
    return '^' + re.escape(test).replace('\\ ', ' ') + '$'


def clean(value):
    return str(value).replace('|', '&#124;').replace('`', '&#96;').replace('\n', ' ')


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True).encode()).hexdigest()


def summarize(name, data, prev=None):
    a, b = [data[label]['tests'] for label in ('chrome', 'blood')]
    if not a or data['suite'] != name or data['grep']:
        raise ValueError(f'not a full selection: {name}')
    limit, n = SCHEDULE[name]
    if data['timeout'] != limit or data['shard'] != ('1/1' if n == 1 else f'all {n}'):
        raise ValueError(f'wrong shard or budget: {name}')
    if set(a) != set(b) or any(t['status'] in ('missing', 'running') for side in (a, b) for t in side.values()):
        raise ValueError(f'incomplete inventory: {name}')
    total = compare(a, b)['TOTAL']
    if total != data['areas']['TOTAL']:
        raise ValueError(f'inconsistent counts: {name}')
    passed = {k for k in a if a[k]['status'] == 'passed'}
    matched = {k for k in passed if b[k]['status'] == 'passed'}
    signature = digest([data['upstream'], data['version'], data['chrome']['sha256'],
                        sorted((k, v['status']) for k,v in a.items())])
    # Another Chrome run has other passes: rates can be read side by side, but
    # single tests can't be compared, so no losses are reported against it.
    fresh = bool(prev) and signature != prev['control']
    if fresh:
        prev = None
    # A compact mask, indexed by sorted upstream ID, preserves every verdict
    # without checking in even the upstream titles. Track Blood-only wins too.
    order = sorted(a)
    mask = sum(1 << i for i, k in enumerate(order) if b[k]['status'] == 'passed')
    lost = (int(prev['passMask'], 16) & ~mask) if prev else 0
    regressions = [k for i, k in enumerate(order) if lost & (1 << i)]
    return dict(control=signature, **({'newControl': True} if fresh else {}), selected=len(a), reference=len(passed), matched=len(matched),
                passMask=hex(mask), lost=len(regressions), seconds=data['blood']['seconds'],
                chromeSeconds=data['chrome']['seconds'], chrome=dict(Counter(v['status'] for v in a.values())),
                blood=dict(Counter(v['status'] for v in b.values()))), regressions, sorted(passed - matched)


def row(name, stats):
    if not stats:
        return '—'
    num, den = stats['matched'], stats['reference']
    mark = ' †' if stats.get('newControl') else ''
    return f'{num}/{den} ({100*num/den:.2f}%){mark}' if den else '0/0'


def timeline(records):
    head = ['Suite'] + [f"{d['date']} `{d['commit'][:8]}`" for d in records]
    lines = ['### Plain main — Chrome 151', '',
             'Both passed / Chrome passed, fixed Chrome IDs. One release per column.',
             '† A new Chrome run is the control: its passes differ from the column before.',
             'Only full selections appear; — means not yet measured. Targets are 95% for',
             'page and page-cdp, 90% for other upstream suites. Journeys and demo rows',
             'are separate local checks. [Raw counts and timings](../tests/suites/history)',
             'include Chrome failures, skips and timeouts.',
             '', '| ' + ' | '.join(head) + ' |', '|---|' + '---:|' * len(records)]
    for name in SCHEDULE:
        lines.append('| ' + name + ' | ' + ' | '.join(row(name, r['suites'].get(name)) for r in records) + ' |')
    return lines


def failures(revision, lost, groups, notes):
    lines = [f'## Main {revision} — newly lost tests first', '',
             'Loss = previous Blood pass now not passing, even outside the Chrome denominator.',
             'Investigate with `tests/suites/run SUITE --browser BIN --grep FILTER` and the',
             'same timeout as tests/suites/matrix.py. Repro columns are',
             'regex filters; a short Playwright ID may match multiple titles.', '']
    if lost:
        lines.extend(['| Suite | Owner | Repro | Verdict | Commit / investigation |','|---|---|---|---|---|'])
        for name, owner, test, status in sorted(lost):
            key = name + ':' + test
            lines.append(f'|{name}|{owner}|`{clean(repro(name,test))}`|{status}|{clean(notes.get(key, "open"))}|')
    else:
        lines.append('No losses recorded. A first observation has no previous main baseline.')
    lines.extend(['', '### Chrome-pass misses by symptom', '',
                  'One vote per ID per suite, ordered by count. Routing hints based on the',
                  'first error or API, not confirmed common causes. Open unless noted.',
                  '', '| Misses | Owner | Symptom | Suite | Repro |', '|---:|---|---|---|---|'])
    for (name, owner, area), ids in sorted(groups.items(), key=lambda p: (-len(p[1]),p[0])):
        lines.append(f'|{len(ids)}|{owner}|{clean(area)}|{name}|`{clean(repro(name,ids[0]))}`|')
    return lines


def replace(path, anchor, lines):
    a, b = '<!-- control:begin -->', '<!-- control:end -->'
    s = path.read_text()
    if a not in s:
        if s.count(anchor) != 1:
            raise ValueError(anchor)
        s = s.replace(anchor, anchor+'\n'+a+'\n'+b+'\n')
    if s.count(a) != 1 or s.count(b) != 1:
        raise ValueError('duplicate control markers')
    path.write_text(s.split(a)[0] + a + '\n' + '\n'.join(lines) + '\n' + b + s.split(b)[1])


def generate(revision, partial=False):
    ancestry = subprocess.check_output(['git', 'rev-list', '--first-parent', 'origin/main'],
                                       cwd=ROOT, text=True).splitlines()[::-1]
    commit, = [c for c in ancestry if c.startswith(revision)]
    rev = commit[:8]
    history = [json.loads(p.read_text()) for p in HISTORY.glob('*.json')]
    history.sort(key=lambda r: ancestry.index(r['commit']))
    if history and ancestry.index(history[-1]['commit']) > ancestry.index(commit):
        raise ValueError('cannot replace an earlier observation')
    existing = history.pop() if history and history[-1]['commit'] == commit else {}
    prev = history[-1]['suites'] if history else {}
    current = dict(commit=commit, suites={})
    groups, lost = defaultdict(list), []
    for name in SCHEDULE:
        path = OUT / rev / name / 'results.json'
        data = json.loads(path.read_text()) if path.exists() else {}
        if 'areas' not in data and partial and name not in existing.get('suites', {}):
            continue
        if data.get('commit') != commit or not data['version'].startswith('Google Chrome 151.'):
            raise ValueError(f'wrong or missing result {path}')
        sha = data['blood']['sha256']
        if sha != current.setdefault('binary', sha):
            raise ValueError('mixed candidate binaries')
        current.setdefault('date', datetime.fromisoformat(data['date']).date().isoformat())
        stats, regressed, misses = summarize(name, data, prev.get(name))
        current['suites'][name] = stats
        tests = data['blood']['tests']
        for k in regressed:
            lost.append((name, classify(name, k, tests[k])[0], k, tests[k]['status']))
        for k in misses:
            groups[(name, *classify(name, k, tests[k]))].append(k)
    if not current['suites']:
        raise ValueError('no results')
    notes = HERE / 'investigations' / (rev + '.json')
    queue = failures(rev, lost, groups, json.loads(notes.read_text()) if notes.exists() else {})
    HISTORY.mkdir(exist_ok=True)
    (HISTORY / (rev + '.json')).write_text(json.dumps(current, indent=2)+'\n')
    (OUT / rev / 'lost.json').write_text(json.dumps(lost, indent=2)+'\n')
    replace(ROOT / 'docs/CONFORMANCE.md', '## Browser control\n', timeline(history + [current]))
    (OUT / rev / 'failures.md').write_text('# Browser-control triage\n\n' + '\n'.join(queue) + '\n')
    print(rev, len(current['suites']), 'suites;', len(lost), 'losses;', sum(map(len,groups.values())), 'misses')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('revision')
    parser.add_argument('--partial', action='store_true')
    opt = parser.parse_args()
    generate(opt.revision, opt.partial)
