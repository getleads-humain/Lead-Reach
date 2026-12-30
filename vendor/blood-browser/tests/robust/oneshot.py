#!/usr/bin/env python3
"""One call on one huge value: does any built-in take far more memory or time than the page may have?

    timeout 110 python3 tests/robust/oneshot.py BIN [--shard 1/4] [--list]

The page's limits are looked at between steps of a script. A native that makes something large out of something
large can pass them in one go. This calls every method of the built-in prototypes and constructors on a few values
near the limits of what a script can make, and reports what goes over a gigabyte, traps, or doesn't come back.
"""
import argparse
from collections import Counter
import json
from pathlib import Path
import signal
import sys

import worker
from worker import Pool

HUGE = {
    'ascii': '"x".repeat(9e7)', 'wide': '"\\u4e00".repeat(4e7)', 'words': '"ab ".repeat(2e7)', 'digits': '"7".repeat(3e7)', 'percent': '"%41".repeat(1e7)', 'lines': '"<b>\\n".repeat(5e6)',
    'bytes': 'new Uint8Array(1e8)', 'floats': 'new Float64Array(1e7).fill(.1)', 'buffer': 'new ArrayBuffer(1e8)', 'array': 'new Array(4e6).fill(1)', 'holes': '(a=>(a[4e7]=1,a))([])', 'strings': 'new Array(1e3).fill("y".repeat(1e6))',
    'set': 'new Set(Array(1e6).keys())', 'bigint': '1n<<30000000n',
}
# {name: expression with X for the value}, tried on every value it makes sense for.
CALLS = {
    **{f'String.{m}': f'String.prototype.{m}.call(X{a})' for m, a in {
        'at': ',5', 'big': '', 'charAt': ',9', 'codePointAt': ',9', 'concat': ',X', 'endsWith': ',"y"', 'includes': ',"xy"', 'indexOf': ',"xy"', 'isWellFormed': '', 'lastIndexOf': ',"yx"', 'link': ',X', 'localeCompare': ',X', 'match': ',/./g', 'match2': ',/(x)*y/', 'matchAll': ',/x/g', 'normalize': ',"NFKD"', 'padEnd': ',2e8,"ab"', 'padStart': ',2e8,X', 'repeat': ',9', 'replace': ',"x",X', 'replaceAll': ',"x","yy"', 'replace2': ',/x/g,"$&$&"', 'search': ',/y/', 'slice': ',1', 'split': ',""', 'split2': ',/x/', 'startsWith': ',"xy"', 'substring': ',1', 'toLocaleLowerCase': '', 'toLocaleUpperCase': ',"tr"', 'toLowerCase': '', 'toUpperCase': '', 'toWellFormed': '', 'trim': ''}.items()},
    **{f'Array.{m}': f'Array.prototype.{m}.call(X{a})' for m, a in {
        'at': ',1', 'concat': ',X', 'copyWithin': ',0,5', 'entries': '', 'every': ',()=>1', 'fill': ',X', 'filter': ',()=>1', 'findLast': ',()=>0', 'flat': '', 'flatMap': ',x=>[x,x]', 'includes': ',7', 'indexOf': ',7', 'join': '', 'join2': ',"----"', 'lastIndexOf': ',7', 'map': ',x=>[x]', 'push': ',X', 'reduce': ',(a,b)=>b', 'reduceRight': ',(a,b)=>b', 'reverse': '', 'shift': '', 'slice': '', 'some': ',()=>0', 'sort': '', 'splice': ',1,1', 'toReversed': '', 'toSorted': '', 'toSpliced': ',1,1', 'toString': '', 'unshift': ',1', 'with': ',1,2'}.items()},
    **{f'{o}.{m}': f'{o}.{m}(X{a})' for o, ms in {
        'Object': {'assign': ',X', 'entries': '', 'freeze': '', 'getOwnPropertyDescriptors': '', 'getOwnPropertyNames': '', 'keys': '', 'seal': '', 'values': '', 'groupBy': ',x=>x', 'fromEntries': ''},
        'Reflect': {'ownKeys': ''}, 'Array': {'from': '', 'of': ',X'}, 'JSON': {'parse': '', 'stringify': '', 'stringify2': ''}, 'Uint8Array': {'from': ''}, 'Float64Array': {'from': ''}, 'BigInt': {'asUintN': ',X'}, 'String': {'raw': ',X'}, 'RegExp': {'escape': ''}, 'Promise': {'all': '', 'any': ''}, 'URL': {'canParse': ''}, 'CSS': {'escape': '', 'supports': ''}}.items() for m, a in ms.items()},
    **{f'new {c}': f'new {c}(X)' for c in ('Array', 'Blob', 'DOMException', 'Error', 'File', 'Float64Array', 'FormData', 'Function', 'Headers', 'Image', 'Map', 'Number', 'RegExp', 'Set', 'String', 'TextDecoder', 'URL', 'URLSearchParams', 'Uint8Array', 'Uint8ClampedArray', 'BigUint64Array')},
    'spread args': 'Math.max(...X)', 'spread array': '[...X]', 'spread object': '({...X})', 'for in': 'for(let k in X)break', 'for of': 'let n=0;for(let k of X)n++', 'apply': 'Math.max.apply(null,X)', 'template': '`${X}${X}`', 'plus': 'X+X+X', 'eval': 'eval(X)', 'eval2': 'eval("`"+X+"`")', 'to number': '+X', 'parseFloat': 'parseFloat(X)', 'BigInt': 'BigInt(X)', 'big square': 'X*X', 'big text': 'X.toString(3)', 'big power': 'X**3n',
    'toString': 'X.toString()', 'toLocaleString': 'X.toLocaleString()', 'indent': 'JSON.stringify([X],null,"          ")', 'sort by': 'X.sort((a,b)=>b-a)', 'subarray': 'X.slice(1).slice(1)', 'transfer': 'X.transfer(3e8)', 'resizable': 'new ArrayBuffer(8,{maxByteLength:4e9}).resize(1e9)',
    'escape': 'escape(X)', 'unescape': 'unescape(X)', 'encodeURIComponent': 'encodeURIComponent(X)', 'decodeURIComponent': 'decodeURIComponent(X)', 'btoa': 'btoa(X)', 'atob': 'atob(X)', 'structuredClone': 'structuredClone([X,X,X])', 'postMessage': 'postMessage(X)', 'TextEncoder': 'new TextEncoder().encode(X)', 'TextDecoder': 'new TextDecoder("gbk").decode(X)', 'toBase64': 'X.toBase64()', 'toHex': 'X.toHex()', 'fromBase64': 'Uint8Array.fromBase64(X)', 'fromHex': 'Uint8Array.fromHex(X)', 'random': 'crypto.getRandomValues(X)', 'digest': 'crypto.subtle.digest("SHA-512",X)',
    'innerHTML': 'document.body.innerHTML=X', 'textContent': 'document.body.textContent=X;document.body.innerText', 'setAttribute': 'document.body.setAttribute("a",X);document.body.outerHTML', 'style': 'document.body.style.cssText=X', 'className': 'document.body.className=X;document.body.classList.add("q")', 'sheet': 'new CSSStyleSheet().replaceSync(X)', 'querySelector': 'document.querySelector(X)', 'DOMParser': 'new DOMParser().parseFromString(X,"text/html")', 'xml': 'new DOMParser().parseFromString("<a>"+X+"</a>","text/xml")', 'title': 'document.title=X;document.title', 'cookie': 'document.cookie=X', 'storage': 'localStorage.a=X', 'write': 'document.write(X)', 'value': 'let t=document.createElement("textarea");t.value=X;t.value', 'canvas text': 'document.createElement("canvas").getContext("2d").measureText(X)', 'splitText': 'document.createTextNode(X).splitText(5)', 'object url': 'URL.createObjectURL(new Blob([X,X]))', 'fetch': 'fetch("data:,"+X)', 'FormData': 'let f=new FormData;f.append("a",X);new Response(f).text()', 'Response': 'new Response(X).text()', 'history': 'history.pushState(X,"")', 'worker': 'new Worker("data:text/javascript,"+X)', 'custom event': 'dispatchEvent(new CustomEvent("a",{detail:X}))', 'console': 'console.log(X)', 'setTimeout': 'setTimeout(X)', 'Intl': 'new Intl.Collator().compare(X,X)', 'segmenter': '[...new Intl.Segmenter("en",{granularity:"word"}).segment(X)].length', 'date': 'Date.parse(X)', 'regexp': '/(a+)+$/.test(X)', 'regexp big': 'new RegExp("["+X+"]")', 'symbol': 'Symbol.for(X)', 'property': 'let o={};o[X]=1;Object.keys(o).length', 'union': 'X.union(new Set([1]))', 'compress': 'new Response(new Blob([X]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer()',
}


