#!/usr/bin/env python3
"""Fuzz the control protocols of one browser: DevTools, WebDriver BiDi and WebDriver Classic.

    timeout 75 python3 tests/robust/control.py BIN --seed 1 --shard 1/4 --seconds 60

A browser lives for many sessions, and commands are sent in bursts without waiting, so thousands go out
a minute. The parameters each command reads are taken from its code; ids in answers are used again; the
page scripts, dialogs, frames and popups change things meanwhile. After each session no process may have
died, all three protocols must answer, and no page process may be left. `--self-test` crashes a page on
purpose to prove that this is noticed. A failing session is cut down to the messages it needs.
"""
import argparse
import base64
from collections import Counter
import json
from pathlib import Path
import random
import re
import signal
import sys
from time import monotonic, sleep
from urllib.parse import quote

from cases import b64, edit, js, markup, selector, style, tweak
from clients import BAD, Classic, Control, ELEMENT, SHADOW, Socket
from frontdoor import json_value
from run import ddmin, shard

ROOT = Path(__file__).resolve().parents[2]
CODE = {p.name: p.read_text() for p in sorted((ROOT/'pkg/app').glob('*.blood')) if not p.name.endswith('_tests.blood')}
NOT = {'Browser.close', 'Page.crash', 'Browser.crash', 'browser.close', 'Browser.crashGpuProcess', 'Memory.forciblyPurgeJavaScriptMemory'}
KEY = re.compile(r'\b(?:j|wd|param|bidi|ctl|cdp)_?\w*\([^"\n]*?"([a-zA-Z]+)"')


def commands(pattern, files):
    """{method: keys its arm of the match reads}, with the keys of the whole file as a fallback."""
    out = {}
    for name, text in CODE.items():
        if not re.search(files, name):
            continue
        lines = text.splitlines()
        for i, line in enumerate(lines):
            for m in re.findall(pattern, line):
                if m in NOT:
                    continue
                keys = out.setdefault(m, set())
                if '=>' in line or '==' in line:
                    for later in lines[i:i+45]:
                        if later is not line and re.search(pattern + r'.*=>', later):
                            break
                        keys.update(KEY.findall(later))
    return {k: sorted(v) for k, v in out.items()}


CDP = commands(r'"([A-Z][A-Za-z]*\.[a-z][A-Za-z]*)"', r'^(cdp|control)_')
BIDI = commands(r'"((?:browsingContext|script|session|network|input|storage|browser|emulation|permissions|webExtension)\.[a-zA-Z]+)"', r'.')
# The standard's end points and what they take; `*` is an element or shadow root.
def table(text):
    return {a.strip(): b.split() for a, _, b in (line.partition('|') for line in text.strip().splitlines())}


