#!/usr/bin/env python3
"""Pages that change under the engine's feet: generated, run in the real page process, reduced when one ends it.

    timeout 100 python3 tests/robust/churn.py BIN --seconds 80 --shard 1/6 [--seed 1] [--only churn]
    python3 tests/robust/churn.py BIN --replay FILE.json ...

Frames, workers, streams, pictures, fonts and sockets come and go while their answers are on the way (late.py sends
those late, cut or never), the document changes inside every kind of callback, and lengths, canvas and WebGL calls get
hostile numbers. A page is a list of independent lines, so a failure is reduced by leaving lines out.
"""
import argparse
from collections import Counter
import json
from pathlib import Path
import random
import signal
import sys
from time import monotonic

import late
import worker
from worker import Pool

TIMEOUT = 2500
PRE = r'''var N=0,I=[],D=[],W=[],K=[],R=[],O=[],V=[],end=performance.now()+2000;
var go=f=>function(){if(N++<700&&performance.now()<end)try{return f.apply(this,arguments)}catch(e){}};
var hit=()=>{};var all=()=>document.querySelectorAll("*");var el=k=>{var a=all();return a[k%a.length]};var pick=(a,k)=>a[k%a.length];
var fr=k=>pick(I,k);var dd=k=>pick(D,k)||document;var body=()=>document.body||document.documentElement;
var note=f=>{I.push(f);try{D.push(f.contentDocument)}catch(e){};return f};
var frame=(src,h)=>{var f=document.createElement("iframe");if(h)f.srcdoc=h;else f.src=src;body().append(f);return note(f)};
var on={mutation:f=>{var o=new MutationObserver(f);O.push(o);o.observe(document,{subtree:true,childList:true,attributes:true,characterData:true})},
resize:f=>{var o=new ResizeObserver(f);O.push(o);for(var e of all())o.observe(e)},intersection:f=>{var o=new IntersectionObserver(f,{threshold:[0,.5,1]});O.push(o);for(var e of all())o.observe(e)},
element:f=>{var n="x-"+N+K.length;K.push(n);customElements.define(n,class extends HTMLElement{static observedAttributes=["a","class","style"];constructor(){super();f()}connectedCallback(){f()}disconnectedCallback(){f()}attributeChangedCallback(){f()}adoptedCallback(){f()}});body().append(document.createElement(n));body().insertAdjacentHTML("beforeend","<"+n+" a=1><p>q</p></"+n+">")},
animation:f=>{for(var t of["animationstart","animationend","animationiteration","animationcancel","transitionrun","transitionend","transitioncancel"])addEventListener(t,f,true);var s=document.createElement("style");s.textContent="@keyframes k{to{width:9px;opacity:.1}}div,p{animation:k 20ms 3;transition:all 10ms}";document.head.append(s)},
raf:f=>requestAnimationFrame(f),micro:f=>queueMicrotask(f),timer:f=>setTimeout(f,5),every:f=>setInterval(f,15),idle:f=>requestIdleCallback(f),
load:f=>{addEventListener("load",f,true);addEventListener("error",f,true)},leave:f=>{for(var t of["pagehide","beforeunload","unload","visibilitychange"])addEventListener(t,f);for(var i of I)try{for(var t of["pagehide","beforeunload","unload"])i.contentWindow.addEventListener(t,f)}catch(e){}},
print:f=>{onbeforeprint=f;onafterprint=f;matchMedia("print").onchange=f},scroll:f=>{addEventListener("scroll",f,true);body().style.height="9999px";scrollTo(0,99)},select:f=>{document.addEventListener("selectionchange",f);getSelection().selectAllChildren(body())},
toggle:f=>{var d=document.createElement("details");d.innerHTML="<summary>s</summary>t";d.ontoggle=f;body().append(d);d.open=true},slot:f=>{var d=document.createElement("div");d.attachShadow({mode:"open"}).innerHTML="<slot></slot>";d.shadowRoot.firstChild.onslotchange=f;d.innerHTML="<b>1</b>";body().append(d)},
focus:f=>{for(var t of["focus","blur","focusin","focusout"])addEventListener(t,f,true);var i=document.createElement("input");body().append(i);i.focus();i.blur()},message:f=>{addEventListener("message",f);postMessage(1,"*")},channel:f=>{var c=new MessageChannel;c.port1.onmessage=f;c.port2.postMessage(1);V.push(c)},broadcast:f=>{var a=new BroadcastChannel("q"),b=new BroadcastChannel("q");a.onmessage=f;b.postMessage(1);V.push(a,b)},
getter:f=>{var o=()=>new Proxy({},{get(t,k){f();return k===Symbol.toPrimitive?()=>1:undefined},has(){f();return true},ownKeys(){f();return["opacity"]},getOwnPropertyDescriptor(){return{configurable:true,enumerable:true,value:1}}});for(var g of[()=>el(3).animate(o(),o()),()=>new MutationObserver(f).observe(document,o()),()=>fetch("/json/slow/1",o()),()=>new Intl.NumberFormat("en",o()),()=>new Event("a",o()),()=>el(2).scrollTo(o()),()=>new Blob([o()],o()),()=>structuredClone(o()),()=>new Request("/x",o()),()=>document.createElement("canvas").getContext("2d",o()),()=>new IntersectionObserver(f,o()),()=>el(2).attachShadow(o()),()=>document.createElement("a",o()),()=>addEventListener("q",f,o()),()=>new ReadableStream(o(),o()),()=>JSON.stringify(o()),()=>el(1).append(o()),()=>new Worker("/worker/slow/1",o()),()=>new DOMMatrix([o()]),()=>CSS.supports(o())])try{g()}catch(e){}},
string:f=>{var o={toString(){f();return"1"},valueOf(){f();return 1},[Symbol.iterator]:function*(){f();yield el(1);f()}};for(var g of[()=>el(2).setAttribute("a",o),()=>el(2).innerHTML=o,()=>el(3).insertAdjacentHTML("beforeend",o),()=>el(3).style.width=o,()=>document.title=o,()=>el(1).replaceChildren(o,o),()=>scrollTo(o,o),()=>new URLSearchParams(o),()=>getSelection().collapse(body(),o),()=>document.createRange().setStart(body(),o),()=>el(2).textContent=o,()=>el(4).before(o),()=>customElements.define(o,class extends HTMLElement{}),()=>document.elementFromPoint(o,o),()=>document.createTreeWalker(document,-1,{acceptNode(){f();return 1}}).nextNode(),()=>localStorage.setItem(o,o)])try{g()}catch(e){}},
stream:f=>{var s=new ReadableStream({pull(c){f();c.enqueue(new Uint8Array(9))},cancel(){f()}});V.push(s);s.pipeThrough(new TransformStream({transform(x,c){f();c.enqueue(x)},flush(){f()}})).pipeTo(new WritableStream({write(){f()},close(){f()},abort(){f()}})).catch(f)},
fetch:f=>{fetch("/json/drip/1").then(r=>{f();var d=r.body.getReader();var n=()=>d.read().then(x=>{f();if(!x.done)n()},f);n()},f)},xhr:f=>{var x=new XMLHttpRequest;for(var t of["readystatechange","progress","loadend","abort","error","timeout"])x["on"+t]=f;x.open("GET","/big/drip/1");x.send();V.push(x)},
abort:f=>{var a=new AbortController;a.signal.onabort=f;fetch("/json/late/1",{signal:a.signal}).catch(f);R.push(a);setTimeout(()=>a.abort(),20)},worker:f=>{var w=new Worker("/worker/slow/1");w.onmessage=f;w.onerror=f;W.push(w);w.postMessage(1)},socket:f=>{var s=new WebSocket("ws://"+location.host+"/ws");s.onopen=s.onmessage=s.onclose=s.onerror=f;V.push(s)},sse:f=>{var s=new EventSource("/sse/drip/1");s.onmessage=s.onerror=f;V.push(s)},
image:f=>{var i=new Image;i.onload=i.onerror=f;i.src="/png/slow/"+N;body().append(i);i.decode().then(f,f);createImageBitmap(i).then(f,f)},font:f=>{var a=new FontFace("Z"+N,"url(/font/slow/"+N+")");document.fonts.add(a);a.load().then(f,f);document.fonts.onloading=document.fonts.onloadingdone=f;document.fonts.ready.then(f)},perf:f=>new PerformanceObserver(f).observe({entryTypes:["resource","mark","measure","navigation","paint"]}),
idb:f=>{var q=indexedDB.open("d"+N%3,1+N%4);q.onupgradeneeded=()=>{try{q.result.createObjectStore("s")}catch(e){};f()};q.onsuccess=()=>{f();try{var t=q.result.transaction("s","readwrite");t.oncomplete=t.onabort=f;t.objectStore("s").put({a:1},1).onsuccess=f}catch(e){f()}};q.onerror=q.onblocked=f},dialog:f=>{var d=document.createElement("dialog");d.onclose=d.oncancel=f;body().append(d);d.showModal();d.close()},view:f=>document.startViewTransition(f).finished.then(f,f),history:f=>{onpopstate=onhashchange=f;location.hash="h"+N;history.back()},media:f=>{var v=document.createElement("video");for(var t of["loadstart","error","emptied","abort","loadedmetadata","play"])v.addEventListener(t,f);v.src="/mp4/slow/1";body().append(v);v.play().catch(f)},hit:f=>hit=f,sort:f=>{[3,1,2].sort(()=>{f();return 1});"abc".replace(/./g,()=>{f();return"z"});new Map([[1,2]]).forEach(f)},idle2:f=>scheduler.postTask(f),lock:f=>navigator.locks.request("a",f)};
var P=[...getComputedStyle(document.documentElement)];
'''
HTML = ['<p>text<b>bold</b><i>i</i>', '<table><tr><td rowspan=65534>a<td colspan=1000>b<caption>c', '<ul><li>1<li>2<ol start=-2147483648 reversed><li>x', '<svg width=30 height=30><g><rect width=9 height=9 /><use href=#a /><text id=a>t</text><foreignObject width=9 height=9><p>f</foreignObject></g></svg>', '<select multiple><option>1<optgroup label=x><option selected>2', '<form><input><textarea>q</textarea><button>b</button><input type=date><input type=range>', '<div style="float:left;width:50%">f</div><div style="clear:both;columns:2">c<p>d', '<div style="display:grid;grid:repeat(3,1fr)/subgrid"><i>1<i>2', '<img src=/png/slow/9><img src=/svg/bad/9 loading=lazy><picture><source srcset="/png/404/1 2x"><img></picture>', '<iframe src=/html/slow/8></iframe>', '<object data=/svg/slow/8><embed src=/html/slow/3></object>', '<video controls src=/mp4/slow/8><track src=/vtt/slow/1 default></video>', '<template><p>t</template><details open><summary>s', '<link rel=stylesheet href=/css/slow/8>', '<style>@import "/css/late/1";p::before{content:counter(a) url(/png/slow/1)}</style>', '<script src=/js/slow/8></scr'+'ipt>', '<div style="position:sticky;top:0;container-type:size">s<div style="position:fixed">f', '<ruby>r<rt>t</ruby><bdo dir=rtl>abc &#x5d0;</bdo>', '<math><mfrac><mi>x</mi><mn>2</mn></mfrac></math>', '<div popover id=pp>p</div><button popovertarget=pp>o', '<dialog open>d', '<marquee>m</marquee><frameset><frame src=/text/slow/1></frameset>', '<base href="/text/slow/">', '<meta http-equiv=refresh content="0;url=/text/slow/2">', '<div style="writing-mode:vertical-rl;text-orientation:upright">v&#x301;w</div>', '<area><map name=m><canvas width=20 height=20></canvas></map>']
NUM = ['0', '-0', '-1', '1', '.1', '9', '100', '1e9', '-1e9', '1e38', '3.5e38', '1e308', 'NaN', 'Infinity', '-Infinity', '2147483647', '2147483648', '-2147483649', '4294967296', '16777217', '1e-320', '65536', '33554432.5']
CNUM = ['0', '-1', '1', '50', '1e9', '-1e9', '1e38', '-1e38', '1e400', '1e-400', '33554431', '2147483648', '.0001', '65535', 'calc(infinity*1)', 'calc(-infinity*1)', 'calc(NaN*1)', 'calc(1/0)', 'calc(1e38*1e38)']
UNIT = ['', 'px', '%', 'em', 'rem', 'vw', 'vh', 'fr', 'deg', 'turn', 's', 'ms', 'cqw', 'lh', 'ch', 'ex', 'in', 'dppx', 'vmax']


