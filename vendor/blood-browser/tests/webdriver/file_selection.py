"""WebDriver Element Send Keys: append vs replace and strict focus."""
from pathlib import Path
import sys
import tempfile

from selenium import webdriver
from selenium.common.exceptions import ElementNotInteractableException, InvalidArgumentException, StaleElementReferenceException
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.common.by import By


def check(strict, first, second):
    options = webdriver.ChromeOptions()
    options.add_argument("--headless")
    options.set_capability("strictFileInteractability", strict)
    with webdriver.Chrome(service=Service(str(Path(sys.argv[1]).resolve())), options=options) as d:
        d.get("data:text/html,<input type=file multiple><input type=file><input type=file hidden>")
        multiple, single, hidden = d.find_elements(By.TAG_NAME, "input")

        def selection(field):
            return d.execute_script("return Array.from(arguments[0].files, file => file.name)", field)

        multiple.send_keys(first)
        assert (d.switch_to.active_element == multiple) == strict
        multiple.send_keys(second)
        assert selection(multiple) == ["a.txt", "b.txt"]
        try:
            multiple.send_keys(first + "\n" + second + ".missing")
            raise AssertionError("accepted missing file")
        except InvalidArgumentException:
            pass
        assert selection(multiple) == ["a.txt", "b.txt"]
        multiple.clear()
        assert selection(multiple) == []
        single.send_keys(first)
        single.send_keys(second)
        assert selection(single) == ["b.txt"]
        if strict:
            try:
                hidden.send_keys(first)
                raise AssertionError("strict selection accepted hidden input")
            except ElementNotInteractableException:
                pass
            assert selection(hidden) == []
            d.implicitly_wait(2)
            d.execute_script("""
                const [file, other] = arguments;
                file.disabled = true;
                file.onfocus = () => other.focus();
                setTimeout(() => { file.disabled = false; }, 250);
            """, multiple, single)
            multiple.send_keys(first)
            assert selection(multiple) == ["a.txt"]
            assert d.switch_to.active_element == single

            d.implicitly_wait(0.1)
            skipped = d.execute_script("""
                const box = document.createElement('div');
                box.style.contentVisibility = 'hidden';
                box.innerHTML = '<input type=file>';
                document.body.append(box);
                return box.firstChild;
            """)
            try:
                skipped.send_keys(first)
                raise AssertionError("strict selection accepted skipped subtree")
            except ElementNotInteractableException:
                pass
            assert selection(skipped) == []

            d.execute_script("""
                window.picker = arguments[0];
                picker.onfocus = () => queueMicrotask(() => picker.remove());
            """, multiple)
            try:
                multiple.send_keys(second)
                raise AssertionError("selection succeeded on a detached file input")
            except StaleElementReferenceException:
                pass
            assert d.execute_script("return picker.files.length") == 1
        else:
            hidden.send_keys(first)
            assert selection(hidden) == ["a.txt"]


with tempfile.TemporaryDirectory() as tmp:
    a, b = Path(tmp, "a.txt"), Path(tmp, "b.txt")
    a.write_text("first")
    b.write_text("second")
    for strict in (False, True):
        check(strict, str(a), str(b))
print("file selection checks passed")