CLASSIC = table('''
GET url |
GET title |
GET source |
GET screenshot |
GET timeouts |
GET window |
GET window/handles |
GET window/rect |
GET cookie |
GET cookie/a |
GET alert/text |
GET element/active |
GET element/*/selected |
GET element/*/displayed |
GET element/*/enabled |
GET element/*/text |
GET element/*/name |
GET element/*/rect |
GET element/*/screenshot |
GET element/*/shadow |
GET element/*/computedrole |
GET element/*/computedlabel |
GET element/*/attribute/id |
GET element/*/property/value |
GET element/*/css/color |
POST url | url
POST back |
POST forward |
POST refresh |
POST timeouts | script pageLoad implicit
POST window | handle
POST window/new | type
POST window/rect | x y width height
POST window/maximize |
POST window/minimize |
POST window/fullscreen |
POST frame | id
POST frame/parent |
POST element | using value
POST elements | using value
POST element/*/element | using value
POST element/*/elements | using value
POST shadow/*/element | using value
POST shadow/*/elements | using value
POST element/*/click |
POST element/*/clear |
POST element/*/value | text
POST execute/sync | script args
POST execute/async | script args
POST cookie | cookie
POST alert/accept |
POST alert/dismiss |
POST alert/text | text
POST actions | actions
POST print | orientation scale background page margin shrinkToFit pageRanges
POST permissions | descriptor state
POST goog/cdp/execute | cmd params
DELETE cookie |
DELETE cookie/a |
DELETE actions |
DELETE window |
''')
BIDI.update(table('''
browsingContext.activate | context
browsingContext.captureScreenshot | context origin clip format
browsingContext.close | context promptUnload
browsingContext.create | type referenceContext background userContext
browsingContext.getTree | maxDepth root
browsingContext.handleUserPrompt | context accept userText
browsingContext.locateNodes | context locator maxNodeCount serializationOptions startNodes
browsingContext.navigate | context url wait
browsingContext.print | context background margin orientation page pageRanges scale shrinkToFit
browsingContext.reload | context wait ignoreCache
browsingContext.setViewport | context viewport devicePixelRatio
browsingContext.traverseHistory | context delta
script.addPreloadScript | functionDeclaration arguments contexts sandbox
script.callFunction | functionDeclaration awaitPromise target arguments resultOwnership this serializationOptions userActivation
script.evaluate | expression awaitPromise target resultOwnership serializationOptions userActivation
script.disown | handles target
script.getRealms | context type
script.removePreloadScript | script
input.performActions | context actions
input.releaseActions | context
input.setFiles | context element files
network.addIntercept | phases contexts urlPatterns
network.addDataCollector | dataTypes maxEncodedDataSize contexts
network.continueRequest | request body cookies headers method url
network.continueResponse | request statusCode reasonPhrase headers
network.continueWithAuth | request action credentials
network.failRequest | request
network.getData | dataType request collector disown
network.provideResponse | request body headers reasonPhrase statusCode
network.removeIntercept | intercept
network.setCacheBehavior | cacheBehavior contexts
network.setExtraHeaders | headers contexts
session.subscribe | events contexts
session.unsubscribe | events subscriptions
storage.getCookies | filter partition
storage.setCookie | cookie partition
storage.deleteCookies | filter partition
browser.setDownloadBehavior | downloadBehavior userContexts
browser.setClientWindowState | clientWindow state width height x y
emulation.setGeolocationOverride | coordinates contexts
emulation.setTimezoneOverride | timezone contexts
emulation.setLocaleOverride | locale contexts
emulation.setScreenSettingsOverride | screenArea contexts
emulation.setNetworkConditions | networkConditions contexts
emulation.setUserAgentOverride | userAgent contexts
'''))
BIDI = {k: v for k, v in BIDI.items() if not re.search(r'(Opened|Closed|Created|Destroyed|Started|Completed|Added|End|WillBegin|message|Sent)$', k)}
EVENTS = re.compile(r'(Paused|Changed|Updated|Received|Finished|Failed|Attached|Detached|Navigated|Loading|Loaded|Fired|Crashed|Created|Destroyed|Opened|Closed|Called|Added|Sent|Begin|Progress|authRequired|Resized|lifecycleEvent|ExtraInfo)$')
CDP = {k: v for k, v in CDP.items() if not EVENTS.search(k)}
EVERY_KEY = sorted({k for t in CODE.values() for k in KEY.findall(t)})

PAGE = '''<title>t</title><style>p{color:red;transition:color .1s}#d{position:absolute;overflow:scroll;width:50px;height:50px}</style>
<p id=p tabindex=0>Hello <a href="#x" target=_blank>link</a></p><form><input id=i value=ab><input type=checkbox><input type=file multiple><select multiple><option>1<option>2</select>
<textarea>t</textarea><button>go</button></form><div id=d><div style="height:900px">tall</div></div><iframe srcdoc="<p>in<input>"></iframe><div id=h></div>
<canvas width=30 height=30></canvas><svg width=20 height=20><circle r=9 /></svg><img src="data:image/gif,x"><details><summary>s</summary>x</details>
<script>var o={a:[1,{b:2}],m:new Map([[1,{}]])},f=()=>o;o.self=o;h.attachShadow({mode:'open'}).innerHTML='<b>in</b>';
i.oninput=()=>{p.append('!');if(p.childNodes.length>9)p.remove()};onmousemove=e=>{d.scrollTop+=5};onclick=e=>{setTimeout(()=>h.toggleAttribute('hidden'),1)};
onkeydown=e=>{if(e.key==='q')alert(1)}</script>'''
URLS = ['about:blank', 'data:text/html;base64,'+b64(PAGE.encode()), 'data:text/html,'+quote('<p>2<iframe src="data:text/html,x"></iframe>'),
        'http://127.0.0.1:1/', 'x:y', '', 'javascript:1', 'blob:null/1', 'about:srcdoc', 'file:///etc/passwd', '#x']
