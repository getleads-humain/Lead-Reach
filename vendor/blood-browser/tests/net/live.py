#!/usr/bin/env python3
"""What the network layer meets on the real web: every request of a page, by us and by Chrome.

    python3 tests/net/live.py robots  --sites ~/live/sites.txt --data ~/live/data
    python3 tests/net/live.py visit   --sites ... --data ... --browser BIN --name ours [--shard 1/4]
    python3 tests/net/live.py visit   --sites ... --data ... --browser google-chrome --name chrome
    python3 tests/net/live.py compare --data ... --ours ours --chrome chrome

One visit per site and browser, only where robots.txt lets anyone read the page, no logins, a pause between
visits; a site that has been visited is never visited again (its record is there, whatever came of it). Both
browsers are driven by the same DevTools client and asked for nothing but the page. Keep the list and the
records on your own machine: the repository gets totals. Our `loadingFailed` has a `detail` with the reason.
"""
import argparse
from collections import Counter, defaultdict
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import urllib.robotparser
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'robust'))
from clients import CommandError, Control, Socket  # noqa: E402

PAUSE = 4
# More arguments for Chrome, for oddities.py.
EXTRA = []


def host_of(url):
    return urlsplit(url).netloc


def shard_of(items, text):
    i, n = map(int, text.split('/'))
    return items[i-1::n]


def robots(sites, data):
    out = data/'robots.json'
    known = json.loads(out.read_text()) if out.exists() else {}
    for url in sites:
        if url in known:
            continue
        p = urllib.robotparser.RobotFileParser()
        try:
            ask = urllib.request.Request(f'https://{host_of(url)}/robots.txt', headers={'User-Agent': 'Mozilla/5.0 (compatible; browser network test)'})
            with urllib.request.urlopen(ask, timeout=10) as r:
                p.parse(r.read(500_000).decode(errors='replace').splitlines())
            known[url] = 'allowed' if p.can_fetch('*', url) else 'disallowed'
        except urllib.error.HTTPError as e:
            # As the standard says: no such file allows, a server in trouble or a refusal doesn't.
            known[url] = 'allowed' if e.code in (404, 410) else f'refused {e.code}'
        except Exception as e:
            known[url] = f'unknown {type(e).__name__}'
        out.write_text(json.dumps(known, indent=1))
        time.sleep(1)
    print(Counter(v.split()[0] for v in known.values()))


class Chrome:
    def __init__(self, exe, log):
        self.dir = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        args = [exe, '--headless=new', '--remote-debugging-port=0', f'--user-data-dir={self.dir.name}', '--no-first-run', '--window-size=1280,720',
                # Frames report to the page's own session then.
                '--disable-site-isolation-trials', '--disable-features=IsolateOrigins,site-per-process,Translate,OptimizationHints',
                f'--log-net-log={log}', *EXTRA, 'about:blank']
        self.proc = subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        port = Path(self.dir.name)/'DevToolsActivePort'
        until = time.monotonic()+15
        while not port.exists() or not port.read_text().count('\n'):
            if time.monotonic() > until:
                raise RuntimeError('Chrome not up')
            time.sleep(.1)
        a, b = port.read_text().split('\n')[:2]
        self.port, self.browser = int(a), b.lstrip('/')
        while True:
            try:
                Socket(self.port, self.browser).close()
                return
            except OSError:
                if time.monotonic() > until+30:
                    raise
                time.sleep(.5)

    def close(self):
        self.proc.terminate()
        try:
            self.proc.wait(20)
        except subprocess.TimeoutExpired:
            self.proc.kill()
        self.dir.cleanup()


