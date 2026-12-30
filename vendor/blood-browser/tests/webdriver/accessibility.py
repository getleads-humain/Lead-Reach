"""The native locator and CDP bridge must agree on accessible name and role."""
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

    def send(command, error=None, **params):
        nonlocal seq
        seq += 1
        ws.send(json.dumps(dict(id=seq, method=command, params=params)))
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

    try:
        tab = driver.current_window_handle
        driver.get('data:text/html,<button aria-label="Share">Go</button><button hidden aria-label="Share">No</button>')
        locate = dict(type='accessibility', value=dict(name='Share', role='button'))
        nodes = send('browsingContext.locateNodes', context=tab, locator=locate)['nodes']
        assert len(nodes) == 1, nodes
        assert nodes[0]['value']['localName'] == 'button'
        session = send('goog:cdp.getSession', context=tab)['session']
        tree = send('goog:cdp.sendCommand', session=session, method='Accessibility.getFullAXTree', params={})
        buttons = [n for n in tree['result']['nodes'] if n['role']['value'] == 'button' and not n['ignored']]
        assert len(buttons) == 1 and buttons[0]['name']['value'] == 'Share', buttons
        expr = """(() => {
            const host = document.createElement('div');
            const root = host.attachShadow({mode:'closed'});
            root.innerHTML = '<button>Hidden</button>';
            document.body.appendChild(host);
            return host;
        })()"""
        target = dict(context=tab)
        host = send('script.evaluate', expression=expr, target=target, awaitPromise=False,
                    serializationOptions=dict(maxDomDepth=1, includeShadowTree='all'))['result']
        root = host['value']['shadowRoot']
        assert root['value']['mode'] == 'closed' and len(root['value']['children']) == 1
        button = root['value']['children'][0]
        assert button['value']['localName'] == 'button' and 'children' not in button['value']
        locator = dict(type='css', value='button')
        start = [dict(sharedId=root['sharedId'])]
        result = send('browsingContext.locateNodes', context=tab, locator=locator, startNodes=start)
        assert result['nodes'][0]['sharedId'] == button['sharedId']
        driver.get('data:text/html,<div>go<span><strong>Here</strong></span><span>HERE</span></div>')
        text = dict(type='innerText', ignoreCase=True, matchType='partial', value='her')
        def tags(**options):
            result = send('browsingContext.locateNodes', context=tab, locator={**text, **options})
            return [n['value']['localName'] for n in result['nodes']]
        assert tags() == ['strong', 'span']
        assert tags(maxDepth=2) == ['div']
        print('BiDi accessibility, AX bridge, inner text and closed shadow handles: passed')
    finally:
        ws.close()


opts = webdriver.ChromeOptions()
opts.add_argument('--headless')
opts.add_argument('--no-sandbox')
opts.enable_bidi = True
with webdriver.Chrome(service=Service(str(Path(sys.argv[1]).resolve())), options=opts) as session:
    exercise(session)
