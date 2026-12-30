"""Run with the path to either blood-browser or chromedriver, or a Remote URL."""
import sys
from pathlib import Path
from urllib.parse import quote

from selenium import webdriver
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait

opts = webdriver.ChromeOptions()
opts.add_argument("--headless")
opts.add_argument("--no-sandbox")
target = sys.argv[1]
if target.startswith("http"):
    browser = webdriver.Remote(command_executor=target, options=opts)
else:
    browser = webdriver.Chrome(service=Service(str(Path(target).resolve()), log_output=sys.stderr), options=opts)
with browser as d:
    html = """<!doctype html><title>Hello</title>
    <input id="query"><button onclick="setTimeout(() => {
        document.querySelector('p').textContent = document.querySelector('input').value
    }, 75)">Search</button><p></p>"""
    d.get("data:text/html;charset=utf-8," + quote(html))
    assert d.title == "Hello", d.title
    d.find_element(By.ID, "query").send_keys("café")
    d.find_element(By.TAG_NAME, "button").click()
    result = WebDriverWait(d, 4).until(lambda b: b.find_element(By.CSS_SELECTOR, "p").text)
    assert result == "café", result
    assert d.get_screenshot_as_png().startswith(b"\x89PNG\r\n\x1a\n")
    print("Selenium classic:", result)