def visit(b, url, limit=30, quiet=3):
    s = Socket(b.port, b.browser)
    record = dict(url=url, requests={}, sockets={}, console=[], began=time.time())
    try:
        ctx = s.call('Target.createBrowserContext')['browserContextId']
        tab = s.call('Target.createTarget', url='about:blank', browserContextId=ctx, width=1280, height=720)['targetId']
        sid = s.call('Target.attachToTarget', targetId=tab, flatten=True)['sessionId']
        for method, params in (('Page.enable', {}), ('Network.enable', {}), ('Log.enable', {}), ('Runtime.enable', {})):
            s.call(method, session=sid, **params)
        s.events = []
        start = time.monotonic()
        s.n += 1
        s.send(json.dumps(dict(id=s.n, method='Page.navigate', params=dict(url=url), sessionId=sid)))
        loaded, last = None, start
        reqs = record['requests']

        def take(raw):
            nonlocal loaded, last
            m = json.loads(raw)
            p, what, now = m.get('params', {}), m.get('method', ''), round(time.monotonic()-start, 3)
            if m.get('id') == s.n and 'method' not in m:
                record['navigate'] = m.get('result') or m.get('error')
            if what.startswith('Network.'):
                last = time.monotonic()
            rid = p.get('requestId')
            if what == 'Network.requestWillBeSent':
                hop = dict(url=p['request']['url'], method=p['request']['method'], type=p.get('type'), at=now, headers=p['request'].get('headers'), initiator=(p.get('initiator') or {}).get('type'), document=p.get('documentURL'), post='postData' in p['request'] or p['request'].get('hasPostData', False))
                if p.get('redirectResponse') and rid in reqs:
                    reqs[rid][-1].update(status=p['redirectResponse']['status'], protocol=p['redirectResponse'].get('protocol'), answer=p['redirectResponse'].get('headers'), redirected=True, end=now)
                reqs.setdefault(rid, []).append(hop)
            elif what == 'Network.responseReceived' and rid in reqs:
                r = p['response']
                reqs[rid][-1].update(status=r['status'], protocol=r.get('protocol'), mime=r.get('mimeType'), answer=r.get('headers'), ip=r.get('remoteIPAddress'), cached=bool(r.get('fromDiskCache') or r.get('fromPrefetchCache')), tls=(r.get('securityDetails') or {}).get('protocol'), head=now)
            elif what == 'Network.loadingFinished' and rid in reqs:
                reqs[rid][-1].update(done=True, size=p.get('encodedDataLength'), end=now)
            elif what == 'Network.loadingFailed' and rid in reqs:
                reqs[rid][-1].update(failed=p.get('errorText'), detail=p.get('detail'), canceled=p.get('canceled'), blocked=p.get('blockedReason'), cors=(p.get('corsErrorStatus') or {}).get('corsError'), end=now)
            elif what == 'Network.requestWillBeSentExtraInfo':
                record.setdefault('sent', {})[rid] = p.get('headers')
            elif what == 'Network.webSocketCreated':
                record['sockets'][rid] = dict(url=p['url'])
            elif what.startswith('Network.webSocket') and rid in record['sockets']:
                k = {'webSocketHandshakeResponseReceived': 'status', 'webSocketFrameError': 'error', 'webSocketFrameReceived': 'received'}.get(what[8:])
                if k:
                    record['sockets'][rid][k] = p.get('errorMessage') or (p.get('response') or {}).get('status') or True
            elif what == 'Page.loadEventFired':
                loaded = time.monotonic()
                record['load'] = now
            elif what in ('Log.entryAdded', 'Runtime.exceptionThrown') and len(record['console']) < 200:
                e = p.get('entry') or p.get('exceptionDetails')
                record['console'].append((e.get('level') or 'exception', str(e.get('text'))[:300]+' '+str((e.get('exception') or {}).get('description', ''))[:200], e.get('url')))

        while not s.closed:
            now = time.monotonic()
            # A page that still waits for something gets longer: "no end" must mean that there was none.
            waiting = any(outcome(h) == 'open' for hops in reqs.values() for h in hops)
            if now-start > limit or (loaded and now-loaded > 1 and now-last > (12 if waiting else quiet)) or (record.get('navigate') or {}).get('errorText') and now-start > 2:
                break
            for raw in s.messages(.25):
                take(raw)
                if time.monotonic()-start > limit:
                    break
        record['took'] = round(time.monotonic()-start, 1)
        try:
            # How long the page's own thread keeps us waiting.
            t = time.monotonic()
            s.call('Runtime.evaluate', 20, sid, expression='1')
            record['busy'] = round(time.monotonic()-t, 2)
        except (CommandError, TimeoutError) as e:
            record['busy'] = type(e).__name__
        for key, code in (('title', 'document.title'), ('nodes', 'document.querySelectorAll("*").length'), ('text', 'document.body?document.body.innerText.length:0'), ('at', 'location.href')):
            try:
                record[key] = s.call('Runtime.evaluate', 5, sid, expression=code, returnByValue=True)['result'].get('value')
            except (CommandError, TimeoutError, KeyError):
                pass
            except ConnectionError:
                break
        s.call('Target.disposeBrowserContext', 5, browserContextId=ctx)
    except (OSError, TimeoutError, CommandError) as e:
        record['broke'] = f'{type(e).__name__}: {e}'[:300]
    finally:
        s.close()
    return record