def css_value(r):
    def n():
        v, u = r.choice(CNUM), r.choice(UNIT[:16] if r.random() < .5 else UNIT[1:3])
        return v.replace('*1)', '*1'+u+')') if 'calc' in v else v+u
    return r.choice([
        n, n, n, lambda: n()+' '+n(), lambda: ' '.join(n() for _ in range(4)), lambda: f'calc({n()} {r.choice("+-*/")} {n()})', lambda: f'{r.choice(["min", "max", "clamp", "hypot", "atan2", "pow", "mod", "rem", "round"])}({n()},{n()},{n()})',
        lambda: f'{r.choice(["scale", "translate", "rotate", "skew", "matrix", "perspective", "translate3d", "scale3d", "matrix3d", "rotate3d"])}({",".join(n() for _ in range(r.choice((1, 2, 3, 4, 6, 16))))})',
        lambda: f'{r.choice(["blur", "brightness", "drop-shadow", "hue-rotate", "opacity", "contrast"])}({n()} {n() if r.random() < .3 else ""})', lambda: f'{n()} {n()} {n()} {n()} red', lambda: f'inset {n()} {n()} {n()} red, 0 0 {n()} blue',
        lambda: f'{r.choice(["linear", "radial", "conic", "repeating-linear", "repeating-radial", "repeating-conic"])}-gradient({r.choice(["", n()+",", "circle "+n()+",", "from "+n()+" at "+n()+" "+n()+","])}red {n()},blue {n()})',
        lambda: f'{r.choice(["circle", "ellipse", "inset", "rect", "xywh"])}({n()} {n()} {n()})', lambda: f'polygon({n()} {n()},{n()} {n()},{n()} {n()})', lambda: f'path("M{r.choice(NUM)} {r.choice(NUM)}L{r.choice(NUM)} 5A{r.choice(NUM)} 5 {r.choice(NUM)} 1 1 {r.choice(NUM)} 9C1 {r.choice(NUM)} 3 4 5 {r.choice(NUM)}z")',
        lambda: f'repeat({r.choice(["2", "9999", "auto-fill", "auto-fit", "2147483647"])},{n()})', lambda: f'minmax({n()},{n()}) fit-content({n()})', lambda: f'"a a b" {n()} "c c b" {n()} / {n()} {n()} {n()}', lambda: f'span {r.choice(CNUM)} / {r.choice(CNUM)}', lambda: f'cubic-bezier({",".join(r.choice(CNUM) for _ in range(4))})', lambda: f'steps({r.choice(CNUM)})', lambda: f'linear(0,{r.choice(CNUM)} {n()},1)',
        lambda: f'counter(a,{r.choice(["roman", "lower-alpha", "cjk-decimal"])})', lambda: f'a {r.choice(CNUM)}', lambda: f'{n()} solid', lambda: r.choice(['auto', 'none', 'inherit', 'revert-layer', 'min-content', 'max-content', 'fit-content', 'stretch', 'grid', 'flex', 'table', 'inline-table', 'table-cell', 'flow-root', 'contents', 'list-item', 'ruby', 'inline-grid', 'absolute', 'fixed', 'sticky', 'relative', 'left', 'both', 'hidden', 'scroll', 'clip', 'vertical-rl', 'sideways-lr', 'rtl', 'collapse', 'border-box', 'column', 'wrap', 'balance', 'break-all', 'pre', 'layout paint size style', 'size', 'strict', 'auto-phrase', 'subgrid', 'masonry', 'dense', 'all', '3', '-1', 'avoid', 'page', 'always']),
    ])()