def cases():
    for value, make in HUGE.items():
        text = make.startswith('"')
        for name, call in CALLS.items():
            if name.startswith('String.') and not text or name.startswith('big ') != (value == 'bigint') and (name.startswith('big ') or value == 'bigint' and name not in ('toString', 'toLocaleString', 'template', 'BigInt')):
                continue
            yield f'{name} on {value}', f'let v={make};{call.replace("stringify2(X", "stringify({a:X,b:[X]}").replace("2.call(", ".call(").replace("X", "v")};1'


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('binary', type=Path)
    p.add_argument('--shard', default='1/1')
    p.add_argument('--only', default='')
    p.add_argument('--list', action='store_true', help='print every case with its peak')
    p.add_argument('--slow', type=float, default=3.5, help='seconds that count as not coming back; a job gets 1.5')
    a = p.parse_args()
    i, n = map(int, a.shard.split('/'))
    worker.SECONDS = a.slow
    pool, counts, peaks = Pool(a.binary.resolve(), 1), Counter(), []
    try:
        for at, (name, source) in enumerate(cases()):
            if at % n != i-1 or a.only not in name:
                continue
            r = pool.run(dict(html='<body>', what='Evaluate', source=source, timeout_ms=1500))
            kind = r.get('bug') or ('late' if r['ms'] > 2200 else 'fine')
            counts[kind] += 1
            peaks.append((r.get('peak', 0), name))
            if a.list or kind != 'fine':
                print(f"{kind:8} {r.get('peak', 0)>>20:5} MB {r.get('ms', 0):7.0f} ms  {name}  {str(r.get('error', ''))[:200]}", flush=True)
    finally:
        pool.close()
    print(json.dumps(dict(counts=counts, highest=[(m >> 20, x) for m, x in sorted(peaks, reverse=True)[:5]])))
    return int(bool(set(counts)-{'fine', 'late'}))


if __name__ == '__main__':
    # `timeout` must not leave browsers behind.
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
    raise SystemExit(main())
