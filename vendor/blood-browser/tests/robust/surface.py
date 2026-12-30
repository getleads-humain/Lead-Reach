"""What scripts can reach, as read from the binary itself: python3 surface.py BIN writes surface.json.

Each expression in MAKE gives one receiver; the file lists the methods and
attributes on its prototype chain. The fuzzer only names what exists, so a
missing API costs nothing. Run again when bindings are added.
"""
import json
from pathlib import Path
import sys

FILE = Path(__file__).with_name('surface.json')
TAGS = ('a area audio button canvas details dialog fieldset form iframe img input label link '
        'map meter object ol option output progress script select slot source style table tbody '
        'td template textarea time tr video svg').split()
MAKE = [f'document.createElement("{t}")' for t in TAGS] + '''
document.querySelector("main")
document.querySelector("#t")
document.querySelector("#f")
document.querySelector("#s")
document.querySelector("svg")
document.querySelector("path")
document.createElement("div").attachShadow({mode:"open"})
document.createElementNS("urn:x","a:b")
document.createTextNode("ab京")
document.createComment("x")
document.createDocumentFragment()
document.createRange()
document.createTreeWalker(document,-1)
document.createNodeIterator(document,-1)
document.implementation.createHTMLDocument("x")
document.implementation
document.createEvent("Event")
document.createAttribute("x")
document.querySelector("main").attributes
document.querySelector("main").classList
document.querySelector("main").dataset
document.querySelector("main").style
document.querySelectorAll("p")
document.getElementsByTagName("*")
document.querySelector("#f").elements
document.querySelector("#s").options
document.styleSheets[0]
document.styleSheets
document.styleSheets[0].cssRules
document.styleSheets[0].cssRules[0]
document.styleSheets[0].cssRules[1]
document.fonts
document
window
getSelection()
getComputedStyle(document.querySelector("main"))
matchMedia("(width>1px)")
document.querySelector("canvas").getContext("2d")
document.querySelector("canvas").getContext("2d").createLinearGradient(0,0,9,9)
document.querySelector("canvas").getContext("2d").measureText("x")
new OffscreenCanvas(20,20)
new OffscreenCanvas(20,20).getContext("2d")
new Path2D("M0 0L9 9")
new ImageData(4,4)
new DOMMatrix()
new DOMPoint(1,2,3,4)
new DOMRect(1,2,3,4)
new DOMQuad()
new DOMParser()
new XMLSerializer()
new XPathEvaluator()
document.evaluate("//p",document,null,0,null)
new MutationObserver(()=>{})
new IntersectionObserver(()=>{})
new ResizeObserver(()=>{})
new Event("x",{bubbles:true})
new CustomEvent("x",{detail:{}})
new KeyboardEvent("keydown",{key:"a"})
new MouseEvent("click")
new AbortController()
AbortSignal.timeout(1)
new MessageChannel()
new MessageChannel().port1
new BroadcastChannel("x")
new Headers([["a","b"]])
new Request("data:,x")
new Response("abc")
new XMLHttpRequest()
new FormData(document.querySelector("#f"))
new Blob(["abc"])
new File(["abc"],"x")
new FileReader()
new URL("https://a.b/c?d#e")
new URLSearchParams("a=1&b=2")
new ReadableStream({pull(c){c.enqueue("x")}})
new ReadableStream({type:"bytes",pull(c){c.enqueue(new Uint8Array(4))}})
new ReadableStream({pull(c){c.enqueue("x")}}).getReader()
new WritableStream({})
new WritableStream({}).getWriter()
new TransformStream({})
new TextDecoder("utf-16le")
new TextEncoder()
new TextDecoderStream()
new CompressionStream("gzip")
new DecompressionStream("deflate")
new Image()
new Option("a")
new Audio()
new CSSStyleSheet()
customElements
localStorage
navigator
history
location
performance
screen
crypto
crypto.subtle
console
scheduler
CSS
visualViewport
indexedDB
caches
cookieStore
document.timeline
new Array(3)
[3,1,2]
[[1,[2]],,4]
"ab京🐝c"
(5)
12345678901234567890n
Symbol.iterator
/(?<x>a)|b/gd
new Date(0)
new Map([[1,2],["a",{}]])
new Set([1,"a",{}])
new WeakMap()
new WeakSet()
new WeakRef({})
new FinalizationRegistry(()=>{})
new ArrayBuffer(16)
new ArrayBuffer(8,{maxByteLength:64})
new SharedArrayBuffer(16)
new DataView(new ArrayBuffer(16))
new Uint8Array([1,2,3])
new Float64Array(4)
new Uint32Array(new ArrayBuffer(8,{maxByteLength:64}))
new BigInt64Array(2)
new Uint8ClampedArray(5)
Promise.resolve(1)
Promise.reject(1).catch(()=>{})&&Promise.resolve()
new Proxy({},{})
new Proxy([],{get(t,k){return t[k]}})
function*(){yield 1;yield 2}()
async function*(){yield 1}()
[1,2].values()
new Map([[1,2]]).entries()
"ab".matchAll(/./g)
Iterator.from([1,2,3])
new DisposableStack()
new AsyncDisposableStack()
new Error("x",{cause:1})
new AggregateError([1])
new Intl.NumberFormat("de",{style:"currency",currency:"EUR"})
new Intl.DateTimeFormat("ar",{dateStyle:"full"})
new Intl.Collator("sv")
new Intl.PluralRules("pl")
new Intl.RelativeTimeFormat("en")
new Intl.ListFormat("en")
new Intl.Segmenter("ja",{granularity:"word"})
new Intl.Segmenter("ja").segment("ab京🐝c")
new Intl.Locale("zh-Hant-TW")
new Intl.DisplayNames("en",{type:"region"})
new Intl.DurationFormat("en")
Temporal.Now
Temporal.PlainDate.from("2024-02-29")
Temporal.PlainDateTime.from("2024-02-29T12:00")
Temporal.PlainTime.from("12:34:56.789")
Temporal.PlainYearMonth.from("2024-02")
Temporal.PlainMonthDay.from("02-29")
Temporal.Instant.from("2024-02-29T12:00Z")
Temporal.ZonedDateTime.from("2024-02-29T12:00[UTC]")
Temporal.Duration.from("P1Y2M3DT4H")
Object
Reflect
Math
JSON
Atomics
Array
String
Number
BigInt
Symbol
Promise
Proxy
Function
RegExp
Date
Map
Uint8Array
ArrayBuffer
Iterator
Intl
URL
Response
AbortSignal
Error
Temporal.PlainDate
Temporal.Duration
Temporal.Instant
Temporal.ZonedDateTime
Temporal.PlainDateTime
globalThis
'''.strip().splitlines()