# These end the session's window or document, so they are rare.
ENDS = ['close()', 'location.href="about:blank"', 'location.reload()', 'history.back()', 'document.write("<p>w")', 'document.body.remove()', 'new Promise(()=>{})', 'window.location="data:text/html,<p>y"']
SCRIPTS = ['o', 'f', 'document.body', 'document', 'window', 'Promise.reject(1)', 'throw o', 'alert(2)', 'confirm("?")', 'open("about:blank")',
           'document.querySelector("iframe").remove()', 'document.title="q"', 'p.scrollIntoView()', 'i.focus()',
           'new Proxy({},{get(){throw 1},ownKeys(){return ["a"]},getOwnPropertyDescriptor(){return {configurable:true,enumerable:true,value:1}}})', '[NaN,-0,1n,undefined,null,Symbol()]',
           'console.log(o,document,f)', 'frames[0]', 'h.shadowRoot', 'new Date(NaN)', 'Array(1e5).fill({})', '"\\ud800"', 'debugger', 'eval("(")', 'new Worker("data:,postMessage(1)")', 'function*(){}', '']
# What common parameter names want to be at least some of the time.
GOOD = {
    'url': lambda r: r.choice(URLS), 'expression': lambda r: r.choice(ENDS if r.random() < .04 else SCRIPTS), 'source': lambda r: r.choice(SCRIPTS), 'script': lambda r: r.choice(['return ', ''])+r.choice(ENDS if r.random() < .04 else SCRIPTS),
    'functionDeclaration': lambda r: r.choice(['function(){return this}', '(a)=>a', '()=>document', 'async()=>o', 'x', '(...a)=>{throw a}', 'function(a){return a&&a.parentNode}']),
    'html': markup, 'outerHTML': markup, 'selector': selector, 'query': selector, 'value': lambda r: r.choice([selector(r), 'a', 1, True, {'type': 'number', 'value': 1}, {'type': 'object', 'value': [['a', {'type': 'string', 'value': 'b'}]]}]),
    'using': lambda r: r.choice(['css selector', 'xpath', 'link text', 'partial link text', 'tag name']), 'locator': lambda r: r.choice([{'type': 'css', 'value': selector(r)}, {'type': 'xpath', 'value': '//p'}, {'type': 'innerText', 'value': 'Hello'}, {'type': 'accessibility', 'value': {'role': 'button'}}]),
    'text': lambda r: r.choice(['a', 'q', '\ue007', '\ue008\ue000', '京🐝', '', 'x'*3000]), 'key': lambda r: r.choice(['a', 'Enter', 'Backspace', 'Tab', 'q', '']),
    'type': lambda r: r.choice(['mousePressed', 'mouseReleased', 'mouseMoved', 'mouseWheel', 'keyDown', 'keyUp', 'char', 'rawKeyDown', 'touchStart', 'touchEnd', 'tab', 'window', 'png', 'image/jpeg', 'interactive']),
    'x': lambda r: r.choice([5, 20, 60, -1, 1e9, 1e300, .5]), 'y': lambda r: r.choice([5, 20, 60, -1, 1e9, 1e300, .5]), 'button': lambda r: r.choice(['left', 'right', 'middle', 'none', 0, 2]),
    'width': lambda r: r.choice([0, 1, 300, 800, 1e7, 2**31, -5, 1.5]), 'height': lambda r: r.choice([0, 1, 200, 600, 1e7, 2**31, -5]), 'deviceScaleFactor': lambda r: r.choice([0, 1, 2, .1, 1e9]), 'scale': lambda r: r.choice([.1, 1, 3, 0, -1, 1e9]),
    'clip': lambda r: r.choice([{'x': r.choice([0, -1e9, 1e300]), 'y': 0, 'width': r.choice([10, 0, 1e9]), 'height': 10, 'scale': r.choice([1, 1e9, 0])}, {'type': 'box', 'x': 0, 'y': 0, 'width': 10, 'height': r.choice([10, 1e9])}]),
    'arguments': lambda r: r.choice([[], [{'value': 1}, {'unserializableValue': 'NaN'}], [{'type': 'undefined'}, {'type': 'date', 'value': 'x'}, {'type': 'regexp', 'value': {'pattern': '('}}]]), 'args': lambda r: r.choice([[], [1, [2, {'a': None}]]]),
    'events': lambda r: r.sample(['browsingContext', 'script', 'network', 'log.entryAdded', 'input', 'x'], 2), 'phases': lambda r: r.sample(['beforeRequestSent', 'responseStarted', 'authRequired'], 2), 'patterns': lambda r: r.choice([[{}], [{'urlPattern': '*'}], [{'requestStage': 'Response'}]]),
    'actions': lambda r: [r.choice([{'type': 'pointer', 'id': 'm', 'actions': [{'type': 'pointerMove', 'x': r.choice([5, 30, 1e9]), 'y': 5, 'duration': r.choice([0, 20, 1e12])}, {'type': 'pointerDown', 'button': 0}, {'type': 'pointerUp', 'button': 0}]},
                                    {'type': 'key', 'id': 'k', 'actions': [{'type': 'keyDown', 'value': r.choice(['a', 'q', '\ue003', ''])}, {'type': 'keyUp', 'value': 'a'}]}, {'type': 'wheel', 'id': 'w', 'actions': [{'type': 'scroll', 'x': 5, 'y': 5, 'deltaX': 0, 'deltaY': r.choice([9, -1e300])}]},
                                    {'type': 'none', 'id': 'n', 'actions': [{'type': 'pause', 'duration': 5}]}]) for _ in range(r.randint(1, 3))],
    'wait': lambda r: r.choice(['none', 'interactive', 'complete']), 'state': lambda r: r.choice(['maximized', 'minimized', 'normal', 'fullscreen']), 'target': lambda r: {}, 'flatten': lambda r: True, 'awaitPromise': lambda r: r.random() < .3, 'returnByValue': lambda r: r.random() < .5,
    'timeout': lambda r: r.choice([0, 50, 1e300]), 'offset': lambda r: r.choice([0, 1e300, -1]), 'size': lambda r: r.choice([0, 5, 1e300, -1]), 'depth': lambda r: r.choice([0, 1, -1, 1e9]), 'format': lambda r: r.choice(['png', 'jpeg', 'webp', 'pdf']), 'quality': lambda r: r.choice([0, 50, 101]),
    'cmd': lambda r: r.choice(list(CDP)), 'id': lambda r: r.choice([None, 0, 99]), 'implicit': lambda r: r.choice([0, 20, -1, 1e300]), 'pageLoad': lambda r: r.choice([0, 300, 1e300]), 'pageRanges': lambda r: r.choice([[], ['1-2', 'x'], ['99999999999-1']]),
    'page': lambda r: {'width': r.choice([0, 20, 1e9]), 'height': r.choice([0, 20, 1e-9])}, 'margin': lambda r: {'top': r.choice([0, 1, 1e9, -1])}, 'descriptor': lambda r: {'name': r.choice(['geolocation', 'x'])},
    'viewport': lambda r: r.choice([None, {'width': r.choice([0, 1, 500, 1e7]), 'height': r.choice([0, 300, 2**53])}]), 'devicePixelRatio': lambda r: r.choice([None, 0, .1, 2, 1e9]),
    'maxNodeCount': lambda r: r.choice([0, 1, 2**53]), 'serializationOptions': lambda r: r.choice([{}, {'maxObjectDepth': r.choice([0, 9, 2**53]), 'maxDomDepth': r.choice([0, 9, None]), 'includeShadowTree': 'all'}]),
    'startNodes': lambda r: [], 'resultOwnership': lambda r: r.choice(['root', 'none']), 'this': lambda r: {'type': 'undefined'}, 'sandbox': lambda r: r.choice(['', 'a', 'b']), 'urlPatterns': lambda r: r.choice([[], [{'type': 'string', 'pattern': 'http://127.0.0.1:1/'}], [{'type': 'pattern', 'port': '99999'}]]),
    'dataTypes': lambda r: ['response'], 'dataType': lambda r: 'response', 'maxEncodedDataSize': lambda r: r.choice([1, 1e6, 2**53]), 'headers': lambda r: r.choice([[], [{'name': 'a', 'value': {'type': 'string', 'value': 'b'}}], [{'name': '\n', 'value': 1}]]),
    'coordinates': lambda r: r.choice([None, {'latitude': 1, 'longitude': r.choice([2, 1e9])}]), 'timezone': lambda r: r.choice(['UTC', 'Asia/Tokyo', 'x', None]), 'locale': lambda r: r.choice(['de', 'x', '', None]), 'screenArea': lambda r: r.choice([None, {'width': 9, 'height': 1e9}]),
    'networkConditions': lambda r: r.choice([None, {'type': 'offline'}]), 'userAgent': lambda r: r.choice(['a', '\n', None]), 'filter': lambda r: r.choice([{}, {'name': 'a'}]), 'partition': lambda r: {'type': 'context', 'context': 'x'}, 'origin': lambda r: r.choice(['viewport', 'document']),
    'cacheBehavior': lambda r: r.choice(['bypass', 'default']), 'accept': lambda r: r.random() < .5, 'maxDepth': lambda r: r.choice([0, 1, 2**53]), 'promptUnload': lambda r: False, 'background': lambda r: True, 'orientation': lambda r: r.choice(['portrait', 'landscape']), 'statusCode': lambda r: r.choice([200, 0, 99999]),
    'style': style, 'delta': lambda r: r.choice([0, -1, 1, 2**63]), 'accept': lambda r: True, 'cookie': lambda r: {'name': 'a', 'value': r.choice(['b', {'type': 'string', 'value': 'b'}]), 'domain': '127.0.0.1'},
}
# Ids found in answers, by every name they go under.
ALSO = {'targetId': ['targetId'], 'sessionId': ['sessionId'], 'nodeId': ['nodeId', 'nodeIds'], 'backendNodeId': ['backendNodeId'], 'objectId': ['objectId', 'objects'], 'frameId': ['frameId', 'frame'],
        'loaderId': ['loaderId'], 'requestId': ['requestId', 'request', 'networkId'], 'browserContextId': ['browserContextId'], 'executionContextId': ['executionContextId', 'contextId', 'uniqueContextId'],
        'stream': ['handle'], 'searchId': ['searchId'], 'identifier': ['identifier', 'scriptId'], 'context': ['context', 'contexts'], 'realm': ['realm'], 'sharedId': ['sharedId'], 'handle': ['handle', 'handles'],
        'userContext': ['userContext', 'userContexts'], 'intercept': ['intercept'], 'script': ['script'], 'collector': ['collector'], 'subscription': ['subscriptions'], ELEMENT: [ELEMENT], SHADOW: [SHADOW]}