KEYP = ['width', 'height', 'min-width', 'max-width', 'min-height', 'max-height', 'margin', 'padding', 'border', 'border-width', 'border-radius', 'inset', 'position', 'display', 'float', 'font-size', 'line-height', 'letter-spacing', 'word-spacing', 'text-indent', 'flex', 'flex-basis', 'gap', 'grid', 'grid-area', 'grid-template-columns', 'grid-template-rows', 'grid-auto-rows', 'columns', 'column-count', 'column-width', 'column-gap', 'transform', 'perspective', 'zoom', 'filter', 'backdrop-filter', 'clip-path', 'mask', 'background', 'background-size', 'background-position', 'border-image', 'box-shadow', 'text-shadow', 'outline', 'outline-offset', 'aspect-ratio', 'contain', 'contain-intrinsic-size', 'container-type', 'tab-size', 'order', 'z-index', 'opacity', 'transition', 'animation', 'shape-outside', 'shape-margin', 'object-position', 'scroll-margin', 'border-spacing', 'vertical-align', 'writing-mode', 'direction', 'overflow', 'text-decoration-thickness', 'text-underline-offset', 'stroke-width', 'stroke-dasharray', 'counter-increment', 'line-clamp', '-webkit-line-clamp', 'offset', 'initial-letter', 'orphans', 'widows', 'text-stroke', 'font-weight', 'font-stretch', 'font-variation-settings', 'image-resolution', 'size', 'break-before', 'white-space', 'text-wrap']


