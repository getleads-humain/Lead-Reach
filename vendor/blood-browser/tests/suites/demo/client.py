"""One shop visit through either Python Playwright API or Selenium Python."""
import asyncio
import inspect
import os
from pathlib import Path

env = os.environ
binary, site, flow = [env[k] for k in ('BINARY', 'SITE', 'FLOW')]
order = Path(env['FILE'])
receipt = order.with_name('receipt.txt')


async def call(method, *args):
    value = method(*args)
    return await value if inspect.isawaitable(value) else value


async def visit(browser):
    p = await call(browser.new_page)
    await call(p.goto, site)
    if flow == 'checkout':
        await call(p.fill, '#name', 'ada')
        await call(p.fill, '#pin', '123')
        await call(p.click, '#login')
        await call(p.fill, '#q', 'tea')
        for s in ('#find', '#add', '#pay'):
            await call(p.click, s)
        assert await call(p.text_content, '#paid') == 'Paid $4'
    elif flow == 'history':
        await call(p.click, '#next')
        assert p.url == site + 'offers'
        await call(p.go_back)
        assert await call(p.title) == 'Store'
    elif flow == 'scroll':
        for n in (1, 2):
            await call(p.evaluate, 'window.scrollTo(0,document.body.scrollHeight)')
            await call(p.wait_for_selector, f'#batch{n}')
    elif flow == 'frame':
        button = p.frame_locator('#frame').locator('#claim')
        await call(button.click)
        assert await call(button.text_content) == 'Claimed'
    elif flow in ('files', 'popup'):
        events = []
        p.on('download' if flow == 'files' else 'popup', events.append)
        if flow == 'files':
            await call(p.set_input_files, '#file', order)
            await call(p.click, '#send')
            await call(p.click, '#download')
        else:
            await call(p.click, '#help')
        while not events:
            await call(p.wait_for_timeout, 25)
        if flow == 'files':
            await call(events[0].save_as, receipt)
        else:
            await call(events[0].wait_for_selector, '#support')
            assert await call(events[0].title) == 'Support'
            await call(events[0].close)
            assert await call(p.title) == 'Store'
    else:
        raise ValueError(flow)


async def asynchronous():
    from playwright.async_api import async_playwright
    async with async_playwright() as pw:
        async with await pw.chromium.launch(executable_path=binary) as browser:
            await visit(browser)


def webdriver():
    from selenium import webdriver
    from selenium.webdriver.chrome.service import Service
    from selenium.webdriver.support.ui import WebDriverWait
    options = webdriver.ChromeOptions()
    options.binary_location = binary
    options.add_argument('--headless')
    options.add_experimental_option('prefs', {'download.default_directory': str(order.parent)})
    with webdriver.Chrome(service=Service(env['DRIVER']), options=options) as d:
        d.implicitly_wait(3)
        d.get(site)

        def el(name):
            return d.find_element('id', name)

        if flow == 'checkout':
            el('name').send_keys('ada')
            el('pin').send_keys('123')
            el('login').click()
            el('q').send_keys('tea')
            for name in ('find', 'add', 'pay'):
                el(name).click()
            assert el('paid').text == 'Paid $4'
        elif flow == 'scroll':
            for n in (1, 2):
                d.execute_script('window.scrollTo(0,document.body.scrollHeight)')
                el(f'batch{n}')
        elif flow == 'history':
            el('next').click()
            assert d.current_url == site + 'offers'
            d.back()
            assert d.title == 'Store'
        elif flow == 'files':
            el('file').send_keys(str(order))
            el('send').click()
            el('download').click()
            WebDriverWait(d, 5).until(lambda _: receipt.exists())
        elif flow == 'popup':
            parent = d.current_window_handle
            el('help').click()
            tab = WebDriverWait(d, 5).until(lambda d: set(d.window_handles) - {parent})
            d.switch_to.window(tab.pop())
            # The handle can appear while the new tab still shows about:blank.
            assert el('support').text == 'Returns'
            assert d.title == 'Support'
            d.close()
            d.switch_to.window(parent)
            assert d.title == 'Store'
        elif flow == 'frame':
            d.switch_to.frame(el('frame'))
            el('claim').click()
            assert el('claim').text == 'Claimed'
            d.switch_to.default_content()
        else:
            raise ValueError(flow)


if env['CLIENT'] == 'python-async':
    asyncio.run(asynchronous())
elif env['CLIENT'] == 'python-sync':
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw, pw.chromium.launch(executable_path=binary) as browser:
        # All calls in the sync variant complete without suspending.
        try:
            visit(browser).send(None)
        except StopIteration:
            pass
else:
    webdriver()