def visits(a, sites):
    allowed = json.loads((a.data/'robots.json').read_text())
    out = a.data/a.name
    out.mkdir(parents=True, exist_ok=True)
    todo = [u for u in sites if allowed.get(u) == 'allowed' and not (out/(host_of(u)+'.json')).exists()]
    if not todo:
        return
    chrome = 'chrome' in Path(a.browser).name
    b = None
    try:
        for url in todo:
            if b is None or b.proc.poll() is not None:
                b = Chrome(a.browser, out/f'netlog-{int(time.time())}.json') if chrome else Control(Path(a.browser).resolve())
            r = visit(b, url)
            if not chrome:
                r['stderr'] = [x for x in b.errors().splitlines() if 'unexpectedly' in x]
            (out/(host_of(url)+'.json')).write_text(json.dumps(r))
            flat = [h for hops in r['requests'].values() for h in hops]
            print(f"{host_of(url):34} {len(flat):4} requests, {sum(1 for h in flat if h.get('failed') and not h.get('canceled')):3} failed, load {r.get('load')}, {r.get('took')} s {r.get('broke', '')} {(r.get('navigate') or {}).get('errorText', '')}", flush=True)
            time.sleep(PAUSE)
    finally:
        if b:
            b.close()


def outcome(h):
    if h.get('failed'):
        return 'canceled' if h.get('canceled') else 'failed'
    if h.get('redirected') or h.get('done') or h.get('status') in (204, 304):
        return 'ok' if h.get('status', 0) < 400 else 'refused'
    return 'refused' if h.get('status', 0) >= 400 else 'open'


def bare(url):
    """Without what differs from visit to visit."""
    u = urlsplit(url)
    return f'{u.scheme}://{u.netloc}' + re.sub(r'[0-9a-f]{8}-[0-9a-f-]{27,}|(?<=/)\d{6,}(?=/|$)', '*', u.path)


def flat(r):
    return [h for hops in r['requests'].values() for h in hops if h['url'].split(':')[0] in ('http', 'https')]


def compare(a):
    totals, whys, rows = Counter(), Counter(), []
    pages = Counter()
    for f in sorted((a.data/a.ours).glob('*.json')):
        g = a.data/a.chrome/f.name
        if not g.exists():
            continue
        ours, theirs = json.loads(f.read_text()), json.loads(g.read_text())
        fo, ft = flat(ours), flat(theirs)
        pages['both'] += 1
        for name, part in (('ours', fo), ('chrome', ft)):
            for h in part:
                totals[f'{name} {outcome(h)}'] += 1
                if h.get('protocol'):
                    totals[f'{name} {h["protocol"]}'] += 1
        exact, near = defaultdict(set), defaultdict(set)
        for h in ft:
            exact[h['method'], h['url']].add(outcome(h))
            near[h['method'], bare(h['url'])].add(outcome(h))
        for h in fo:
            o = outcome(h)
            if o in ('ok', 'canceled'):
                continue
            t = exact.get((h['method'], h['url'])) or near.get((h['method'], bare(h['url'])))
            kind = 'only here' if t is None else 'fine in Chrome' if 'ok' in t else 'not in Chrome either'
            why = h.get('detail') or h.get('failed') or f"HTTP {h.get('status')}" if o != 'open' else 'no end when the visit ended'
            totals[f'{o}, {kind}'] += 1
            whys[kind, re.sub(r'\d{5,}', 'N', why)[:140]] += 1
            rows.append((f.stem, kind, o, why, h['method'], h['type'], h['url'][:200], h.get('protocol'), h['at'], h.get('end')))
        mine = {bare(h['url']) for h in fo}
        totals['asked for by Chrome only'] += sum(1 for h in ft if outcome(h) == 'ok' and bare(h['url']) not in mine)
    print(dict(pages))
    for k, n in sorted(totals.items()):
        print(f'  {n:7} {k}')
    for (kind, why), n in whys.most_common(60):
        print(f'  {n:5} {kind:20} {why}')
    (a.data/'differences.json').write_text(json.dumps(rows, indent=0))


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('what', choices=['robots', 'visit', 'compare'])
    p.add_argument('--sites', type=Path)
    p.add_argument('--data', type=Path, required=True)
    p.add_argument('--browser')
    p.add_argument('--name')
    p.add_argument('--shard', default='1/1')
    p.add_argument('--ours', default='ours')
    p.add_argument('--chrome', default='chrome')
    a = p.parse_args()
    a.data.mkdir(parents=True, exist_ok=True)
    if Path(__file__).resolve().parents[2] in a.data.resolve().parents:
        raise SystemExit('keep the records outside the repository')
    if a.what == 'compare':
        return compare(a)
    sites = shard_of([x.strip() for x in a.sites.read_text().splitlines() if x.strip()], a.shard)
    robots(sites, a.data) if a.what == 'robots' else visits(a, sites)


if __name__ == '__main__':
    main()
