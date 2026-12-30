"""User-context policy, events and the override cascade, all through BiDi."""
import json
from pathlib import Path
import sys
import websocket
from selenium import webdriver
from selenium.webdriver.chrome.service import Service


def exercise(driver):
    ws = websocket.create_connection(driver.capabilities['webSocketUrl'], timeout=7, suppress_origin=True)
    records = []
    seq = 0

    def send(method, error=None, **params):
        nonlocal seq
        seq += 1
        ws.send(json.dumps(dict(id=seq, method=method, params=params)))
        while True:
            msg = json.loads(ws.recv())
            if msg['type'] == 'event':
                records.append(msg)
                continue
            assert msg['id'] == seq, msg
            if error:
                assert msg['type'] == 'error' and msg['error'] == error, msg
                return
            assert msg['type'] == 'success', msg
            return msg['result']

    def evaluate(tab, expression='navigator.maxTouchPoints'):
        answer = send('script.evaluate', target=dict(context=tab), expression=expression, awaitPromise=True)
        assert answer['type'] == 'success', answer
        return answer['result']['value']

    def touch(points, **scope):
        send('emulation.setTouchOverride', maxTouchPoints=points, **scope)

    try:
        main = driver.current_window_handle
        graph = evaluate(main, r'''(() => {
            let reads = 0;
            const key = {get value(){ return ++reads }};
            return [key, new Map([['k', key]]), () => reads, 'a\u0000b'];
        })()''')
        assert graph[0]['internalId'] == graph[1]['value'][0][1]['internalId']
        assert 'internalId' not in graph[1]
        assert graph[3]['value'] == 'a\0b'
        cycle = send('script.evaluate', target=dict(context=main),
                     expression='(() => {let a = []; a.push(a); return a})()', awaitPromise=False)['result']
        assert cycle['internalId'] == cycle['value'][0]['internalId']
        assert 'value' not in cycle['value'][0]
        send('browsingContext.setViewport', context=main, viewport={'width': True, 'height': 240},
             error='invalid argument')
        send('browsingContext.setViewport', context=main, userContexts=['default'],
             viewport=None, error='invalid argument')
        cookie = dict(name='example', domain='example.test', sameSite='default', value=dict(type='string', value='value'))
        send('storage.setCookie', cookie=cookie)
        send('storage.deleteCookies', filter=True, error='invalid argument')
        send('storage.getCookies', filter=dict(secure=1), error='invalid argument')
        assert send('storage.getCookies', filter=dict(name='example'))['cookies'][0]['sameSite'] == 'default'
        # Page script suppression must not also kill the automation realm.
        marker = 'data:text/html,<script>globalThis.pageMarker=37</script>'
        for enabled, expected in ((False, 0), (None, 37)):
            send('emulation.setScriptingEnabled', contexts=[main], enabled=enabled)
            send('browsingContext.navigate', context=main, url=marker, wait='complete')
            assert evaluate(main, 'globalThis.pageMarker || 0') == expected
            assert evaluate(main, """(() => {
                const node = document.createElement('noscript');
                node.innerHTML = '<p>fallback</p>';
                return node.childElementCount;
            })()""") == (1 if enabled is False else 0)
        for name, minutes in [('GMT+03:30', -210), ('-07:42', 462), ('America/Buenos_Aires', 180), (None, 0)]:
            send('emulation.setTimezoneOverride', contexts=[main], timezone=name)
            assert evaluate(main, 'new Date(1577836800000).getTimezoneOffset()') == minutes
        for bad in ['GMT-24:00', '+10:60', 'Not/A/Zone']:
            send('emulation.setTimezoneOverride', contexts=[main], timezone=bad, error='invalid argument')
            assert evaluate(main, 'new Date().getTimezoneOffset()') == 0
        send('emulation.setTimezoneOverride', contexts=[main], timezone=None)
        for expression, error in [
                ('document', 'no such element'),
                ('document.createTextNode("plain")', 'no such element'),
                ('document.createElement("button")', 'unable to set file input'),
                ('Object.assign(document.createElement("input"), {type:"file",disabled:true})',
                 'unable to set file input')]:
            node = send('script.evaluate', target=dict(context=main),
                        expression=expression, awaitPromise=False)['result']
            send('input.setFiles', context=main, element=dict(sharedId=node['sharedId']), files=[], error=error)
        initial = evaluate(main)
        create = 'browser.createUserContext'
        send(create, acceptInsecureCerts='bad', error='invalid argument')
        send(create, proxy=dict(proxyType='manual', httpProxy='host/path'), error='invalid argument')
        user = send(create, acceptInsecureCerts=True, unhandledPromptBehavior=dict(confirm='dismiss'))['userContext']
        send('session.subscribe', events=['browsingContext.contextCreated', 'browsingContext.userPromptOpened'],
             userContexts=[user])
        assert not records, records
        partition = dict(type='storageKey', userContext=user)
        assert not send('storage.getCookies', partition=partition)['cookies']
        script = send('script.addPreloadScript', userContexts=[user],
                      functionDeclaration='() => {globalThis.mark = 92;}')['script']
        touch(4, userContexts=[user])
        send('browsingContext.setViewport', userContexts=[user], viewport={'width': 433, 'height': 321})
        send('browsingContext.setViewport', userContexts=[user], devicePixelRatio=2)
        tab = send('browsingContext.create', type='tab', userContext=user)['context']
        assert evaluate(tab, 'innerWidth + ":" + innerHeight + ":" + devicePixelRatio') == '433:321:2'
        assert evaluate(tab) == 4 and evaluate(main) == initial
        touch(8, contexts=[tab])
        touch(6)
        other = send('browsingContext.create', type='window', userContext=user)['context']
        assert [evaluate(t) for t in (main, tab, other)] == [6, 8, 4]
        touch(None, contexts=[tab])
        assert evaluate(tab) == 4
        touch(None, userContexts=[user])
        assert evaluate(tab) == 6
        touch(None)
        assert evaluate(tab) == initial and evaluate(main) == initial
        for t in (main, tab, other):
            send('browsingContext.navigate', context=t, url='data:text/html,<title>test</title>', wait='complete')
            assert evaluate(t, 'globalThis.mark || 0') == (0 if t == main else 92)
        send('script.removePreloadScript', script=script)
        send('script.removePreloadScript', script=script, error='no such script')
        send('browsingContext.navigate', context=tab, url='data:text/html,<p>new document</p>', wait='complete')
        assert evaluate(tab, 'typeof globalThis.mark') == 'undefined'
        result = evaluate(tab, 'confirm("user policy")')
        assert result is False
        assert records[-1]['params']['handler'] == 'dismiss', records
        assert [m['params']['context'] for m in records
                if m['method'].endswith('.contextCreated')] == [tab, other], records
        send('emulation.setLocaleOverride', locale='en--GB', contexts=[tab], error='invalid argument')
        evaluate(tab, '''(window.historyOfLink = [],
            ['offline','online'].forEach(name => addEventListener(name, e =>
                historyOfLink.push([e.type,e.isTrusted,navigator.onLine].join(':')))), true)''')
        for state in [dict(type='offline'), dict(type='offline'), None]:
            send('emulation.setNetworkConditions', contexts=[tab], networkConditions=state)
        assert evaluate(tab, 'historyOfLink.join()') == 'offline:true:false,online:true:true'
        screen = 'emulation.setScreenOrientationOverride'
        send(screen, contexts=[tab], screenOrientation=dict(natural='portrait', type='landscape-secondary'))
        assert evaluate(tab, 'screen.orientation.type') == 'landscape-secondary'
        assert evaluate(tab, 'screen.orientation.angle') == 270
        send(screen, contexts=[tab], screenOrientation=None)
        send('session.subscribe', events=['browsingContext.contextDestroyed'])
        send('browser.removeUserContext', userContext=user)
        destroyed = [ev['params'] for ev in records if ev['method'].endswith('.contextDestroyed')]
        assert {ctx['context'] for ctx in destroyed} == {tab, other} and all(ctx['children'] == [] for ctx in destroyed), destroyed
        assert [t['context'] for t in send('browsingContext.getTree')['contexts']] == [main]
        print('BiDi user contexts, prompt policy, event scope and emulation: passed')
    finally:
        ws.close()


opts = webdriver.ChromeOptions()
opts.add_argument('--headless')
opts.add_argument('--no-sandbox')
opts.enable_bidi = True
with webdriver.Chrome(service=Service(str(Path(sys.argv[1]).resolve())), options=opts) as session:
    exercise(session)
