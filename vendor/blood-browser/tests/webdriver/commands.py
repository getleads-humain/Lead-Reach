"""BiDi arguments, subscriptions, input over time and emulation, on local pages.

    python3 tests/webdriver/commands.py out/browser
"""
import base64
import http.server
import json
from pathlib import Path
import re
import subprocess
import sys
import threading
import time
from urllib.parse import quote

import websocket

PAGE = b"""<!doctype html><body style="margin:0;width:1000px;height:500px"><input id=i><input id=f type=file>
<iframe srcdoc="<body style='margin:0;height:900px'><script>onmousemove=e=>parent.inner=[e.clientX,e.clientY]</script>"></iframe>
<script>log=[];for(const t of ['pointermove','pointerdown','pointerup','wheel'])
addEventListener(t,e=>log.push([t,e.pointerType||'',e.clientX,e.clientY,e.deltaY||0,e.pressure||0]));
f.addEventListener('cancel',()=>log.push(['cancel']))</script>"""


class Handler(http.server.BaseHTTPRequestHandler):
    seen, wire = [], []

    def do_GET(self):
        self.wire.append((self.path, self.headers))
        self.seen.append((self.path, self.headers.get('accept-language')))
        if self.path.startswith('http://') and not self.headers.get('proxy-authorization'):
            self.send_response(407)
            self.send_header('proxy-authenticate', 'Basic realm="way"')
            self.send_header('content-length', '0')
            return self.end_headers()
        if self.path.startswith('/secret'):
            self.send_response(401)
            self.send_header('www-authenticate', 'Basic realm="r"')
            self.send_header('content-length', '0')
            return self.end_headers()
        self.send_response(200)
        self.send_header('content-type', 'text/css' if self.path.endswith('.css') else 'text/html')
        if self.path == '/kept':
            self.send_header('cache-control', 'max-age=60')
        self.end_headers()
        self.wfile.write(b'body{background:url(/back.png)}' if self.path.endswith('.css') else PAGE)

    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
