"""Public client paths for window, CDP bridge, navigation errors and print."""
import base64
from pathlib import Path
import sys
import socket
from selenium import webdriver
from selenium.common.exceptions import WebDriverException
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.common.action_chains import ActionChains
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys

opts = webdriver.ChromeOptions()
opts.add_argument('--headless')
opts.add_argument('--no-sandbox')
with webdriver.Chrome(service=Service(str(Path(sys.argv[1]).resolve())), options=opts) as d:
    d.get('data:text/html,<title>Test</title><input><ol id=extra itemscope></ol><fieldset disabled><input id=inside></fieldset>')
    d.execute_script("document.body.appendChild(document.createElement('iframe'))")
    frame = d.execute_script("window.frames[0].marker = 14; return window.frames[0]")
    assert d.execute_script("return arguments[0].marker",frame) == 14
    d.execute_script("document.querySelector('input').setAttribute('formnovalidate','')")
    assert d.find_element(By.ID, 'extra').get_dom_attribute('itemscope') == 'true'
    assert d.find_element(By.TAG_NAME, 'input').get_dom_attribute('formnovalidate') == 'true'
    assert not d.find_element(By.ID, 'inside').is_enabled()
    rect = d.find_element(By.TAG_NAME, "input").location_once_scrolled_into_view
    assert "x" in rect and "y" in rect, rect
    assert d.execute_script("return {toJSON(){return [4,5]}}") == [4,5]
    assert d.execute_async_script("arguments[0]({toJSON(){return {ok:true}}})") == {"ok": True}
    d.set_network_conditions(offline=True, latency=50, throughput=1000)
    conditions = d.get_network_conditions()
    assert conditions["download_throughput"] == conditions["upload_throughput"] == 1000
    assert d.execute_script("return navigator.onLine") is False
    d.delete_network_conditions()
    assert d.execute_script("return navigator.onLine") is True
    v = d.execute_cdp_cmd("Runtime.evaluate", {"expression": "document.title"})
    assert v["result"]["value"] == "Test", v
    d.execute_script("window.events=[]; document.addEventListener('keydown',e=>events.push([e.key,e.code,e.location]))")
    ActionChains(d).click(d.find_element(By.TAG_NAME, 'input')).send_keys(Keys.NUMPAD6).perform()
    events = d.execute_script("return events")
    assert events[0] == ["6", "Numpad6", 3], events
    d.execute_script("document.querySelector('input').ondblclick=()=>window.twice=true")
    ActionChains(d).double_click(d.find_element(By.TAG_NAME, 'input')).perform()
    assert d.execute_script("return window.twice") is True
    d.execute_script("document.body.insertAdjacentHTML('beforeend', '<h1>Print heading</h1>')")
    pdf = base64.b64decode(d.print_page())
    assert pdf.startswith(b"%PDF-")
    assert b"/Outlines " in pdf
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        url = f"http://127.0.0.1:{sock.getsockname()[1]}/"
        try:
            d.get(url)
            raise AssertionError("Navigation failure was not reported")
        except WebDriverException:
            pass
    print("advanced classic: passed")
