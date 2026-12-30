#!/usr/bin/env python3
"""Hours of ordinary use, to find what only grows slowly.

    nohup python3 tests/robust/endurance.py BIN --hours 4 --log out/robust/endurance.jsonl &

One `serve` renders pages by URL with ordinary worker recycling; another (`--cdp --webdriver`) holds
sessions of DevTools and WebDriver clients that each open pages, read, click, type, take pictures,
follow links, use frames, dialogs and popups, and leave: some without saying goodbye. The pages are the
generated corpus (tests/corpus/generate.mjs) and, if they are built, its framework apps, from a local
server that is sometimes slow or drops a connection. Every five seconds: memory, descriptors, threads
and children of both services, zombies, files left in /tmp, answers and times. `--report LOG` compares
the first and the last quarter, after the warm-up, of a finished or running log.
"""
import argparse
from collections import Counter, defaultdict
import http.server
import http.client
import json
import os
from pathlib import Path
import random
import signal
import socket
import statistics
import subprocess
import sys
import threading
import time

from clients import Classic, CommandError, Control, ELEMENT, HOST, Socket

LAB = Path(os.environ.get('BB_LAB', Path.home()/'.cache/bb-lab'))
TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
         '.png': 'image/png', '.jpg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf'}
INTERACTIVE = '''<!doctype html><title>Form</title><h1>Order</h1><form id=f onsubmit="event.preventDefault();done.textContent='thanks '+n.value">
<input id=n><select id=s><option>one<option>two</select><textarea id=t></textarea><button id=b>Send</button></form><p id=done></p>
<ul id=l></ul><a id=next href="/gen/%s">next</a><iframe srcdoc="<p>frame<input id=k>"></iframe>
<script>let k=0;const add=()=>{const li=document.createElement('li');li.textContent='row '+k++;l.append(li);if(l.children.length>50)l.firstChild.remove()};
for(let i=0;i<30;i++)add();setInterval(add,20);n.addEventListener('input',add);fetch('/api/posts').then(r=>r.json()).then(j=>{l.dataset.posts=j.length})</script>'''


class Pages(http.server.BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *_):
        pass

    def do_GET(self):
        r = self.server.r
        path = self.path.split('?')[0]
        if r.random() < .002:
            self.close_connection = True
            return
        if r.random() < .01:
            time.sleep(.3)
        kind = 'text/html; charset=utf-8'
        if path == '/interactive':
            body = (INTERACTIVE % r.choice(self.server.names)).encode()
        elif path == '/api/posts':
            body, kind = json.dumps([dict(id=i, title=f'Post {i}', body='text '*20) for i in range(6)]).encode(), 'application/json'
        else:
            top, _, rest = path.lstrip('/').partition('/')
            root = {'gen': LAB/'corpus/gen', 'apps': LAB/'corpus/apps'}.get(top)
            file = (root/rest).resolve() if root else None
            if file and file.is_dir():
                file = file/'index.html'
            if not file or root.resolve() not in file.parents or not file.is_file():
                self.send_response(404)
                self.send_header('Content-Length', '0')
                self.end_headers()
                return
            body, kind = file.read_bytes(), TYPES.get(file.suffix, 'application/octet-stream')
        self.send_response(200)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(body)))
        if r.random() < .3:
            self.send_header('Set-Cookie', f'c{r.randrange(40)}={r.randrange(10**6)}; Path=/')
        self.end_headers()
        try:
            self.wfile.write(body)
        except OSError:
            pass


class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 256

    def handle_error(self, *_):
        pass


def corpus():
    names = [str(p.relative_to(LAB/'corpus/gen')) for p in sorted((LAB/'corpus/gen').rglob('*.html'))]
    if not names:
        raise SystemExit('run node tests/corpus/generate.mjs first')
    apps = [str(p.relative_to(LAB/'corpus/apps')) for p in sorted((LAB/'corpus/apps').glob('*/**/index.html')) if 'node_modules' not in p.parts]
    return names, apps