site = f'http://127.0.0.1:{server.server_port}'
proc = subprocess.Popen([str(Path(sys.argv[1]).resolve()), 'serve', '--webdriver', '--port', '0'], stderr=subprocess.PIPE, text=True)
try:
    port = next(m[1] for line in proc.stderr if (m := re.search(r'WebDriver listening on .*:(\d+)', line)))
    ws = websocket.create_connection(f'ws://127.0.0.1:{port}/session', suppress_origin=True, timeout=10)
    count, events = 0, []

    def call(method, **params):
        global count
        count += 1
        ws.send(json.dumps(dict(id=count, method=method, params=params)))
        while True:
            r = json.loads(ws.recv())
            if r['type'] == 'event':
                events.append(r)
            elif r['id'] == count:
                return r

    def send(method, **params):
        r = call(method, **params)
        assert r['type'] == 'success', (method, params, r)
        return r['result']

    def refused(code, method, **params):
        r = call(method, **params)
        assert r['type'] == 'error' and r['error'] == code, (method, params, r)

    send('session.new', capabilities={'alwaysMatch': {'unhandledPromptBehavior': {'file': 'dismiss', 'default': 'ignore'}}})
    tab = send('browsingContext.getTree')['contexts'][0]['context']

    def js(source, ctx=None, **more):
        r = send('script.evaluate', expression=f'(async()=>JSON.stringify(await ({source})))()', target={'context': ctx or tab}, awaitPromise=True, **more)
        assert r['type'] == 'success', (source, r)
        return json.loads(r['result']['value']) if 'value' in r['result'] else None

    def act(*sources, ctx=None):
        send('input.performActions', context=ctx or tab, actions=list(sources))

    # Subscriptions: a module is its events, and only global ones end by name.
    for name in ('', 'foo', 'log.nothing'):
        refused('invalid argument', 'session.subscribe', events=[name])
    refused('invalid argument', 'session.unsubscribe', events=['log.entryAdded'])
    send('session.subscribe', events=['browsingContext'])
    send('session.unsubscribe', events=['browsingContext.domContentLoaded'])
    refused('invalid argument', 'session.unsubscribe', events=['browsingContext'])
    send('session.subscribe', events=['log'], contexts=[tab])
    refused('invalid argument', 'session.unsubscribe', events=['log'])

    url = send('browsingContext.navigate', context=tab, url=site + '/a', wait='complete')
    assert not any(e['method'].endswith('domContentLoaded') for e in events), events
    assert any(e['method'] == 'browsingContext.load' for e in events)

    # Arguments that must not do anything, least of all to every page.
    refused('invalid argument', 'emulation.setScriptingEnabled', enabled=False)
    refused('invalid argument', 'emulation.setScriptingEnabled', enabled=True, contexts=[tab])
    refused('invalid argument', 'emulation.setTimezoneOverride', timezone='GMT+05:00', contexts=[tab])
    refused('invalid argument', 'emulation.setTimezoneOverride', timezone='+05:0', userContexts=['default'])
    refused('invalid argument', 'script.getRealms', context=5)
    refused('unsupported operation', 'browsingContext.print', context=tab, margin={'top': 28})
    refused('invalid selector', 'browsingContext.locateNodes', context=tab, locator={'type': 'xpath', 'value': '//['})
    refused('unknown error', 'browsingContext.locateNodes', context=tab, locator={'type': 'xpath', 'value': '/a:b'})
    for proxy in ({'proxyType': 'system'}, {'proxyType': 'manual'},
                  {'proxyType': 'manual', 'httpProxy': '127.0.0.1:81', 'sslProxy': '127.0.0.1:444', 'socksProxy': '127.0.0.1:1081', 'socksVersion': 5}):
        user = send('browser.createUserContext', proxy=proxy)['userContext']
        send('browser.removeUserContext', userContext=user)

    # A move over time comes in steps, two pointers side by side; a still pointer says nothing.
    move = lambda name, y, **k: {'type': 'pointer', 'id': name, 'actions': [{'type': 'pointerMove', 'x': 0 if y is None else 200, 'y': y or 0, **k}]}
    act(move('a', 100), move('b', 300))
    js('log.length=0')
    act(*[{'type': 'pointer', 'id': n, 'actions': [{'type': 'pointerMove', 'x': 400, 'y': y, 'duration': 120}]} for n, y in (('a', 100), ('b', 300))])
    log = js('log')
    rows = [e[3] for e in log]
    assert rows.count(100) >= 2 and rows.count(300) >= 2 and log[-1][2] == 400, log
    assert rows.index(300) < len(rows) - 1 - rows[::-1].index(100), log
    js('log.length=0')
    act({'type': 'pointer', 'id': 'b', 'actions': [{'type': 'pointerMove', 'x': 400, 'y': 300}]})
    assert js('log') == []
    act({'type': 'wheel', 'id': 'w', 'actions': [{'type': 'scroll', 'x': 5, 'y': 200, 'deltaX': 0, 'deltaY': 50, 'duration': 100}]})
    wheels = [e[4] for e in js('log') if e[0] == 'wheel']
    assert len(wheels) > 1 and sum(wheels) == 50, wheels
    # A pen above the surface isn't noticed; on it, it says how hard it presses.
    js('log.length=0')
    act({'type': 'pointer', 'id': 'p', 'parameters': {'pointerType': 'pen'}, 'actions': [
        {'type': 'pointerMove', 'x': 600, 'y': 420}, {'type': 'pointerDown', 'button': 0, 'pressure': .25}, {'type': 'pointerUp', 'button': 0}]})
    log = js('log')
    assert [e[:2] for e in log] == [['pointerdown', 'pen'], ['pointerup', 'pen']] and log[0][5] == .25, log
    # Several characters in one key, fractions, and a frame's own coordinates.
    js('i.focus()')
    act({'type': 'key', 'id': 'k', 'actions': [{'type': t, 'value': '\u0ba8\u0bbf'} for t in ('keyDown', 'keyUp')]})
    assert js('i.value') == '\u0ba8\u0bbf'
    child = send('browsingContext.getTree')['contexts'][0]['children'][0]['context']
    act({'type': 'pointer', 'id': 'q', 'actions': [{'type': 'pointerMove', 'x': 10.5, 'y': 5}]}, ctx=child)
    assert js('window.inner')[1] == 5 and abs(js('window.inner')[0] - 10.5) <= 1

    assert js('navigator.userActivation.isActive', userActivation=True) is True
    send('script.evaluate', expression='f.click()', target={'context': tab}, awaitPromise=False, userActivation=True)
    assert ['cancel'] in js('new Promise(r=>setTimeout(()=>r(log),100))')

    # Every blank page starts with the session's preloads: once, and before an opener can look.
    script = send('script.addPreloadScript', functionDeclaration='()=>{window.n=(window.n||0)+1}')['script']
    second = send('browsingContext.create', type='tab')['context']
    assert js('n', second) == 1 and js('window.open().n') == 1
    send('script.removePreloadScript', script=script)
    send('browsingContext.close', context=second)
    # Objects of a frame are what they are, a page's `then` and policy don't touch the client's code.
    raw = lambda e: send('script.evaluate', expression=e, target={'context': tab}, awaitPromise=True)['result']
    assert raw('new frames[0].Array(1, 2)') == {'type': 'array', 'value': [{'type': 'number', 'value': 1}, {'type': 'number', 'value': 2}]}
    assert raw('document.implementation')['type'] == 'object' and 'value' not in raw('location')
    assert raw("document.createAttribute('k')")['value'] == {'nodeType': 2, 'childNodeCount': 0, 'localName': 'k', 'namespaceURI': None, 'nodeValue': ''}
    assert raw("window.t=Promise.prototype.then;Promise.prototype.then=()=>{throw 1};Promise.resolve(3)") == {'type': 'number', 'value': 3}
    raw('void(Promise.prototype.then=t)')
    # Console arguments come by value.
    send('session.subscribe', events=['log'])
    send('script.evaluate', expression="console.log([1],{a:{b:2}},new Set([1]))", target={'context': tab}, awaitPromise=False)
    send('session.status')
    entry = next(e['params'] for e in events if e['method'] == 'log.entryAdded')
    assert entry['text'] == 'Array(1) Object(1) Set(1)' and entry['args'][1]['value'][0][1]['value'][0][1] == {'type': 'number', 'value': 2}, entry
    # Header layers: the tab's value of a name before the session's. Several values make one line, names stay as given.
    text = lambda n, x: {'name': n, 'value': {'type': 'string', 'value': x}}
    send('network.setExtraHeaders', headers=[text('one', 'all'), text('two', 'all')])
    send('network.setExtraHeaders', headers=[text('one', 'tab')], contexts=[tab])
    js("fetch('/layers').then(r=>r.text())")
    got = next(h for p, h in Handler.wire if p == '/layers')
    assert (got['one'], got['two']) == ('tab', 'all'), got
    send('network.setExtraHeaders', headers=[], contexts=[tab])
    send('network.setExtraHeaders', headers=[])
    send('session.subscribe', events=['network'])
    hold = send('network.addIntercept', phases=['beforeRequestSent'], urlPatterns=[{'type': 'string', 'pattern': site + '/held'}])['intercept']
    js("void(document.cookie='k=v')")
    js("void(fetch('/held#part'))")
    js('new Promise(r=>setTimeout(r,100))')
    asked = [e['params']['request'] for e in events if e['method'] == 'network.beforeRequestSent'][-1]
    assert asked['url'].endswith('/held#part') and [c['name'] for c in asked['cookies']] == ['k'], asked
    send('network.continueRequest', request=asked['request'], headers=[text('b', '1'), text('b', '2')])
    js('new Promise(r=>setTimeout(r,200))')
    got = next(h for p, h in Handler.wire if p == '/held')
    assert ('b', '1, 2') in got.items(), got.items()
    send('network.removeIntercept', intercept=hold)
    # The driving program may even set these two; pictures of a style sheet are told from those of elements.
    send('network.setExtraHeaders', headers=[text('origin', 'mine'), text('connection', 'odd')], contexts=[tab])
    events.clear()
    js("new Promise(r=>{document.head.innerHTML='<link rel=stylesheet href=/look.css>';document.body.append(new Image);"
       "document.body.lastChild.src='/front.png';setTimeout(r,500)})")
    got = next(h for p, h in Handler.wire if p == '/look.css')
    assert (got.get_all('origin'), got.get_all('connection')) == (['mine'], ['odd']), got
    by = {e['params']['request']['url'][len(site):]: e['params']['request']['initiatorType'] for e in events
          if e['method'] == 'network.beforeRequestSent'}
    assert by == {'/look.css': 'link', '/front.png': 'img', '/back.png': 'css'}, by
    assert js("performance.getEntriesByName(new URL('/back.png',location).href)[0].initiatorType") == 'css'
    send('network.setExtraHeaders', headers=[], contexts=[tab])
    # An answer to a challenge without credentials brings the next one; the default leaves the request open.
    hold = send('network.addIntercept', phases=['authRequired'])['intercept']

    def challenged():
        for _ in range(40):
            js('new Promise(r=>setTimeout(r,25))')
            if found := [e['params']['request']['request'] for e in events if e['method'] == 'network.authRequired']:
                return found[0]

    for command in ('continueResponse', 'provideResponse'):
        events.clear()
        js(f"void(fetch('/secret?{command}'))")
        request = challenged()
        events.clear()
        send('network.' + command, request=request)
        assert challenged() == request, command
        send('network.continueWithAuth', request=request, action='cancel')
    events.clear()
    js("void(window.end=0,fetch('/secret?ask').then(r=>window.end=r.status))")
    send('network.continueWithAuth', request=challenged(), action='default')
    assert js('new Promise(r=>setTimeout(()=>r(window.end),300))') == 0
    send('network.removeIntercept', intercept=hold)

    # One request brings a sheet to all that ask for it while it is on its way, and all of them load.
    Handler.wire.clear()
    link = '<link rel=stylesheet href=/one.css onload=parent.n++>'
    js("new Promise(r=>{window.n=0;const f=document.createElement('iframe');f.id='sheets';f.srcdoc=" +
       json.dumps(link * 3 + '<style>' + '@import url(/two.css);' * 3 + '</style>') + ";f.onload=r;document.body.append(f)})")
    assert sorted(p for p, h in Handler.wire if p.endswith('.css')) == ['/one.css', '/two.css'], Handler.wire
    assert js("[n,sheets.contentDocument.styleSheets.length,...[...sheets.contentDocument.styleSheets[3].cssRules].map(r=>r.styleSheet.cssRules.length)]") == [3, 4, 1, 1, 1]
    # A frame that goes takes its own along: one event, for the outermost.
    js("new Promise(r=>{sheets.onload=r;sheets.srcdoc='<iframe srcdoc=x></iframe>'})")
    events.clear()
    js("sheets.remove()")
    js('new Promise(r=>setTimeout(r,100))')
    went = [e['params'] for e in events if e['method'] == 'browsingContext.contextDestroyed']
    assert [(e['parent'], len(e['children'])) for e in went] == [(tab, 1)], went
    # Deep values arrive whole or not at all.
    nested = "(()=>{let a={};for(let i=1;i<%d;++i)a={a};return a})()"
    value, depth = send('script.evaluate', expression=nested % 80, target={'context': tab}, awaitPromise=False)['result'], 0
    while value['value']:
        value, depth = value['value'][0][1], depth + 1
    assert depth == 79, depth
    assert call('script.evaluate', expression=nested % 400, target={'context': tab}, awaitPromise=False)['error'] == 'unknown error'
    thrown = call('script.evaluate', expression='throw ' + nested % 400, target={'context': tab}, awaitPromise=False)
    assert thrown['result']['exceptionDetails']['exception']['type'] == 'object', thrown
    # The blank page of a new window isn't a navigation.
    events.clear()
    js("void(window.w=window.open('about:blank'))")
    js('new Promise(r=>setTimeout(r,200))')
    seen = [e['method'] for e in events if e['method'].startswith('browsingContext.')]
    assert 'browsingContext.contextCreated' in seen and 'browsingContext.navigationCommitted' not in seen, seen
    js('w.close()')
    # A script's answer comes before what the script set off.
    r = send('script.evaluate', expression="(async()=>{location.hash='x';location.reload();return 7})()", target={'context': tab}, awaitPromise=True)
    assert r['result']['value'] == 7, r
    time.sleep(.4)
    # A window on its way elsewhere has one realm, that of its page, and the channels of its opener's scripts.
    preload = send('script.addPreloadScript', functionDeclaration='send=>{window.tell=send}', arguments=[{'type': 'channel', 'value': {'channel': 'c'}}])['script']
    send('session.subscribe', events=['script'])
    events.clear()
    js("void(window.w=window.open('/next'),w.tell('first'))")
    js('new Promise(r=>setTimeout(r,300))')
    js("w.tell('second')")
    js('new Promise(r=>setTimeout(r,100))')
    fresh = next(e['params']['context'] for e in events if e['method'] == 'browsingContext.contextCreated')
    realms = [e['method'] for e in events if e['method'].startswith('script.realm') and e['params'].get('context') in (fresh, None)]
    assert realms == ['script.realmCreated'], realms
    assert [e['params']['data']['value'] for e in events if e['method'] == 'script.message'] == ['first', 'second'], events
    js('w.close()')
    send('script.removePreloadScript', script=preload)
    # Sizes: of the content, on the wire and decoded, without the head.
    events.clear()
    js("fetch('/sized').then(r=>r.text())")
    js('new Promise(r=>setTimeout(r,100))')
    got = [e['params']['response'] for e in events if e['method'] == 'network.responseCompleted'][-1]
    assert (got['bodySize'], got['content']['size']) == (len(PAGE), len(PAGE)) and got['bytesReceived'] > len(PAGE), got
    shot = base64.b64decode(send('browsingContext.captureScreenshot', context=tab, format={'type': 'image/webp'})['data'])
    assert shot[:4] == b'RIFF' and shot[8:12] == b'WEBP'
    # The proxy's challenge can be answered.
    user = send('browser.createUserContext', proxy={'proxyType': 'manual', 'httpProxy': f'127.0.0.1:{server.server_port}'})['userContext']
    far = send('browsingContext.create', type='tab', userContext=user)['context']
    hold = send('network.addIntercept', phases=['authRequired'])['intercept']
    events.clear()
    send('browsingContext.navigate', context=far, url='http://proxied.test/x', wait='none')
    js('new Promise(r=>setTimeout(r,300))')
    ask = next(e['params'] for e in events if e['method'] == 'network.authRequired')
    assert ask['response']['status'] == 407 and ask['response']['authChallenges'] == [{'scheme': 'basic', 'realm': 'way'}], ask
    send('network.continueWithAuth', request=ask['request']['request'], action='provideCredentials',
         credentials={'type': 'password', 'username': 'u', 'password': 'p'})
    js('new Promise(r=>setTimeout(r,300))')
    assert send('browsingContext.getTree', root=far)['contexts'][0]['url'] == 'http://proxied.test/x'
    send('network.removeIntercept', intercept=hold)
    send('browser.removeUserContext', userContext=user)
    # The session's cache behaviour replaces that of single tabs.
    send('network.setCacheBehavior', cacheBehavior='bypass', contexts=[tab])
    send('network.setCacheBehavior', cacheBehavior='default')
    events.clear()
    js("fetch('/kept').then(r=>r.text()).then(()=>fetch('/kept')).then(r=>r.text())")
    js('new Promise(r=>setTimeout(r,100))')
    assert [e['params']['response']['fromCache'] for e in events if e['method'] == 'network.responseCompleted'] == [False, True], events

    # Emulation reaches scripts, style sheets and servers.
    send('emulation.setScreenSettingsOverride', contexts=[tab], screenArea={'width': 300, 'height': 200})
    assert js("[screen.width,matchMedia('(device-width: 300px)').matches]") == [300, True]
    send('emulation.setScreenSettingsOverride', contexts=[tab], screenArea=None)
    assert js("matchMedia('(device-width: 300px)').matches") is False
    dark = "matchMedia('(prefers-color-scheme: dark)').matches"
    send('emulation.setMediaFeaturesOverride', contexts=[tab], features={'prefers-color-scheme': 'dark'})
    assert js(dark) is True
    send('emulation.setMediaFeaturesOverride', contexts=[tab], features=None)
    assert js(dark) is False
    refused('invalid argument', 'emulation.setMediaFeaturesOverride', contexts=[tab], features={'prefers-color-scheme': 'x'})
    send('emulation.setLocaleOverride', contexts=[tab], locale='de-DE')
    send('browsingContext.navigate', context=tab, url=site + '/b', wait='complete')
    assert ('/b', 'de-DE') in Handler.seen, Handler.seen
    send('permissions.setPermission', descriptor={'name': 'geolocation'}, state='granted', origin=site)
    where = "new Promise(r=>navigator.geolocation.getCurrentPosition(p=>r(p.coords.toJSON()),e=>r(e.code)))"
    send('emulation.setGeolocationOverride', contexts=[tab], coordinates={'latitude': 4, 'longitude': 2, 'heading': 8})
    place = js(where)
    assert (place['latitude'], place['heading'], place['speed']) == (4, 8, None), place
    send('emulation.setGeolocationOverride', contexts=[tab], error={'type': 'positionUnavailable'})
    assert js(where) == 2
    ws.close()
finally:
    proc.kill()
    server.shutdown()
print('BiDi commands: arguments, subscriptions, timed input and emulation pass')