BODY = '''<style>main{color:red;--a:1}@media screen{p{margin:1px}}</style>
<main id=y class="x z">42 <a href="./x">link</a><p id=t>one <b>two</b></p><p>京<ul><li>1<li>2</ul></main>
<form id=f><input name=a value=b><input type=checkbox name=c><select id=s name=s><option>1<option selected>2</select><textarea name=u>t</textarea><button>go</button></form>
<canvas width=40 height=30></canvas><svg width=30 height=30><path d="M0 0L9 9"/><text>x</text></svg>
<table><caption>c<tr><td>1<td>2</table>
'''

# {on: {level: [[name, arity or -1 writable or -2 read only]]}, by: {expression: [level]}}, where a level
# is one object of a prototype chain, shared by the receivers that inherit from it.
WALK = '''(()=>{const on={},by={},ids=new Map();const skip=new Set(["constructor","caller","callee","arguments"]);
for(const [src,o] of LIST()){if(o===undefined||o===null)continue;const own=by[src]=[];
 let p=Object(o),hop=0;for(;p&&hop<9;p=Object.getPrototypeOf(p),hop++){
  if((p===Object.prototype||p===Function.prototype)&&hop)break;
  if(ids.has(p)){own.push(ids.get(p));continue}
  const m=[];for(const k of Reflect.ownKeys(p)){const n=typeof k==="symbol"?"@@"+k.description:k;
   if(skip.has(n)||/^\\d+$/.test(n)||(src==="window"||src==="globalThis")&&/^[A-Z]/.test(n))continue;
   const d=Reflect.getOwnPropertyDescriptor(p,k);if(!d)continue;
   m.push([n,typeof d.value==="function"?d.value.length:d.set||d.writable?-1:-2])}
  if(!m.length)continue;
  const id=ids.size+":"+(hop?String(p[Symbol.toStringTag]||p.constructor?.name||"?"):"own");
  ids.set(p,id);on[id]=m;own.push(id)}}
return {on,by}})()'''


def source():
    items = ','.join('()=>[' + json.dumps(s) + ',(' + s + ')]' for s in MAKE)
    return WALK.replace('LIST()', f'[{items}].flatMap(f=>{{try{{return [f()]}}catch(e){{return []}}}})')


def main():
    from worker import Worker
    w = Worker(sys.argv[1])
    try:
        out, body = w.ask(dict(what='Evaluate', html=BODY, url='https://x.invalid/', source=source(), timeout_ms=8000), 10)
    finally:
        w.close()
    if out['fail'] != 'None':
        raise SystemExit(out)
    surface = json.loads(body)
    # One line per level, so that a new binding is a small diff.
    row = lambda table: ',\n'.join(json.dumps(k) + ':' + json.dumps(v, separators=(',', ':')) for k, v in table.items())
    FILE.write_text('{"on":{\n' + row(surface['on']) + '\n},"by":{\n' + row(surface['by']) + '\n}}\n')
    print(len(surface['by']), 'receivers', sum(map(len, surface['on'].values())), 'members; not made:',
          [s for s in MAKE if s not in surface['by']])


if __name__ == '__main__':
    main()
