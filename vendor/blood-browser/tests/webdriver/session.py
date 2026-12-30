"""One session through Selenium and a second through BiDi; CDP shares the port."""
import json
from pathlib import Path
import re
import subprocess
import sys
import urllib.request
from urllib.parse import quote

import websocket
from selenium import webdriver
from selenium.webdriver.common.by import By

binary = str(Path(sys.argv[1]).resolve())
proc = subprocess.Popen([binary, "serve", "--webdriver", "--cdp", "--port", "0"],
                        stderr=subprocess.PIPE, text=True)
try:
    for line in proc.stderr:
        match = re.search("WebDriver listening on http://127.0.0.1:([0-9]+)", line)
        if match:
            break
    assert match
    address = "127.0.0.1:" + match[1]
    with urllib.request.urlopen("http://" + address + "/json/version", timeout=5) as r:
        assert json.load(r)["webSocketDebuggerUrl"].startswith("ws:")
    opts = webdriver.ChromeOptions()
    with webdriver.Remote(command_executor="http://" + address, options=opts) as d:
        d.get("data:text/html," + quote("<title>Private</title><p>Hello</p>"))
        png = d.find_element(By.CSS_SELECTOR, "p").screenshot_as_png
        assert png[:4] == b"\x89PNG"
        ws = websocket.create_connection("ws://" + address + "/session", suppress_origin=True, timeout=5)
        events = []

        def send(i, method, **params):
            ws.send(json.dumps(dict(id=i, method=method, params=params)))
            while True:
                obj = json.loads(ws.recv())
                if obj["type"] == "event":
                    events.append(obj)
                    continue
                assert obj["id"] == i and obj["type"] == "success", obj
                return obj["result"]

        try:
            send(1, "session.new", capabilities={})
            tabs = send(2, "browsingContext.getTree")["contexts"]
            assert len(tabs) == 1 and tabs[0]["url"] == "about:blank", tabs
            tab = tabs[0]["context"]
            send(3, "session.subscribe", events=["script.message"])
            target = {"context": tab}
            ch = {"type":"channel","value":{"channel":"one","ownership":"root"}}
            send(4, "script.callFunction", functionDeclaration="cb => cb({x:4})",
                 target=target, arguments=[ch], awaitPromise=False)
            send(5, "script.evaluate", expression="undefined", target=target, awaitPromise=False)
            event = next(e["params"] for e in events if e["method"] == "script.message")
            assert event["channel"] == "one" and event["source"]["context"] == tab
            handle = event["data"]["handle"]
            result = send(6, "script.callFunction", functionDeclaration="obj => obj.x",
                          target=target, arguments=[{"handle":handle}], awaitPromise=False)
            assert result["result"]["value"] == 4, result
            send(7, "script.disown", target=target, handles=[handle])
            send(8, "browsingContext.navigate", context=tab, wait="complete",
                 url="data:text/html," + quote("<iframe srcdoc='<title>inner</title>'></iframe>"))
            tree = send(9, "browsingContext.getTree")["contexts"][0]
            child = tree["children"][0]["context"]
            res = send(10, "script.evaluate", expression="document.title",
                       target={"context":child}, awaitPromise=False)
            assert res["result"]["value"] == "inner", res
            send(11, "session.subscribe", events=["browsingContext.load", "browsingContext.contextCreated",
                                                 "browsingContext.contextDestroyed"])
            new = send(12, "browsingContext.create", type="tab")["context"]
            realms = send(13, "script.getRealms")["realms"]
            assert new in [w["context"] for w in realms], realms
            send(14, "browsingContext.close", context=new)
            assert [e["method"] for e in events if e["params"].get("context") == new] == [
                "browsingContext.contextCreated", "browsingContext.contextDestroyed"]
            assert new not in [w["context"] for w in send(15, "script.getRealms")["realms"]]
            frame_element = send(16, "browsingContext.locateNodes", context=tab,
                                 locator={"type":"context", "value":{"context":child}})
            assert frame_element["nodes"][0]["value"]["localName"] == "iframe"
            window = send(17, "script.evaluate", expression="document.querySelector('iframe').contentWindow",
                          target=target, awaitPromise=False)
            assert window["result"]["type"] == "window" and window["result"]["value"]["context"] == child
            detached = send(18, "script.evaluate", expression="document.createElement('span')",
                            target=target, awaitPromise=False)
            assert detached["result"]["type"] == "node" and detached["result"]["sharedId"]
            send(19, "emulation.setScreenSettingsOverride", contexts=[tab],
                 screenArea={"width": 1500, "height": 900})
            screen = send(20, "script.evaluate", expression="screen.width", target=target, awaitPromise=False)
            assert screen["result"]["value"] == 1500, screen
            send(21, "browsingContext.navigate", context=child, wait="complete",
                 url="data:text/html," + quote("<title>navigated</title>"))
            assert any(e["method"] == "browsingContext.load" and e["params"]["context"] == child
                       for e in events), events
            nodes = send(22, "script.evaluate", expression="document.querySelectorAll('html')",
                         target=target, awaitPromise=False)["result"]
            assert nodes["type"] == "nodelist" and len(nodes["value"]) == 1, nodes
            send(23, "script.evaluate", expression="console.log('before listen')",target=target,awaitPromise=False)
            sub = send(24, "session.subscribe", events=["log.entryAdded"], contexts=[tab])
            send(25, "session.unsubscribe", subscriptions=[sub["subscription"]])
            send(26, "session.subscribe", events=["log.entryAdded"], contexts=[tab])
            assert len([e for e in events if e['method']=='log.entryAdded'
                        and e['params']['text']=='before listen']) == 1
            background = send(27, "browsingContext.create", type="tab", background=True)["context"]
            def hidden(i):
                return send(i, "script.evaluate", expression="document.hidden",
                            target={"context":background},awaitPromise=False)["result"]["value"]
            assert hidden(28)
            send(29,"browsingContext.activate",context=background)
            assert not hidden(30)
            send(31, "session.end")
            assert d.title == "Private"
            print("combined session checks passed")
        finally:
            ws.close()
finally:
    proc.terminate()
    proc.wait(5)
