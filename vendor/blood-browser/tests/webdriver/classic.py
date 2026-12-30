"""Cross-session isolation, dialog resumption, references and implicit waits."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import sys
import threading
from pathlib import Path
from selenium import webdriver
from selenium.common.exceptions import (DetachedShadowRootException, InvalidArgumentException, InvalidSelectorException, StaleElementReferenceException,
                                        NoSuchFrameException, TimeoutException)
from selenium.webdriver.common.by import By
from selenium.webdriver.remote.command import Command
from selenium.webdriver.chrome.service import Service


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass  # Selenium closes sys.stderr with the first driver

    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/xml" if self.path == "/file.xml" else "text/html")
        self.end_headers()
        if self.path == "/file.xml":
            self.wfile.write(b"<list><entry>che<b>ese</b></entry></list>")
            return
        self.wfile.write(b"""<!doctype html><title>a</title><p>Hello</p><input>
            <div id=host></div><script>
            document.querySelector('#host').attachShadow({mode:'open'}).innerHTML='<b>Hi</b>';
            </script>""")


def start():
    opts = webdriver.ChromeOptions()
    for flag in ["--headless", "--no-sandbox", "--host-resolver-rules=MAP *.test 127.0.0.1"]:
        opts.add_argument(flag)
    if sys.argv[1].startswith('http'):
        return webdriver.Remote(command_executor=sys.argv[1], options=opts)
    return webdriver.Chrome(service=Service(str(Path(sys.argv[1]).resolve()), log_output=sys.stderr), options=opts)


server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
try:
    url = f"http://{sys.argv[2] if len(sys.argv)>2 else '127.0.0.1'}:{server.server_port}/"
    with start() as d:
        d.get(url)
        assert d.title == "a", (d.current_url, d.page_source)
        d.execute_script("document.body.insertAdjacentHTML('beforeend',"
                         "'<select><option>One</option><option>Two</option></select>')")
        options = d.find_elements(By.TAG_NAME, "option")
        options[1].click()
        assert options[1].is_selected() and not options[0].is_selected()
        d.set_window_rect(x=30, y=50, width=780, height=610)
        assert d.get_window_rect()["x"] == 30
        assert d.execute_script("return [screenX,screenY]") == [30, 50]
        d.minimize_window()
        assert d.execute_script("return document.hidden")
        d.maximize_window()
        assert not d.execute_script("return document.hidden")
        p = d.find_element(By.XPATH, "//p")
        assert d.execute_script("return {p:arguments[0][0]}", [p])["p"] == p
        assert d.execute_async_script("const done=arguments[1]; setTimeout(()=>done(arguments[0]), 10)", p) == p
        d.add_cookie({"name": "a", "value": "b"})
        assert d.get_cookie("a")["value"] == "b", d.get_cookies()
        assert d.execute_script("return document.cookie") == "a=b"
        with start() as other:
            other.get(url)
            assert other.get_cookie("a") is None
        d.delete_cookie("a")
        assert not d.get_cookies()
        d.execute_script("window.answer = prompt('name?')")
        assert d.switch_to.alert.text == "name?"
        d.switch_to.alert.send_keys("Ada")
        d.switch_to.alert.accept()
        assert d.execute_script("return window.answer") == "Ada"
        root = d.find_element(By.ID, "host").shadow_root
        assert root.find_element(By.CSS_SELECTOR, "b").text == "Hi"
        # Issue Get Element Property directly: Selenium's get_property can fall back to a script.
        host = d.find_element(By.ID, "host")
        d.execute_script("""
            const host = arguments[0];
            host.className = 'one two';
            host.refs = [host.shadowRoot, host.shadowRoot.firstChild, host.classList];
        """, host)
        refs = d.execute(Command.GET_ELEMENT_PROPERTY, {"id": host.id, "name": "refs"})["value"]
        assert refs == [root, root.find_element(By.CSS_SELECTOR, "b"), ["one", "two"]], refs
        template = d.execute_script("return document.body.appendChild(document.createElement('template'))")
        assert d.execute(Command.GET_ELEMENT_PROPERTY, {"id": template.id, "name": "content"})["value"] == {}
        assert d.execute_script("return document.createDocumentFragment()") == {}
        try:
            d.execute_script("return true", {"frame-075b-4da1-b6ba-e579c2d3230a": d.current_window_handle})
            raise AssertionError("a top-level window was resolved as a frame")
        except NoSuchFrameException:
            pass
        assert d.execute_script("return arguments", 3, 5) == [3, 5]
        assert d.execute_async_script("arguments[1](arguments[0].classList)", host) == ["one", "two"]
        assert d.execute_script("return {0: 'a', length: 1}") == {"0": "a", "length": 1}
        try:
            d.execute_script("arguments[0].remove(); return arguments[1]", host, root)
            raise AssertionError("detached shadow root still live")
        except DetachedShadowRootException:
            pass
        d.implicitly_wait(1)
        d.execute_script("setTimeout(()=>document.body.appendChild(document.createElement('span')), 80)")
        assert d.find_element(By.TAG_NAME, "span").tag_name == "span"
        d.execute_script("arguments[0].remove()", p)
        try:
            print(p.text)
            raise AssertionError("detached reference still live")
        except StaleElementReferenceException:
            pass
        d.implicitly_wait(0)
        # An expression that gives no nodes is a wrong locator.
        for wrong in ("count(//input)", "//input[", "//title/text()"):
            try:
                d.find_element(By.XPATH, wrong)
                raise AssertionError(wrong)
            except InvalidSelectorException:
                pass
        # Touches may have broken sizes, uploads need all their files.
        d.execute("actions", {"actions": [{"type": "pointer", "id": "t", "parameters": {"pointerType": "touch"},
            "actions": [{"type": "pointerMove", "x": 1, "y": 1, "width": 0.1, "height": 0.1}]}]})
        d.execute_script("document.body.insertAdjacentHTML('beforeend','<input type=file multiple id=f>')")
        field = d.find_element(By.ID, "f")
        try:
            field.send_keys(__file__ + "\n" + __file__ + ".missing")
            raise AssertionError("a missing file was uploaded")
        except InvalidArgumentException:
            pass
        assert d.execute_script("return arguments[0].files.length", field) == 0
        field.send_keys(str(Path(__file__).resolve()))
        files = d.execute_script("return arguments[0].files", field)
        assert len(files) == 1 and files[0]["name"] == Path(__file__).name
        assert files[0]["size"] == Path(__file__).stat().st_size and "path" not in files[0]
        # Text that nobody sees isn't read, whatever hides it; what only assistive technology skips is.
        d.execute_script("document.body.insertAdjacentHTML('beforeend','<div hidden><i>1</i></div><div style=opacity:0><i>2</i></div>"
                         "<div aria-hidden=true><i>3</i></div><i style=visibility:hidden>4<u style=visibility:visible>5</u></i>')")
        assert [x.text for x in d.find_elements(By.TAG_NAME, "i")] == ["", "", "3", "5"]
        # XML without a style sheet is shown as source; its own elements are there but not on show.
        d.get(url + "file.xml")
        assert "<entry>" in d.find_element(By.TAG_NAME, "pre").text
        entry = d.find_element(By.CSS_SELECTOR, "entry")
        assert entry.text == "" and entry.get_property("textContent") == "cheese"
        d.get(url)
        d.set_script_timeout(0.1)
        try:
            d.execute_async_script("return undefined")
            raise AssertionError("missing callback should time out")
        except TimeoutException:
            pass
        print("classic checks passed")
finally:
    server.shutdown()
    server.server_close()