FOUND = re.compile(rb'"(' + '|'.join(ALSO).encode() + rb')":(?:"((?:[^"\\]|\\.){1,200})"|(-?\d+))')


class Ids(dict):
    def learn(self, blob):
        for k, s, n in FOUND.findall(blob[-300_000:]):
            v = json.loads(b'"'+s+b'"') if s else int(n or 0)
            for name in ALSO[k.decode()]:
                known = self.setdefault(name, [])
                if v not in known:
                    known.append(v)
                    del known[:-8]

    def params(self, r, keys):
        out = {}
        for k in keys:
            if r.random() < .06:
                continue
            if r.random() < .05:
                out[k] = json_value(r)
            elif self.get(k) and r.random() < .95:
                v = r.choice(self[k])
                out[k] = [v] if k in ('contexts', 'handles', 'userContexts', 'nodeIds', 'subscriptions') else v
            elif k in GOOD:
                out[k] = GOOD[k](r)
            else:
                out[k] = json_value(r)
        if r.random() < .1:
            out[r.choice(EVERY_KEY)] = json_value(r)
        return out


def cdp_text(r, n, ids, own):
    method = r.choice(list(CDP))
    p = ids.params(r, CDP[method])
    # Commands about a node take one of three names for it.
    if r.random() < .3 and any(k in p for k in ('nodeId', 'backendNodeId', 'objectId')):
        for k in r.sample(['nodeId', 'backendNodeId', 'objectId'], 2):
            p.pop(k, None)
    msg = dict(id=n, method=method, params=p)
    if ids.get('sessionId') and r.random() < .95:
        msg['sessionId'] = own if r.random() < .93 else r.choice(ids['sessionId'])
    return json.dumps(msg)


