"""Check rendered spaces in Get Element Text and classic link locators."""
from pathlib import Path
import sys
from urllib.parse import quote

from selenium import webdriver
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.common.by import By


options = webdriver.ChromeOptions()
options.add_argument("--headless")
with webdriver.Chrome(service=Service(str(Path(sys.argv[1]).resolve())), options=options) as d:
    d.get("data:text/html," + quote("""
        <!doctype html>
        <a hidden href="/">a   b</a>
        <div><a href="/">&nbsp;a &nbsp; b&nbsp;</a></div>
        <p>left&nbsp;right</p>
    """))
    div = d.find_element(By.TAG_NAME, "div")
    link = div.find_element(By.TAG_NAME, "a")
    assert link.text == " a   b ", repr(link.text)
    assert d.find_element(By.TAG_NAME, "p").text == "left right"
    assert d.find_elements(By.LINK_TEXT, "a   b") == [link]
    assert div.find_element(By.PARTIAL_LINK_TEXT, "a   ") == link
    assert not d.find_elements(By.LINK_TEXT, "a b")
    assert d.execute_script("return arguments[0].innerText", link) == "\xa0a \xa0 b\xa0"
print("rendered text checks passed")