def url(r, kind=None):
    return f'/{kind or r.choice(list(late.KINDS))}/{r.choice(late.HOW)}/{r.randrange(99)}'


def op(r):
    k, j, q = r.randrange(60), r.randrange(60), lambda s: json.dumps(s)
    h = lambda: q(r.choice(HTML)+(r.choice(HTML) if r.random() < .4 else ''))
    return r.choice([
        lambda: f'frame({q(url(r, r.choice(("html", "text", "svg", "xml", "pdf", "json"))))})', lambda: f'frame({q(url(r, "html"))})', lambda: f'frame("",{h()})', lambda: f'frame("about:blank").contentDocument.body.innerHTML={h()}', lambda: f'fr({k}).remove()', lambda: f'fr({k}).remove()', lambda: f'body().append(fr({k}))', lambda: f'el({j}).append(fr({k}))',
        lambda: f'fr({k}).src={q(url(r, r.choice(("html", "text"))))}', lambda: f'fr({k}).contentWindow.location={q(url(r, "html"))}', lambda: f'fr({k}).contentWindow.location.reload()', lambda: f'fr({k}).srcdoc={h()}', lambda: f'fr({k}).contentWindow.stop()', lambda: f'fr({k}).contentWindow.history.back()', lambda: f'fr({k}).contentWindow.close()',
        lambda: f'var d=dd({k});d.open();d.write({h()});', lambda: f'dd({k}).write({h()})', lambda: f'dd({k}).close()', lambda: f"if(N%4==0)document.write({h()})", lambda: f"fr({k}).contentDocument.open()", lambda: f'dd({k}).body.append(el({j}))', lambda: f'body().append(dd({k}).body)', lambda: f'body().append(document.adoptNode(dd({k}).documentElement))', lambda: f'dd({k}).documentElement.remove()', lambda: f'dd({k}).fonts.load("9px L").then(hit,hit)', lambda: f'dd({k}).body.offsetWidth', lambda: f'dd({k}).defaultView.getComputedStyle(dd({k}).body).width', lambda: f'fr({k}).contentWindow.eval("setTimeout(()=>{{document.body.innerHTML+=1}},3);fetch(\\"/json/late/1\\")")', lambda: f'fr({k}).contentWindow.requestAnimationFrame(hit)', lambda: f'new(fr({k}).contentWindow.MutationObserver)(hit).observe(document,{{childList:true,subtree:true}})', lambda: f'fr({k}).contentWindow.postMessage(1,"*")', lambda: f'pick(W,{k}).postMessage(1,[new ArrayBuffer(9)])',
        lambda: f'W.push(new Worker({q(url(r, "worker"))}))', lambda: f'pick(W,{k}).terminate()', lambda: 'W.push(new Worker(URL.createObjectURL(new Blob(["fetch(\'"+location.origin+"/json/late/1\').then(postMessage);postMessage(new OffscreenCanvas(9,9).transferToImageBitmap())"]))))', lambda: f'navigator.serviceWorker.register({q(url(r, "sw"))},{{scope:"/"}}).then(hit,hit)', lambda: 'W.push(new SharedWorker("/worker/slow/2").port)', lambda: f'pick(R,{k}).abort()', lambda: f'pick(O,{k}).disconnect()', lambda: f'pick(V,{k}).close()', lambda: f'pick(V,{k}).abort()', lambda: f'pick(V,{k}).cancel()',
        lambda: f'el({k}).remove()', lambda: f'el({k}).replaceChildren()', lambda: f'el({k}).innerHTML={h()}', lambda: f'el({k}).innerHTML={h()}', lambda: f'el({k}).insertAdjacentHTML({q(r.choice(("beforebegin", "afterbegin", "beforeend", "afterend")))},{h()})', lambda: f'el({k}).append(el({j}))', lambda: f'el({k}).before(el({j}))', lambda: f'el({k}).replaceWith(el({j}).cloneNode(true))', lambda: f'el({k}).textContent="t"', lambda: f'el({k}).normalize()', lambda: f'el({k}).moveBefore(el({j}),null)', lambda: 'body().remove()', lambda: 'document.documentElement.remove()', lambda: 'document.replaceChildren(document.createElement("html"))', lambda: 'document.head.remove()',
        lambda: f'el({k}).attachShadow({{mode:"open"}}).innerHTML={h()}', lambda: f'el({k}).setAttribute({q(r.choice(("class", "a", "style", "src", "href", "srcdoc", "media", "type", "disabled", "slot", "dir", "is", "id", "name", "hidden", "width", "open", "srcset")))},{q(r.choice(("x", "", "display:none", url(r), "1e9", "-1")))})', lambda: f'el({k}).toggleAttribute("hidden")', lambda: f'el({k}).style.setProperty({q(r.choice(KEYP))},{q(css_value(r))})', lambda: f'el({k}).style.cssText={q(";".join(r.choice(KEYP)+":"+css_value(r) for _ in range(5)))}', lambda: f'el({k}).style.setProperty(P[{r.randrange(500)}%P.length],{q(css_value(r))})',
        lambda: f'el({k}).offsetWidth+el({j}).getBoundingClientRect().x', lambda: f'getComputedStyle(el({k}))[P[{r.randrange(500)}%P.length]]', lambda: f'body().innerText', lambda: f'document.elementsFromPoint({r.randrange(300)},{r.randrange(300)})', lambda: f'el({k}).scrollIntoView()', lambda: f'el({k}).focus()', lambda: f'el({k}).click()', lambda: f'el({k}).requestFullscreen()', lambda: f'el({k}).animate([{{width:"1px",transform:{q(css_value(r))}}},{{width:{q(css_value(r))}}}],{{duration:{r.choice(NUM)},iterations:{r.choice(NUM)}}})', lambda: 'document.getAnimations().forEach(a=>a.cancel())', lambda: 'document.getAnimations().forEach(a=>{a.finish();a.commitStyles()})', lambda: f'getSelection().setBaseAndExtent(el({k}),0,el({j}),0)', lambda: f'getSelection().deleteFromDocument()', lambda: f'document.execCommand("insertHTML",false,{h()})', lambda: f'var g=document.createRange();g.setStart(el({k}),0);g.setEnd(el({j}),0);g.surroundContents(document.createElement("b"));g.extractContents()',
        lambda: f'body().append(Object.assign(document.createElement("script"),{{src:{q(url(r, "js"))}}}))', lambda: f'body().append(Object.assign(document.createElement("script"),{{type:"module",src:{q(url(r, "mod"))}}}))', lambda: f'import({q(url(r, "mod"))}).then(hit,hit)', lambda: f'var l=Object.assign(document.createElement("link"),{{rel:{q(r.choice(("stylesheet", "preload", "icon", "modulepreload", "prefetch")))},href:{q(url(r, r.choice(("css", "font", "png", "js"))))}}});body().append(l);' + r.choice(('', 'setTimeout(()=>l.remove(),5)', 'l.disabled=true', 'l.media="print"')), lambda: f'el({k}).style.background="url({url(r, r.choice(("png", "svg")))})"', lambda: f'body().append(Object.assign(new Image,{{src:{q(url(r, r.choice(("png", "svg"))))}}}))', lambda: f'fetch({q(url(r))}).then(r=>r.clone().{r.choice(("text", "blob", "json", "arrayBuffer", "formData", "bytes"))}()).then(hit,hit)', lambda: f'fetch({q(url(r))}).then(r=>r.body.tee().map(s=>s.cancel())).catch(hit)', lambda: f'fetch({q(url(r))}).then(r=>r.body.pipeThrough(new DecompressionStream("gzip")).pipeTo(new WritableStream)).catch(hit)', lambda: f'fetch("/json/slow/1",{{method:"POST",body:new ReadableStream({{pull(c){{c.enqueue(new Uint8Array(9));c.close()}}}}),duplex:"half"}}).catch(hit)',
        lambda: 'window.stop()', lambda: f'location.href={q(url(r, r.choice(("html", "text"))))}', lambda: 'location.reload()', lambda: 'history.pushState(1,"","?"+N);history.back()', lambda: 'document.fonts.clear()', lambda: 'document.fonts.forEach(f=>{f.family="q";f.load()})', lambda: 'document.styleSheets[0].insertRule("p{color:red}");document.styleSheets[0].deleteRule(0)', lambda: f'document.adoptedStyleSheets=[(s=>(s.replaceSync({q("*{"+r.choice(KEYP)+":"+css_value(r)+"}")}),s))(new CSSStyleSheet)]', lambda: 'print()', lambda: 'indexedDB.deleteDatabase("d1");localStorage.clear()', lambda: 'open("/html/slow/1").close()', lambda: 'var w=open("/html/slow/1");w.document.write("<p>x");w.close()', lambda: 'hit()', lambda: 'document.startViewTransition(hit).skipTransition()', lambda: f'el({k}).togglePopover();el({j}).showModal&&el({j}).showModal()', lambda: 'end=0',
        lambda: 'var x=new XMLHttpRequest;x.open("GET","/json/slow/1",false);x.send()',
    ])()