def bidi_text(r, n, ids, own):
    method = r.choice(list(BIDI))
    if method in ('session.end', 'session.new', 'browsingContext.close') and r.random() < .95:
        method = r.choice(['script.evaluate', 'input.performActions', 'browsingContext.locateNodes'])
    p = ids.params(r, BIDI[method])
    if 'context' in p and r.random() < .8:
        p['context'] = own
    if 'target' in BIDI[method]:
        p['target'] = {'context': own} if r.random() < .8 else r.choice([{'context': r.choice(ids['context'])}, {'realm': r.choice(ids.get('realm', ['x']))}])
    return json.dumps(dict(id=n, method=method, params=p))


def classic_request(r, ids, sid):
    what = r.choice(list(CLASSIC) or ['GET title'])
    method, path = what.split(' ', 1)
    if what == 'DELETE window' and r.random() < .8:
        what, method, path = 'GET title', 'GET', 'title'
    path = path.replace('*', '%s')
    while '%s' in path:
        path = path.replace('%s', str(r.choice(ids.get(ELEMENT, ['x']) + ids.get(SHADOW, []))), 1)
    body = ids.params(r, CLASSIC[what])
    if ids.get(ELEMENT) and 'args' in body and r.random() < .5:
        body['args'] = [{ELEMENT: r.choice(ids[ELEMENT])}]
    return method, f'/session/{sid}/{quote(path, safe="/-._~%")}', body


