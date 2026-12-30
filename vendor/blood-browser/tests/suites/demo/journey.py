"""One plan across both Python Playwright APIs and both Selenium transports."""
import asyncio
import inspect
import json
import os
from pathlib import Path
import time

env = os.environ
binary, site, client = [env[k] for k in ('BINARY', 'SITE', 'CLIENT')]
file = Path(env['FILE'])
receipt = file.with_name('receipt.txt')


def steps():
    for step in json.loads(env['STEPS']):
        print(step, flush=True)
        action, _, rest = step.partition(' ')
        name, _, value = rest.partition(' ')
        yield action, name, value


async def call(method, *args):
    v = method(*args)
    return await v if inspect.isawaitable(v) else v


async def play(browser):
    p = home = await call(browser.new_page)
    await call(p.goto, site + 'market')
    for op, name, value in steps():
        selector = '#' + name
        if op == 'fill':
            await call(p.fill, selector, value)
        elif op == 'text':
            for _ in range(80):
                actual = await call(p.text_content, selector)
                if actual == value:
                    break
                await call(home.wait_for_timeout, 40)
            assert actual == value, actual
        elif op == 'path':
            await call(p.wait_for_url, site + name[1:])
        elif op == 'back':
            await call(p.go_back)
        elif op == 'forward':
            await call(p.go_forward)
        elif op == 'reload':
            await call(p.reload)
        elif op == 'visit':
            await call(p.goto, site + name)
        elif op in ('bottom', 'top'):
            await call(p.evaluate, scroll(op))
        elif op == 'upload':
            await call(p.set_input_files, selector, file)
        elif op in ('download', 'open'):
            events = []
            p.once('popup' if op == 'open' else op, events.append)
            await call(p.click, selector)
            while not events:
                await call(home.wait_for_timeout, 30)
            if op == 'open':
                p = events[0]
            else:
                await call(events[0].save_as, receipt)
        elif op == 'close':
            await call(p.close)
            p = home
        elif op == 'frame':
            p = await call((await call(home.query_selector, '#frame')).content_frame)
        elif op == 'parent':
            p = home
        else:
            await call(p.click, '#' + op)


def scroll(op):
    return 'window.scrollTo(0,document.body.scrollHeight)' if op == 'bottom' else 'window.scrollTo(0,0)'


async def asynchronous():
    from playwright.async_api import async_playwright
    async with async_playwright() as pw:
        async with await pw.chromium.launch(executable_path=binary) as browser:
            await play(browser)


def until(test):
    for _ in range(100):
        v = test()
        if v:
            return v
        time.sleep(.04)
    raise TimeoutError('condition not met')


def classic(d):
    d.implicitly_wait(3)
    d.get(site + 'market')
    home = d.current_window_handle

    def element(name):
        return d.find_element('id', name)

    for op, name, value in steps():
        if op == 'fill':
            element(name).clear()
            element(name).send_keys(value)
        elif op == 'text':
            until(lambda: element(name).text == value)
        elif op == 'path':
            until(lambda: d.current_url == site + name[1:])
        elif op == 'back':
            d.back()
        elif op == 'forward':
            d.forward()
        elif op == 'reload':
            d.refresh()
        elif op == 'visit':
            d.get(site + name)
        elif op in ('bottom', 'top'):
            d.execute_script(scroll(op))
        elif op == 'upload':
            element(name).send_keys(str(file))
        elif op == 'download':
            element(name).click()
            until(receipt.exists)
        elif op == 'open':
            element(name).click()
            d.switch_to.window(until(lambda: set(d.window_handles) - {home}).pop())
        elif op == 'close':
            d.close()
            d.switch_to.window(home)
        elif op == 'frame':
            d.switch_to.frame(element('frame'))
        elif op == 'parent':
            d.switch_to.default_content()
        else:
            element(op).click()


def bidi(d):
    # After session creation all actions and checks go through the Selenium
    # BiDi connection, including child frames. No classic locator fallback.
    from selenium.webdriver.common.bidi.common import command_builder
    from selenium.common.exceptions import WebDriverException
    bc = d.browsing_context
    home = context = bc.get_tree()[0].context

    def evaluate(expression):
        response = bc.conn.execute(command_builder('script.evaluate', dict(
            expression=expression, target=dict(context=context), awaitPromise=True)))
        if response['type'] != 'success':
            raise RuntimeError(response)
        return response['result'].get('value')

    def element(name):
        # A click can return between document destruction and the next
        # execution context. Poll only the read, never repeat the action.
        def lookup():
            try:
                return bc.locate_nodes(context, dict(type='css', value='#' + name))
            except WebDriverException as e:
                if 'Cannot find context with specified id' not in str(e):
                    raise
                return None
        nodes = until(lookup)
        return dict(sharedId=nodes[0]['sharedId'])

    def perform(kind, actions):
        bc.conn.execute(command_builder('input.performActions', dict(
            context=context, actions=[dict(type=kind, id=kind, actions=actions)])))

    def click(name):
        origin = dict(type='element', element=element(name))
        perform('pointer', [dict(type='pointerMove', x=0, y=0, origin=origin, duration=0),
                            dict(type='pointerDown', button=0), dict(type='pointerUp', button=0)])

    bc.navigate(context, site + 'market', wait='complete')
    for op, name, value in steps():
        if op == 'fill':
            click(name)
            # Select all to replace a previous query.
            keys = [('Down', '\ue009'), ('Down', 'a'), ('Up', 'a'), ('Up', '\ue009')]
            keys += [(direction, c) for c in value for direction in ('Down', 'Up')]
            perform('key', [dict(type='key' + direction, value=c) for direction, c in keys])
        elif op == 'text':
            element(name)
            until(lambda: evaluate(f"document.getElementById('{name}').textContent") == value)
        elif op == 'path':
            until(lambda: evaluate('location.pathname') == name)
        elif op in ('back', 'forward'):
            bc.traverse_history(context, -1 if op == 'back' else 1)
        elif op == 'reload':
            bc.reload(context, wait='complete')
        elif op == 'visit':
            bc.navigate(context, site + name, wait='complete')
        elif op in ('bottom', 'top'):
            evaluate(scroll(op))
        elif op == 'upload':
            d.input.set_files(context, element(name), [str(file)])
        elif op == 'download':
            click(name)
            until(receipt.exists)
        elif op == 'open':
            click(name)
            context = until(lambda: [t.context for t in bc.get_tree() if t.context != home])[0]
        elif op == 'close':
            bc.close(context)
            context = home
        elif op == 'frame':
            context = until(lambda: bc.get_tree(root=home)[0].children)[0].context
        elif op == 'parent':
            context = home
        else:
            click(op)


def selenium():
    from selenium import webdriver
    from selenium.webdriver.chrome.service import Service
    options = webdriver.ChromeOptions()
    options.binary_location = binary
    options.add_argument('--headless')
    options.add_experimental_option('prefs', {'download.default_directory': str(file.parent)})
    if client == 'selenium-bidi':
        options.enable_bidi = True
    with webdriver.Chrome(service=Service(env['DRIVER']), options=options) as d:
        (bidi if client == 'selenium-bidi' else classic)(d)


if client == 'python-async':
    asyncio.run(asynchronous())
elif client == 'python-sync':
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw, pw.chromium.launch(executable_path=binary) as browser:
        # A sync plan never suspends in call().
        try:
            play(browser).send(None)
        except StopIteration:
            pass
        else:
            raise RuntimeError('unexpected async operation')
else:
    selenium()