def canvas(r):
    """Every method of a context by number, with arguments that no caller means."""
    arg = lambda: r.choice([lambda: r.choice(NUM), lambda: r.choice(NUM), lambda: str(r.randrange(40000)), lambda: r.choice(['c.canvas', 'new Image', 'null', 'undefined', '"red"', '"9px serif"', '"copy"', '[1,2,3]', '[NaN,1e38]', 'new Path2D("M0 0L1e38 5z")', 'new Uint8Array(64)', 'new Float32Array(16)', 'new DOMMatrix([1e38,0,0,1e38,0,0])', 'new ImageData(9,9)', 'pick(G,3)', 'pick(G,5)', '{}', 'new ArrayBuffer(0)', '"evenodd"', '"none"'])])()
    kind = r.choice(['2d', '2d', 'webgl', 'webgl2', '2d'])
    size = r.choice(['20,20', '0,5', '300,150', '70000,1', '1e9,1e9', '16384,4096'])
    make = r.choice([f'var v=document.createElement("canvas");[v.width,v.height]=[{size}];body().append(v);var c=v.getContext("{kind}")', f'var c=new OffscreenCanvas({size}).getContext("{kind}")'])
    calls = ';'.join(f'z({r.randrange(400)},[{",".join(arg() for _ in range(r.choice((0, 1, 2, 3, 4, 5, 6, 8, 9))))}])' if r.random() < .8 else f'y({r.randrange(80)},{arg()})' for _ in range(r.choice((5, 20, 60))))
    return f'{make},G=[],M=[],Y=[];for(var n in c)(typeof c[n]=="function"?M:Y).push(n);var z=(k,a)=>{{try{{var o=c[M[k%M.length]](...a);if(o)G.push(o)}}catch(e){{}}}},y=(k,a)=>{{try{{c[Y[k%Y.length]]=a}}catch(e){{}}}};{calls};c.getImageData&&c.getImageData(0,0,2,2)'