class Run:
    def __init__(self, a):
        self.a = a
        self.stop = threading.Event()
        self.lock = threading.Lock()
        self.count, self.times, self.why = Counter(), defaultdict(list), Counter()
        self.names, self.apps = corpus()
        self.web = Server((HOST, 0), Pages)
        self.web.r, self.web.names = random.Random(1), self.names
        threading.Thread(target=self.web.serve_forever, daemon=True).start()
        self.base = f'http://{HOST}:{self.web.server_port}'

    def note(self, what, start, ok=True, why=''):
        with self.lock:
            self.count[what + ('' if ok else ' failed')] += 1
            if ok:
                self.times[what].append(1000*(time.monotonic()-start))
            else:
                self.why[f'{what}: {why}'[:160]] += 1

    def url(self, r):
        roll = r.random()
        if roll < .2:
            return self.base+'/interactive'
        if roll < .45 and self.apps:
            return self.base+'/apps/'+r.choice(self.apps)
        return self.base+'/gen/'+r.choice(self.names)

    def service(self, i):
        r = random.Random(f'service{i}')
        ops = ['screenshot']*4+['markdown']*3+['html', 'text', 'links', 'metadata', 'evaluate', 'pdf', 'tables']
        conn = http.client.HTTPConnection(HOST, self.service_port, timeout=60)
        while not self.stop.is_set():
            op, start = r.choice(ops), time.monotonic()
            job = dict(url=self.url(r), timeout_ms=10000)
            # The form never settles: its rows keep coming.
            if job['url'].endswith('/interactive') or r.random() < .3:
                job['wait_until'] = 'load'
            if op == 'evaluate':
                job['script'] = 'document.querySelectorAll("*").length'
            if op == 'screenshot':
                job['full_page'] = r.random() < .3
            try:
                conn.request('POST', '/v1/'+op, json.dumps(job), {'Content-Type': 'application/json'})
                answer = conn.getresponse()
                body = answer.read()
                self.note('service '+op, start, answer.status == 200 and (len(body) > 0 or op in ('markdown', 'text')), f'{answer.status} {body[:90]!r}')
            except (OSError, http.client.HTTPException) as e:
                self.note('service '+op, start, False, type(e).__name__)
                conn.close()
            if r.random() < .02:
                conn.close()

    def guarded(self, name, session, i):
        r, n = random.Random(f'{name}{i}'), 0
        while not self.stop.is_set():
            start, n = time.monotonic(), n+1
            try:
                session(r)
                self.note(name+' session', start)
            except (OSError, TimeoutError, CommandError, http.client.HTTPException, ValueError, KeyError) as e:
                self.note(name+' session', start, False, f'{type(e).__name__} {e}')
                time.sleep(.2)

    def step(self, what, f, *args, **kw):
        start = time.monotonic()
        try:
            out = f(*args, **kw)
            self.note(what, start)
            return out
        except CommandError as e:
            # An answer, if not the wished one: elements vanish while a page works.
            self.note(what, start, False, str(e))

    def cdp(self, r):
        s = Socket(self.control.port, self.control.browser)
        try:
            ctx = s.call('Target.createBrowserContext')['browserContextId']
            tab = s.call('Target.createTarget', url='about:blank', browserContextId=ctx)['targetId']
            sid = s.call('Target.attachToTarget', targetId=tab, flatten=True)['sessionId']
            for d in ('Page', 'Runtime', 'DOM', 'Network', 'Log'):
                s.call(d+'.enable', session=sid)
            for _ in range(r.randint(2, 12)):
                if self.stop.is_set():
                    break
                url = self.url(r)
                self.step('cdp navigate', s.call, 'Page.navigate', 40, sid, url=url)
                for m in s.messages(8):
                    if b'Page.loadEventFired' in m:
                        break
                for _ in range(r.randint(1, 6)):
                    what = r.randrange(7)
                    if what == 0:
                        self.step('cdp picture', s.call, 'Page.captureScreenshot', 40, sid, format=r.choice(['png', 'jpeg']))
                    elif what == 1:
                        self.step('cdp document', s.call, 'DOM.getDocument', 40, sid, depth=-1)
                    elif what == 2:
                        self.step('cdp evaluate', s.call, 'Runtime.evaluate', 40, sid, expression='[...document.querySelectorAll("a,p")].slice(0,50)', returnByValue=False, objectGroup='g')
                        if r.random() < .5:
                            s.call('Runtime.releaseObjectGroup', session=sid, objectGroup='g')
                    elif what == 3:
                        for kind in ('mouseMoved', 'mousePressed', 'mouseReleased'):
                            self.step('cdp input', s.call, 'Input.dispatchMouseEvent', 40, sid, type=kind, x=r.randrange(700), y=r.randrange(500), button='left', clickCount=1)
                    elif what == 4:
                        self.step('cdp input', s.call, 'Input.insertText', 40, sid, text='hello')
                    elif what == 5:
                        self.step('cdp accessibility', s.call, 'Accessibility.getFullAXTree', 40, sid)
                    else:
                        self.step('cdp evaluate', s.call, 'Runtime.evaluate', 40, sid, expression='new Promise(r=>setTimeout(()=>r(document.title),20))', awaitPromise=True, returnByValue=True)
            if r.random() < .8:
                s.call('Target.disposeBrowserContext', browserContextId=ctx)
        finally:
            s.close()

    def webdriver(self, r):
        c = Classic(self.control.port, 60)
        try:
            c.open()
            c.do('POST', '/timeouts', script=5000, pageLoad=20000, implicit=0)
            for _ in range(r.randint(2, 10)):
                if self.stop.is_set():
                    break
                form = r.random() < .5
                self.step('webdriver url', c.do, 'POST', '/url', url=self.base+'/interactive' if form else self.url(r))
                if form:
                    n = self.step('webdriver find', c.find, '#n')
                    if n:
                        self.step('webdriver type', c.do, 'POST', f'/element/{n}/value', text='Ada '+str(r.randrange(99)))
                    b = self.step('webdriver find', c.find, '#b')
                    if b:
                        self.step('webdriver click', c.do, 'POST', f'/element/{b}/click')
                    self.step('webdriver frame', c.do, 'POST', '/frame', id=0)
                    self.step('webdriver frame', c.do, 'POST', '/frame/parent')
                    if r.random() < .3:
                        self.step('webdriver script', c.do, 'POST', '/execute/sync', script='setTimeout(()=>alert("hi"),0);return 1', args=[])
                        time.sleep(.05)
                        self.step('webdriver alert', c.do, 'POST', '/alert/accept')
                for _ in range(r.randint(1, 4)):
                    what = r.randrange(5)
                    if what == 0:
                        self.step('webdriver picture', c.do, 'GET', '/screenshot')
                    elif what == 1:
                        self.step('webdriver source', c.do, 'GET', '/source')
                    elif what == 2:
                        self.step('webdriver script', c.do, 'POST', '/execute/sync', script='return [...document.querySelectorAll("p,a,li")].slice(0,30)', args=[])
                    elif what == 3:
                        self.step('webdriver cookies', c.do, 'GET', '/cookie')
                    else:
                        self.step('webdriver back', c.do, 'POST', '/back')
        finally:
            if r.random() < .9:
                c.close()
            else:
                # A client that just goes; the next ones have to find a free place.
                try:
                    Classic.close(c)
                except Exception:
                    c.conn.close()

    def bidi(self, r):
        s = Socket(self.control.port, '/session')
        try:
            s.call('session.new', capabilities={})
            s.call('session.subscribe', events=['browsingContext', 'log', 'network'])
            tab = s.call('browsingContext.create', type='tab')['context']
            for _ in range(r.randint(2, 8)):
                if self.stop.is_set():
                    break
                self.step('bidi navigate', s.call, 'browsingContext.navigate', 40, context=tab, url=self.url(r), wait='complete')
                self.step('bidi evaluate', s.call, 'script.evaluate', 40, target={'context': tab}, expression='document.title', awaitPromise=False)
                if r.random() < .4:
                    self.step('bidi picture', s.call, 'browsingContext.captureScreenshot', 40, context=tab)
                if r.random() < .5:
                    self.step('bidi locate', s.call, 'browsingContext.locateNodes', 40, context=tab, locator={'type': 'css', 'value': 'a,p'}, maxNodeCount=20)
            if r.random() < .8:
                s.call('session.end')
        finally:
            s.close()