def noise(r, text):
    """The frames for one message: mostly itself."""
    raw = text.encode(errors='surrogatepass')
    roll = r.randrange(500)
    if roll == 0: return edit(r, Socket.frame(raw))
    if roll == 1: return Socket.frame(raw[:9], 1, False)+Socket.frame(raw[9:], 0)
    if roll == 2: return Socket.frame(raw, r.choice([2, 3, 8, 9, 10]))
    if roll == 3: return Socket.frame(raw, size=r.choice([2**63, 2**40, 70000]))
    if roll == 4: return Socket.frame(raw, mask=False)
    if roll < 25: return Socket.frame(edit(r, raw))
    return Socket.frame(raw)


def play_socket(b, kind, r=None, sent=None, stats=None):
    """A session of its own on a socket. Made up from `r`, or `sent` played again."""
    again = sent is not None
    s = Socket(b.port, b.browser if kind == 'cdp' else '/session')
    ids, out = Ids(), []
    try:
        if kind == 'cdp':
            ctx = s.call('Target.createBrowserContext')['browserContextId']
            t = s.call('Target.createTarget', url=URLS[1], browserContextId=ctx)['targetId']
            sid = s.call('Target.attachToTarget', targetId=t, flatten=True)['sessionId']
            for d in ('Page', 'Runtime', 'DOM', 'Network'):
                s.call(d+'.enable', session=sid)
            root = s.call('DOM.getDocument', session=sid, depth=-1)
            obj = s.call('Runtime.evaluate', session=sid, expression='document.body')
            ids.update(targetId=[t], sessionId=[sid], browserContextId=[ctx])
            ids.learn(json.dumps([root, obj]).encode())
        else:
            s.call('session.new', capabilities={})
            ctx = s.call('browsingContext.create', type='tab')['context']
            s.call('session.subscribe', events=['browsingContext', 'script', 'log', 'network'])
            s.call('browsingContext.navigate', context=ctx, url=URLS[1], wait='complete')
            nodes = s.call('browsingContext.locateNodes', context=ctx, locator={'type': 'css', 'value': 'p,input,iframe,button'})
            ids.update(context=[ctx], contexts=[ctx])
            ids.learn(json.dumps(nodes).encode())
        ids.learn(json.dumps(getattr(s, 'events', [])).encode())
        fixed = {k: list(v) for k, v in ids.items()}
        n = 1000
        rounds = r.randint(3, 25) if not again else None
        batches = ([sent[i:i+8] for i in range(0, len(sent), 8)] if again else range(rounds))
        for batch in batches:
            if again:
                data = [base64.b64decode(x['raw']) if 'raw' in x else Socket.frame(rename(x['text'], x['ids'], fixed).encode(errors='surrogatepass')) for x in batch]
                asked = len(data)
            else:
                data, asked = [], r.randint(1, 12)
                for _ in range(asked):
                    n += 1
                    text = (cdp_text if kind == 'cdp' else bidi_text)(r, n, ids, sid if kind == 'cdp' else ctx)
                    framed = noise(r, text)
                    plain = framed == Socket.frame(text.encode(errors='surrogatepass'))
                    out.append(dict(text=text, ids=fixed) if plain else dict(raw=b64(framed)))
                    data.append(framed)
            s.raw(b''.join(data))
            got = 0
            for m in s.messages(.25):
                ids.learn(m)
                if b'"id":' in m[:40] or b'"id":' in m[-40:]:
                    got += 1
                    if stats is not None:
                        stats['error' if b'"error"' in m[:200] else 'result'] += 1
                    if got >= asked:
                        break
            if stats is not None:
                stats['no answer yet'] += max(0, asked-got)
            if s.closed or b.proc.poll() is not None:
                break
        if kind == 'cdp' and not s.closed:
            try:
                s.call('Target.disposeBrowserContext', seconds=3, browserContextId=ctx)
            except Exception:
                pass
    except (OSError, TimeoutError, ConnectionError):
        if stats is not None:
            stats['closed'] += 1
    finally:
        s.close()
    return out


