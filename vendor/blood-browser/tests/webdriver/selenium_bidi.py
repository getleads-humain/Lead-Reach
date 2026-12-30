"""Same form, real Selenium BiDi commands on a classic session."""
import sys
import time
from base64 import b64decode
from pathlib import Path
from urllib.parse import quote

from selenium import webdriver
from selenium.webdriver.chrome.service import Service

opts = webdriver.ChromeOptions()
opts.add_argument("--headless")
opts.add_argument("--no-sandbox")
opts.enable_bidi = True
with webdriver.Chrome(service=Service(str(Path(sys.argv[1]).resolve())), options=opts) as d:
    tab = d.current_window_handle
    bc = d.browsing_context
    html = """<!doctype html><title>Hello</title>
    <input id="query"><button onclick="setTimeout(() => {
        document.querySelector('p').textContent = document.querySelector('input').value
    }, 75)">Search</button><p></p>"""
    bc.navigate(context=tab, url="data:text/html;charset=utf-8," + quote(html), wait="complete")

    def click(selector):
        nodes = bc.locate_nodes(context=tab, locator={"type": "css", "value": selector})
        origin = {"type": "element", "element": {"sharedId": nodes[0]["sharedId"]}}
        d.input.perform_actions(context=tab, actions=[{"id": "mouse", "type": "pointer", "actions": [
            {"type": "pointerMove", "x": 0, "y": 0, "origin": origin},
            {"type": "pointerDown", "button": 0}, {"type": "pointerUp", "button": 0},
        ]}])

    click("#query")
    d.input.perform_actions(context=tab, actions=[{"id": "keyboard", "type": "key", "actions": [
        {"type": action, "value": ch} for ch in "café" for action in ("keyDown", "keyUp")
    ]}])
    click("button")
    for _ in range(30):
        result = d.script.evaluate(expression="document.querySelector('p').textContent",
                                   target={"context": tab}, await_promise=True)
        if result["result"]["value"]:
            break
        time.sleep(0.1)
    assert result["result"]["value"] == "café", result
    assert b64decode(bc.capture_screenshot(context=tab)).startswith(b"\x89PNG")
    print("Selenium BiDi: passed")
