"""Classic element clicks use the center of the visible part, even in a shadow tree."""
from pathlib import Path
import sys
from urllib.parse import quote

from selenium import webdriver
from selenium.common.exceptions import ElementClickInterceptedException
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.common.by import By


options = webdriver.ChromeOptions()
options.add_argument("--headless")
with webdriver.Chrome(service=Service(str(Path(sys.argv[1]).resolve())), options=options) as d:
    d.get("data:text/html," + quote("""
        <!doctype html>
        <style>
          body { margin: 0 }
          #host { position: absolute; top: calc(100vh - 8px); width: 100px; height: 100px }
          #box { height: 60px; overflow: auto }
          button { margin-top: 200px }
        </style>
        <div id=host></div>
        <div id=box><button onclick="window.pressed=true">Press</button></div>
        <script>
          const inner = document.createElement('div');
          document.getElementById('host').attachShadow({mode:'open'}).append(inner);
          inner.attachShadow({mode:'open'}).innerHTML = '<div style="height:100px"></div>';
          window.clicks = [];
          inner.addEventListener('click', e => clicks.push([scrollY, innerHeight - e.clientY]));
        </script>
    """))
    host = d.find_element(By.ID, "host")
    host.click()
    assert d.execute_script("return clicks") == [[0, 4]]
    # The button intersects the outer viewport but is clipped by the scrollport.
    d.find_element(By.TAG_NAME, "button").click()
    assert d.execute_script("return window.pressed && document.getElementById('box').scrollTop > 0")
    for kind in ("div", "iframe", "dialog"):
        d.execute_script("""
            scrollTo(0, 0);
            const cover = document.createElement(arguments[0]);
            cover.id = 'cover';
            if (arguments[0] !== 'dialog')
                cover.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:5';
            document.body.append(cover);
            if (arguments[0] === 'dialog') cover.showModal();
        """, kind)
        try:
            host.click()
            raise AssertionError(f"{kind} overlay did not intercept the click")
        except ElementClickInterceptedException:
            pass
        assert d.execute_script("return [scrollY, clicks.length]") == [0, 1], kind
        d.execute_script("document.getElementById('cover').remove()")
    # The parent overlay covers the button's initial projected position,
    # but scrolling the inner scrollport moves the button clear of it.
    d.get("data:text/html," + quote("""
        <!doctype html><style>body {margin:0} iframe {border:0}</style>
        <iframe width=320 height=300 srcdoc="<body style='margin:0'>
            <div style='height:60px;overflow:auto'>
            <button style='margin-top:200px' onclick='window.pressed=true'>Go</button></div>"></iframe>
        <div style="position:fixed;left:0;top:195px;width:320px;height:40px"></div>
    """))
    d.switch_to.frame(0)
    d.find_element(By.TAG_NAME, "button").click()
    assert d.execute_script("return window.pressed && document.querySelector('div').scrollTop > 0")
    d.switch_to.default_content()
    d.get("data:text/html," + quote("""
        <!doctype html><body style="margin:0">
        <a id="card" href="#open" onclick="window.count++"><div style="height:30px">Card</div></a>
        <script>window.count = 0</script>
    """))
    card = d.find_element(By.ID, "card")
    card.click()
    assert d.execute_script("return [window.count, location.hash]") == [1, "#open"]
    d.execute_script("""
        const cover = document.createElement('div');
        cover.style.cssText = 'position:fixed;inset:0;background:white';
        document.body.append(cover)
    """)
    try:
        card.click()
    except ElementClickInterceptedException:
        pass
    else:
        raise AssertionError("A covered card must not receive a click")
    assert d.execute_script("return window.count") == 1
print("classic element click checks passed")