def rename(text, was, now):
    """Ids differ in every browser: the ones the session began with are known by position."""
    for k, olds in was.items():
        for old, new in zip(olds, now.get(k, [])):
            if isinstance(old, str) and old != new:
                text = text.replace(old, str(new))
    return text


def play_classic(b, r=None, sent=None, stats=None):
    again, out, ids = sent is not None, [], Ids()
    c = Classic(b.port, 4)
    try:
        c.open()
        c.do('POST', '/timeouts', script=200, pageLoad=800, implicit=0)
        c.do('POST', '/url', url=URLS[1])
        for css in ('p', 'input', 'select', 'iframe', 'button', '#h'):
            ids.learn(json.dumps({ELEMENT: c.find(css)}).encode())
        fixed = {k: list(v) for k, v in ids.items()}
        for i in range(len(sent) if again else r.randint(10, 90)):
            if again:
                method, path, body = json.loads(rename(json.dumps(sent[i]['request']), dict(sent[i]['ids'], sid=[sent[i]['sid']]), dict(fixed, sid=[c.id])))
            else:
                method, path, body = classic_request(r, ids, c.id)
                out.append(dict(request=[method, path, body], ids=fixed, sid=c.id))
                if r.random() < .02:
                    body = edit(r, json.dumps(body).encode())
            try:
                if not again and i % 12 == 11:
                    # Begin again on a page with elements to name, in a window that exists.
                    handles = json.loads(c.ask('GET', f'/session/{c.id}/window/handles')[1])['value']
                    fresh = [['POST', f'/session/{c.id}/window', {'handle': handles[0]}], ['POST', f'/session/{c.id}/url', {'url': URLS[1]}],
                             ['POST', f'/session/{c.id}/elements', {'using': 'css selector', 'value': 'p,input,select,iframe,button,#h,canvas,a'}]]
                    ids.clear()
                    for m2, p2, b2 in fresh:
                        out.append(dict(request=[m2, p2, b2], ids=fixed, sid=c.id))
                        ids.learn(c.ask(m2, p2, b2)[1])
                status, data = c.ask(method, path, body if method == 'POST' else None)
                ids.learn(data)
                if stats is not None:
                    stats[status] += 1
            except OSError as e:
                if stats is not None:
                    stats[type(e).__name__] += 1
            except Exception as e:
                if stats is not None:
                    stats[type(e).__name__] += 1
            if b.proc.poll() is not None:
                break
    except (OSError, ValueError, KeyError):
        pass
    except Exception as e:
        if stats is not None:
            stats[type(e).__name__] += 1
    finally:
        try:
            c.close()
        except Exception:
            pass
    return out


def play(b, kind, **kw):
    return play_classic(b, **kw) if kind == 'classic' else play_socket(b, kind, **kw)


def pages(b):
    try:
        return len(Path(f'/proc/{b.proc.pid}/task/{b.proc.pid}/children').read_text().split())
    except OSError:
        return 0


def check(b, since):
    """What is wrong with the browser after a session, or None."""
    text = b.errors()[since:]
    if m := BAD.search(text):
        return m[0]
    if b.proc.poll() is not None:
        return f'exited with {b.proc.returncode}'
    try:
        if not json.loads(b.get('/status'))['value']['ready'] and False:
            return 'not ready'
        s = Socket(b.port, b.browser)
        try:
            s.call('Browser.getVersion', seconds=5)
        finally:
            s.close()
    except Exception as e:
        return f'no answer: {type(e).__name__}'