EVENTS = 'mutation resize intersection element animation raf micro timer every idle load leave print scroll select toggle slot focus message channel broadcast getter string stream fetch xhr abort worker socket sse image font perf idb dialog view history media hit sort idle2 lock'.split()


def line(r, group):
    if group == 'canvas' or group == 'churn' and r.random() < .03:
        return f'go(()=>{{{canvas(r)}}})()'
    if group == 'css':
        return f'<div style="{";".join(r.choice(KEYP)+":"+css_value(r) for _ in range(r.choice((1, 2, 4)))).replace(chr(34), chr(39))}">{r.choice(HTML[:9])}' if r.random() < .8 else f'go(()=>{{el({r.randrange(60)}).style.setProperty(P[{r.randrange(500)}%P.length],{json.dumps(css_value(r))})}})()'
    acts = ';'.join(op(r) for _ in range(r.choice((1, 1, 2, 3))))
    roll = r.random()
    if roll < .45:
        return f'on.{r.choice(EVENTS)}(go(()=>{{{acts}}}))'
    if roll < .8:
        return f'setTimeout(go(()=>{{{acts}}}),{r.choice((0, 1, 5, 10, 20, 40, 80, 150, 300))})'
    return f'go(()=>{{{acts}}})()'


def page(lines):
    out = ['<!doctype html><body><p id=a>one<div><b>two</b></div>', '<script>'+PRE+'</script>']
    out += [x if x.startswith('<') else '<script>'+x.replace('</script', '<\\/script')+'</script>' for x in lines]
    return '\n'.join(out)