def processes(pid):
    """The process and all below it."""
    todo, out = [pid], []
    while todo:
        p = todo.pop()
        try:
            status = dict(line.split(':', 1) for line in Path(f'/proc/{p}/status').read_text().splitlines() if ':' in line)
            out.append(dict(pid=p, rss=1024*int(status.get('VmRSS', '0').split()[0]), threads=int(status.get('Threads', '0')), fds=len(os.listdir(f'/proc/{p}/fd')), zombie=status['State'].strip()[0] == 'Z'))
            todo += [int(x) for x in Path(f'/proc/{p}/task/{p}/children').read_text().split()]
        except (OSError, ValueError):
            pass
    return out


def sample(run, started):
    row = dict(t=round(time.monotonic()-started, 1))
    for name, proc in (('service', run.service_proc), ('control', run.control.proc)):
        all_ = processes(proc.pid)
        if proc.poll() is not None or not all_:
            row[name] = dict(gone=proc.returncode)
            continue
        kids = all_[1:]
        row[name] = dict(rss=all_[0]['rss'], fds=all_[0]['fds'], threads=all_[0]['threads'], children=len(kids), children_rss=sum(k['rss'] for k in kids), child_max=max([k['rss'] for k in kids] or [0]),
                         child_fds=max([k['fds'] for k in kids] or [0]), zombies=[k['pid'] for k in kids if k['zombie']])
    with run.lock:
        row['count'], run.count = dict(run.count), Counter()
        row['ms'] = {k: [round(statistics.median(v), 1), round(max(v), 1)] for k, v in run.times.items() if v}
        run.times = defaultdict(list)
        row['why'], run.why = dict(run.why.most_common(12)), Counter()
    row['tmp'] = len(os.listdir('/tmp'))
    row['load'] = os.getloadavg()[0]
    return row