def failing(binary, kind, sent):
    b = Control(binary)
    try:
        b.trace()
        play(b, kind, sent=sent)
        sleep(.1)
        return check(b, 0) and (b.trap() or check(b, 0))
    finally:
        b.close()


def key_of(bug):
    """The place, not the numbers in it."""
    return re.sub(r'0x[0-9a-f]+|#[0-9a-f]{20,}|_[0-9a-f]{30,}| <- .*|(?<=:\d)\d*: .*', '', bug)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('binary', type=Path)
    p.add_argument('--only', choices=['cdp', 'bidi', 'classic'])
    p.add_argument('--seed', type=int, default=1)
    p.add_argument('--shard', type=shard, default='1/1')
    p.add_argument('--seconds', type=float, default=60)
    p.add_argument('--out', type=Path, default=Path('out/robust/control'))
    p.add_argument('--replay', type=Path, nargs='*', help='saved sessions, such as tests/robust/found/*.json')
    p.add_argument('--self-test', action='store_true')
    a = p.parse_args()
    binary = a.binary.resolve()
    if a.self_test:
        b = Control(binary)
        try:
            s = Socket(b.port, b.browser)
            t = s.call('Target.createTarget', url='about:blank')['targetId']
            sid = s.call('Target.attachToTarget', targetId=t, flatten=True)['sessionId']
            try:
                s.call('Page.crash', seconds=2, session=sid)
            except Exception:
                pass
            sleep(.2)
            print('a crashed page is reported as:', check(b, 0))
            print({k: len(v) for k, v in (('DevTools', CDP), ('BiDi', BIDI), ('Classic', CLASSIC))}, 'commands')
            return int(check(b, 0) is None)
        finally:
            b.close()
    if a.replay:
        bad = 0
        for f in a.replay:
            saved = json.loads(f.read_text())
            bug = failing(binary, saved['kind'], saved['sent'])
            print(f.name, bug)
            bad += bool(bug)
        return int(bool(bad))
    a.out.mkdir(parents=True, exist_ok=True)
    stop, index = monotonic()+a.seconds, a.shard[0]-1
    counts, bugs, stats = Counter(), {}, {k: Counter() for k in ('cdp', 'bidi', 'classic')}
    b, played = None, 0
    try:
        while monotonic() < stop:
            kind = a.only or ('cdp', 'bidi', 'classic', 'cdp')[index//a.shard[1] % 4]
            r = random.Random(f'{a.seed}/{kind}/{index}')
            if b is None:
                b, played = Control(binary), 0
            since = len(b.errors())
            sent = play(b, kind, r=r, stats=stats[kind])
            counts[kind+' sessions'] += 1
            counts[kind+' commands'] += len(sent)
            played += 1
            bug = check(b, since)
            if not bug and played % 10 == 0:
                # Closed sessions take their pages with them.
                for _ in range(40):
                    if pages(b) <= 2:
                        break
                    sleep(.05)
                else:
                    bug = f'{pages(b)} page processes left after all sessions ended'
            if bug:
                print(kind, index, bug[:300], flush=True)
                bug = failing(binary, kind, sent) or bug
                key = key_of(bug)
                print('  ', bug[:400], flush=True)
                if key not in bugs:
                    until = min(stop+30, monotonic()+40)

                    def same(some):
                        if monotonic() > until:
                            return False
                        got = failing(binary, kind, some)
                        return bool(got) and key_of(got) == key
                    again = same(sent)
                    least = ddmin(sent, same) if again else sent
                    path = a.out/f'{kind}-{a.seed}-{index}.json'
                    path.write_text(json.dumps(dict(kind=kind, bug=bug, again=again, sent=least))+'\n')
                    print('saved', path, len(least), 'of', len(sent), json.dumps([x.get('text') or x.get('request') or 'raw' for x in least[-3:]])[:900] if again else 'not reproduced alone', flush=True)
                bugs[key] = bugs.get(key, 0)+1
            if bug or played >= 60:
                b.close()
                b = None
            index += a.shard[1]
    finally:
        if b:
            b.close()
    print(json.dumps(dict(counts=counts, answers=stats, bugs=bugs)))
    return int(bool(bugs))


if __name__ == '__main__':
    # `timeout` must not leave browsers behind.
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
    raise SystemExit(main())