def case(seed, only=''):
    r = random.Random(seed)
    group = only or r.choice(['churn', 'churn', 'churn', 'churn', 'css', 'css', 'canvas'])
    job = dict(what=r.choice(['Screenshot', 'Screenshot', 'Screenshot', 'Pdf', 'Markdown', 'Text']), full_page=r.random() < .3, timeout_ms=r.choice((500, 900, 900, TIMEOUT)))
    if group == 'css':
        job.update(what=r.choice(['Screenshot', 'Pdf']), scale=r.choice([1, 1, 2]))
    if r.random() < .2:
        job['wait_until'] = r.choice(['load', 'domcontentloaded'])
    return dict(seed=seed, group=group, job=job, lines=[line(r, group) for _ in range(r.choice((3, 8, 15, 30)))])


def run(pool, base, c):
    return pool.run(dict(c['job'], html=page(c['lines']), url=base+'/x', allow_private=True))


def same(a, b):
    return a.get('bug', '')[:4] == b.get('bug', '')[:4]


def reduce(binary, base, c, found, seconds, tries=1):
    """Leave lines out while it still fails in a fresh process. Timing matters, so each step may take a few tries."""
    pool, until, lines, n = Pool(binary, 1), monotonic()+seconds, c['lines'], 2
    fails = lambda ls: any(same(found, run(pool, base, dict(c, lines=ls))) for _ in range(tries))
    try:
        while len(lines) > 1 and monotonic() < until:
            size = max(1, len(lines)//n)
            for i in range(0, len(lines), size):
                part = lines[:i]+lines[i+size:]
                if monotonic() > until or part and fails(part):
                    break
            else:
                part = None
            if part and monotonic() < until:
                lines, n = part, max(2, n-1)
            elif size == 1:
                break
            else:
                n = min(len(lines), n*2)
    finally:
        pool.close()
    return dict(c, lines=lines)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('binary', type=Path)
    p.add_argument('--seed', type=int, default=1)
    p.add_argument('--shard', default='1/1')
    p.add_argument('--seconds', type=float, default=60)
    p.add_argument('--only', default='', choices=['', 'churn', 'css', 'canvas'])
    p.add_argument('--batch', type=int, default=12)
    p.add_argument('--out', type=Path, default=Path('out/robust/churn'))
    p.add_argument('--shrink-seconds', type=float, default=25)
    p.add_argument('--replay', nargs='+')
    p.add_argument('--times', type=int, default=3)
    p.add_argument('--known', default='', help='functions, with commas, whose traps to count and not to reduce')
    a = p.parse_args()
    binary, base = a.binary.resolve(), f'http://127.0.0.1:{late.start()}'
    worker.SECONDS = TIMEOUT/1000+2.5
    if a.replay:
        pool, bad = Pool(binary, 1), 0
        for f in a.replay:
            c = json.loads(Path(f).read_text())
            r = [run(pool, base, c) for _ in range(a.times)]
            bugs = [x for x in r if 'bug' in x]
            bad += bool(bugs)
            print(Path(f).name, f'{len(bugs)}/{len(r)}', max(x['ms'] for x in r), (bugs[0]['bug']+' '+bugs[0].get('error', '')[:1500]) if bugs else 'fine')
        pool.close()
        return int(bool(bad))
    i, n = map(int, a.shard.split('/'))
    pool, counts, bugs, slow, end, k = Pool(binary, a.batch), Counter(), Counter(), [], monotonic()+a.seconds, 0
    a.out.mkdir(parents=True, exist_ok=True)
    try:
        while monotonic() < end:
            seed = a.seed*1_000_000+k*n+i
            k += 1
            c = case(seed, a.only)
            r = run(pool, base, c)
            counts[c['group']] += 1
            slow.append((r['ms'], seed))
            if 'bug' in r:
                if any(k and k in r.get('error', '') for k in a.known.split(',')):
                    bugs['known'] += 1
                    continue
                bugs[r['bug']] += 1
                f = a.out/f'{r["bug"].replace(":", "-")}-{seed}.json'
                f.write_text(json.dumps(dict(c, found=r)))
                if a.shrink_seconds:
                    c = reduce(binary, base, c, r, a.shrink_seconds, 2)
                f.write_text(json.dumps(dict(c, found=r), indent=1))
                where = [x.split('(')[0].strip() for x in r.get('error', '').splitlines() if 'trap' in x or x.strip().startswith('#')][:4]
                print(f, r['bug'], round(r['ms']), r['peak'] >> 20, 'MB', len(c['lines']), 'lines', where, flush=True)
    finally:
        pool.close()
    print(json.dumps(dict(cases=sum(counts.values()), groups=counts, bugs=bugs, slowest=sorted(slow, reverse=True)[:2])))
    return int(bool(bugs))


if __name__ == '__main__':
    # `timeout` must not leave browsers behind.
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
    raise SystemExit(main())