def report(log):
    rows = [json.loads(line) for line in open(log)]
    head, rows = rows[0], rows[1:]
    skip = [r for r in rows if r['t'] > min(600, rows[-1]['t']/5)]
    q = max(1, len(skip)//4)
    first, last = skip[:q], skip[-q:]
    print(f"{head.get('binary')}: {rows[-1]['t']/3600:.2f} h, {len(rows)} samples; warm-up left out: {rows[-1]['t']-skip[0]['t']:.0f} s compared, first against last quarter")
    med = lambda part, name, k: statistics.median(r[name].get(k, 0) for r in part)
    alerts = []
    for name in ('service', 'control'):
        for k, room in (('rss', 8e6), ('fds', 4), ('threads', 2), ('children', 2), ('children_rss', 60e6), ('child_max', 60e6), ('child_fds', 4)):
            a, b, top = med(first, name, k), med(last, name, k), max(r[name].get(k, 0) for r in skip)
            f = (lambda x: f'{x/1e6:.1f} MB') if 'rss' in k or k == 'child_max' else str
            print(f'  {name:8} {k:13} {f(a):>10} -> {f(b):>10}   most {f(top)}')
            if b > a*1.1 and b-a > room:
                alerts.append(f'{name} {k} grows')
        z = sum(1 for x, y in zip(rows, rows[1:]) if set(x[name].get('zombies') or []) & set(y[name].get('zombies') or []))
        if z:
            alerts.append(f'{name}: the same zombie in {z} pairs of samples')
        if any('gone' in r[name] for r in rows):
            alerts.append(f'{name} ended')
    print(f"  /tmp entries  {rows[0]['tmp']} -> {rows[-1]['tmp']}")
    total, why = Counter(), Counter()
    for r in rows:
        total.update(r['count'])
        why.update(r['why'])
    for k in sorted(total):
        if not k.endswith(' failed'):
            t = lambda part: [r['ms'][k][0] for r in part if k in r['ms']] or [0]
            print(f"  {k:22} {total[k]:>8}  failed {total[k+' failed']:>5}   median {statistics.median(t(first)):>7.1f} -> {statistics.median(t(last)):>7.1f} ms, longest {max(r['ms'][k][1] for r in rows if k in r['ms']):.0f}")
    print('  failures:', json.dumps(why.most_common(14), indent=1))
    print('  lost pages:', head.get('lost'), '  alerts:', alerts)
    return int(bool(alerts))


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('binary', type=Path, nargs='?')
    p.add_argument('--hours', type=float, default=4)
    p.add_argument('--log', type=Path, default=Path('out/robust/endurance.jsonl'))
    p.add_argument('--clients', default='2,2,1,1', help='service, DevTools, WebDriver Classic, BiDi')
    p.add_argument('--report', type=Path)
    a = p.parse_args()
    if a.report:
        return report(a.report)
    a.log.parent.mkdir(parents=True, exist_ok=True)
    run = Run(a)
    with socket.socket() as s:
        s.bind((HOST, 0))
        run.service_port = s.getsockname()[1]
    binary = a.binary.resolve()
    env = {k: v for k, v in os.environ.items() if k != 'BLOOD_BROWSER_TOKEN'}
    err = open(str(a.log)+'.stderr', 'wb')
    run.service_proc = subprocess.Popen([binary, 'serve', '--port', str(run.service_port), '--workers', '2'], env=env, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=err)
    run.control = Control(binary)
    n = [int(x) for x in a.clients.split(',')]
    threads = [threading.Thread(target=run.service, args=(i,), daemon=True) for i in range(n[0])]
    for name, session, k in (('cdp', run.cdp, n[1]), ('webdriver', run.webdriver, n[2]), ('bidi', run.bidi, n[3])):
        threads += [threading.Thread(target=run.guarded, args=(name, session, i), daemon=True) for i in range(k)]
    started = time.monotonic()
    seen = 0
    with a.log.open('w') as log:
        print(json.dumps(dict(binary=str(binary), hours=a.hours, clients=a.clients, pages=len(run.names), apps=len(run.apps))), file=log, flush=True)
        for t in threads:
            t.start()
        try:
            while time.monotonic()-started < a.hours*3600:
                time.sleep(5)
                row = sample(run, started)
                text = run.control.errors(seen)
                seen += len(text.encode())
                row['stderr'] = [line for line in text.splitlines() if 'unexpectedly' in line or 'blood trap' in line][:5]
                print(json.dumps(row), file=log, flush=True)
                if 'gone' in row['service'] or 'gone' in row['control']:
                    break
        finally:
            run.stop.set()
            run.service_proc.terminate()
            run.control.close()
    return report(a.log)


if __name__ == '__main__':
    # `timeout` must not leave browsers behind.
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
    raise SystemExit(main())
