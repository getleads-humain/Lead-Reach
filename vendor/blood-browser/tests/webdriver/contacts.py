"""Use unmodified BiDi input commands on the same tab as classic script."""
import json
from pathlib import Path
import sys
import websocket
from selenium import webdriver
from selenium.webdriver.chrome.service import Service


def pointer(name, *actions):
    return dict(type='pointer', id=name, parameters=dict(pointerType='touch'), actions=list(actions))


def move(x, y):
    return dict(type='pointerMove', x=x, y=y)


def exercise(driver):
    driver.get('data:text/html,<style>body{margin:0}</style><button style="width:80px;height:80px">Tap</button>')
    tab = driver.current_window_handle
    ws = websocket.create_connection(driver.capabilities['webSocketUrl'], timeout=6, suppress_origin=True)
    seq = 0

    def send(method, **params):
        nonlocal seq
        seq += 1
        ws.send(json.dumps(dict(id=seq, method=method, params=params)))
        answer = json.loads(ws.recv())
        assert answer['id'] == seq and answer['type'] == 'success', answer
        return answer['result']

    def perform(*sources):
        send('input.performActions', context=tab, actions=list(sources))

    try:
        driver.execute_script('''
          window.log = [];
          for (const type of ['pointerdown','pointermove','pointerup','touchstart','touchmove','touchend','click']) {
            window.addEventListener(type, e => {
              if (e.touches) {
                log.push([e.type,Array.from(e.touches, t=>t.clientX),e.targetTouches.length,e.changedTouches[0].clientX]);
              } else {
                log.push([e.type,e.pointerType,e.clientX,e.isPrimary,e.pointerId,e.isTrusted]);
              }
            });
          }
        ''')
        down = dict(type='pointerDown', button=0, pressure=0.5)
        up = dict(type='pointerUp', button=0)
        perform(pointer('a', move(40, 35), down), pointer('b', move(140, 35), down))
        perform(pointer('a', move(45, 37)))
        perform(pointer('b', move(150, 40)))
        perform(pointer('a', up), pointer('b', up))
        events = driver.execute_script('return log')
        pointers = [e for e in events if e[0].startswith('pointer')]
        assert [p[:4] for p in pointers] == [
            ['pointerdown','touch',40,True], ['pointerdown','touch',140,False],
            ['pointermove','touch',45,True], ['pointermove','touch',150,False],
            ['pointerup','touch',45,True], ['pointerup','touch',150,False]], events
        assert all(e[5] for e in pointers)
        assert len(set(e[4] for e in pointers)) == 2
        touches = [e for e in events if e[0].startswith('touch')]
        assert touches[1] == ['touchstart',[40,140],1,140], touches
        assert touches[3] == ['touchmove',[45,150],1,150], touches
        assert touches[-1] == ['touchend',[],0,150], touches
        assert not any(e[0] == 'click' for e in events)
        driver.execute_script('log.length=0')
        perform(pointer('a',move(25,30),down,up))
        assert driver.execute_script('return log[log.length-1].slice(0,3)') == ['click','touch',25]
        send('input.releaseActions', context=tab)
        # Check cancellation across source types, not just within a key list.
        driver.execute_script("""
            window.cancelLog = [];
            addEventListener('keyup', e => cancelLog.push(e.code));
            addEventListener('mouseup', e => cancelLog.push([e.button, e.detail]));
        """)
        def key(k):
            return dict(type='keyDown', value=k)
        def button(b):
            return dict(type='pointerDown', button=b)
        perform(dict(type='key', id='keyboard', actions=[key('a'), key('b'), key('b')]))
        perform(dict(type='pointer', id='mouse', actions=[move(25, 30), button(0), button(1), button(2)]))
        send('input.releaseActions', context=tab)
        assert driver.execute_script('return cancelLog') == [[2, 1], [1, 0], [0, 0], 'KeyB', 'KeyA']
        print('Two touch sources, independent movement, release and tap: passed')
    finally:
        ws.close()


opts = webdriver.ChromeOptions()
opts.add_argument('--headless')
opts.add_argument('--no-sandbox')
opts.enable_bidi = True
with webdriver.Chrome(service=Service(str(Path(sys.argv[1]).resolve())), options=opts) as session:
    exercise(session)
