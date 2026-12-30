"""Scripts and pages that ask for too much, kept as they were found. Each took down a worker, or the
machine's memory, or minutes, before it had a limit; each must now end in 2 s below 500 MB, with a
result or an error that says why."""

# One expression or loop a line: whatever a script can pile up.
GROWTH = r'''Object.entries("x".repeat(3e7)).length
({..."x".repeat(3e7)});1
for(let k in new Uint8Array(3e7)){break};1
let n=0;for(let i=0;i<8e6;i++)({a:i});1
for(;;)eval("1")
for(let i=0;i<2e5;i++)new Function("return "+i);1
for(;;)Promise.resolve().then(()=>1)
for(;;)setTimeout(()=>1,1e6)
for(;;)new URL("https://a.b/")
for(;;)document.createElement("p")
for(;;)new DOMMatrix()
for(;;)new Event("x")
for(;;)new Blob(["aaaaaaaaaaaaa"])
for(;;)document.createElement("canvas").getContext("2d").fillRect(0,0,1,1)
for(;;)new OffscreenCanvas(1000,1000).getContext("2d")
let a=[];for(;;)a.push(new OffscreenCanvas(1000,1000).getContext("2d"))
for(;;)new ImageData(500,500)
for(;;)new MessageChannel()
for(;;)new XMLHttpRequest()
for(;;)fetch("data:,x")
for(;;)document.implementation.createHTMLDocument("x")
for(;;)document.querySelectorAll("*")
for(;;)new Path2D("M0 0L9 9")
for(;;)new ReadableStream()
let d=document.createElement("p");for(;;){let x=d.cloneNode(true);d.append(x)}
document.body.innerHTML="<p>x";for(;;)document.body.innerHTML+=document.body.innerHTML
for(;;)new Image().src="data:image/gif,"+Math.random()
let s="<p>x</p>".repeat(1e6);for(;;)document.body.innerHTML=s
let t=document.body.appendChild(document.createTextNode("x"));for(;;)t.data+=t.data
for(;;)document.body.setAttribute("a",document.body.getAttribute("a")+document.body.getAttribute("a"))
let s="x".repeat(1e7),a=[];for(;;)a.push(new Blob([s]))
let s="x".repeat(1e7);for(let i=0;;i++)document.body.setAttribute("a"+i,s)
let m=new MutationObserver(()=>1);m.observe(document,{childList:true,subtree:true});for(;;)document.body.append("x")
for(let i=0;;i++)performance.now()
let s="";for(;;){s+="<b>";document.body.insertAdjacentHTML("beforeend",s)}
for(;;)document.write("<p>x".repeat(1000))
let f=new FormData;for(;;)f.append("a","x".repeat(1e6))
let u=new URLSearchParams;for(;;)u.append("a","x".repeat(1e6))
for(;;)document.styleSheets
let e=document.createElement("style");document.head.append(e);for(;;)e.sheet.insertRule("p{color:red}")
let c=document.createElement("canvas").getContext("2d");for(;;){c.save()}
let c=document.createElement("canvas").getContext("2d");for(;;){c.lineTo(1,2)}
let r=new ReadableStream({start(c){for(;;)c.enqueue("x".repeat(1e5))}})
let x=[];for(;;)x.push(structuredClone(new Uint8Array(1e6)))
for(;;)new TextDecoder().decode(new Uint8Array(1e6))
let e=new EventTarget;for(;;)e.addEventListener("a"+Math.random(),()=>1)
for(;;)document.title+=document.title+"x"
for(;;)history.replaceState("x".repeat(1e6),"","")
let h=new Headers;for(let i=0;;i++)h.append("a"+i,"x".repeat(1e5))
let w=[];for(;;)w.push(new Path2D().rect(1,2,3,4))
let p=new Path2D;for(;;)p.addPath(p)
"a".padEnd(5e8,"b").split("")
Array(1e8).join("x").length
new Array(5e7).fill(0).map(x=>[x])
let a=[1];for(;;)a=a.concat(a)
let a=[1];for(;;)a.push(...a)
[].concat(...Array(3e4).fill(Array(3e4).fill(1)))
let s=new Set;for(;;)s.add({})
BigInt("9".repeat(1e6))**9n
let b=2n;for(;;)b*=b
"x".repeat(5e8).replace(/x/g,"yy")
JSON.stringify("\u0001".repeat(9e7))
encodeURIComponent("京".repeat(9e7))
new Uint8Array(2e8).join()
new Intl.Segmenter().segment("x".repeat(1e7))[Symbol.iterator]().next()
let o={};for(let i=0;;i++)Object.defineProperty(o,"a"+i,{get(){return 1}})
'''.strip().splitlines()

GROW = '<body><script>for(let i=0;i<%d;i++)document.body.append(document.createElement("%s"),"x")</script>'
LARGE = {'nested-wrap': '<div style="display:flex;flex-wrap:wrap"><div>a</div>'*100+'x',
    'nested-min-height': '<!doctype html>'+'<div style="display:flex;flex-wrap:wrap;min-height:50%"><div>a</div>'*100+'x',
    'document-fonts': '<p>x<script>document.fonts.ready.then(()=>document.title="y")</script>',
    'turned-shadows': '<p style="transform:rotate(3deg);box-shadow:0 0 2000px red">x</p>'*200,
    'million br':'<br>'*10**6,
    '2M p':'<p>x</p>'*10**6,
    'grown 1M':GROW%(500000, 'p'),
    'grown 2M':GROW%(10**6, 'b'),
    'styled':'<style>'+''.join('.c%d{color:red}'%i for i in range(50000))+'</style>'+'<p class=c5>x'*50000,
    'attrs':'<p '+' '.join('a%d=1'%i for i in range(100000))+'>x',
    'bigtext':'word '*2*10**6,
    'longword':'x'*5*10**6,
    'cells':'<table>'+('<tr>'+'<td>x'*1000)*200,
    'colspan':'<table><tr>'+'<td colspan=1000 rowspan=60000>x'*2000,
    'grid':'<div style="display:grid;grid-template-columns:repeat(10000,1px);grid-template-rows:repeat(10000,1px)">'+'<i>x</i>'*20000,
    'gridspan':'<div style="display:grid">'+'<i style="grid-area:span 9999/span 9999">x</i>'*2000,
    'flexwrap':'<div style="display:flex;flex-wrap:wrap">'+'<i>x</i>'*100000,
    'lists':'<ol>'+'<li>x'*100000,
    'inlineblocks':'<i style="display:inline-block">x</i>'*50000,
    'abs':'<div style="position:absolute;z-index:1">x</div>'*50000,
    'shadow':'<p style="box-shadow:0 0 50px red">x</p>'*20000,
    'bidi':'<bdo dir=rtl>אב x'*30000,
    'has':'<style>:has(b) p,p:has(+p),div:has(*) *{color:red}</style>'+'<div><p>x<b>'*5000,
    'nth':'<style>:nth-last-child(2n+1 of p),p:nth-child(3n of :not(b)){color:red}</style>'+'<p>x'*30000,
    'sib':'<style>b~p~p~p~p~i{color:red}p~p~p{color:blue}</style>'+'<p>x'*30000,
    'counters':'<style>p{counter-increment:a}p::before{content:counters(a,".")}</style>'+'<p>x'*50000,
    'vars':'<style>'+''.join(':root{--a%d:var(--a%d)var(--a%d)}'%(i,i+1,i+1) for i in range(60))+'p{width:var(--a0)}</style><p>x',
    'gradient':'<p style="background:repeating-linear-gradient(red,blue .001px)">x</p>'*50,
    'svg':'<svg>'+'<path d="M0 0L9 9 5 5"/>'*50000,
    'use':'<svg>'+''.join('<g id=a%d><use href="#a%d"/><use href="#a%d"/></g>'%(i,i+1,i+1) for i in range(40))+'<rect id=a40 width=9 height=9 />',
    'svgdash':'<svg><path stroke="red" stroke-dasharray=".0001" d="M0 0L9999 9999"/></svg>',
    'longpath':'<svg><path stroke=red d="M0 0'+'L9 9 5 5'*200000+'"/></svg>',
    'filter':'<div style="filter:'+'blur(5px) '*300+'">x</div>',
    'columns':'<div style="column-count:1000">'+'<p>x'*20000,
    'fonts':''.join('<p style="font-size:%dpx">x京'%(i%900) for i in range(5000)),
    'bigfont':'<p style="font-size:100000px">ag',
    'zwj':'👨‍'*200000,
    'combining':'a'+'\u0301'*300000,
    'mathdeep':'<math>'+'<mrow>'*3000}

# How a function `f` can call itself through the engine: `f` runs, and once the stack is used up a
# RangeError that scripts can catch comes back.
REENTRY = {'forEach':'[1].forEach(f)',
    'getter':'({get x(){f()}}).x','valueOf':'+{valueOf(){f()}}',
    'proxy':'new Proxy({},{get(){f()}}).x',
    'proxycall':'new Proxy(function(){},{apply(){f()}})()',
    'sort':'[2,1].sort(()=>{f();return 1})',
    'replace':'"a".replace(/a/,f)',
    'json':'JSON.stringify({toJSON(){f()}})',
    'parse':'JSON.parse("[1]",f)',
    'construct':'Reflect.construct(class{constructor(){f()}},[])',
    'super':'new (class extends (class{constructor(){f()}}){})',
    'iter':'[...{[Symbol.iterator](){f()}}]',
    'spread':'f(...[])',
    'apply':'f.apply(null,[])',
    'bind':'f.bind(1)()',
    'eval':'eval("f()")',
    'ieval':'(0,eval)("f()")',
    'event':'(()=>{let t=new EventTarget;t.addEventListener("a",f);t.dispatchEvent(new Event("a"))})()',
    'click':'(()=>{let t=document.createElement("a");t.onclick=f;t.click()})()',
    'gen':'[...function*(){f()}()]',
    'map':'new Map([[1,1]]).forEach(f)',
    'from':'Array.from([1],f)',
    'tostr':'`${{toString(){f()}}}`',
    'reflectget':'Reflect.get({get x(){f()}},"x")',
    'write':'document.write("<script>f()<\\/script>")',
    'custom':'(()=>{let c=class extends HTMLElement{constructor(){super();f()}};customElements.define("x-"+n,c);new c})()',
    'clone':'structuredClone({get x(){f()}})',
    'import':'Promise.resolve({get then(){f()}})',
    'walker':'document.createTreeWalker(document,-1,{acceptNode(){f();return 1}}).nextNode()',
    'typed':'new Uint8Array(1).map(f)',
    'bigcat':'[1].concat({[Symbol.isConcatSpreadable]:true,length:1,get 0(){f()}})'}

# What needs stack of its own, called at the deepest level there is.
LEAF = {'none':'0',
'layout':'(document.body.innerHTML="<div>".repeat(3000)+"x",document.body.offsetWidth)',
'flex':'(document.body.innerHTML="<div style=display:flex>".repeat(3000)+"x",document.body.offsetWidth)',
'grid':'(document.body.innerHTML="<div style=display:grid>".repeat(3000)+"x",document.body.offsetWidth)',
'table':'(document.body.innerHTML="<table><tr><td>".repeat(600)+"x",document.body.offsetWidth)',
'inline':'(document.body.innerHTML="<b>".repeat(3000)+"x",document.body.offsetWidth)',
'float':'(document.body.innerHTML="<div style=float:left>".repeat(3000)+"x",document.body.offsetWidth)',
'iblock':'(document.body.innerHTML="<div style=display:inline-block>".repeat(3000)+"x",document.body.offsetWidth)',
'innerText':'(document.body.innerHTML="<div>".repeat(3000)+"x",document.body.innerText.length)',
'dom-deep':'(()=>{let d=document.body;for(let i=0;i<20000;i++){let x=document.createElement("p");d.append(x);d=x};document.body.offsetWidth;document.body.outerHTML;document.body.cloneNode(true);document.querySelectorAll(":has(b)");document.body.textContent;document.body.normalize()})()',
'dom-flex':'(()=>{let d=document.body;for(let i=0;i<20000;i++){let x=document.createElement("p");x.style.display="flex";d.append(x);d=x};document.body.offsetWidth})()',
'svg':'(()=>{let d=document.body;for(let i=0;i<20000;i++){let x=document.createElementNS("http://www.w3.org/2000/svg",i?"g":"svg");d.append(x);d=x};document.body.offsetWidth})()',
'eval':'(()=>{try{eval("(".repeat(5000)+"0"+")".repeat(5000))}catch(e){}})()',
'evalarr':'(()=>{try{eval("[".repeat(5000)+"0"+"]".repeat(5000))}catch(e){}})()',
'evalfn':'(()=>{try{eval("()=>{".repeat(5000)+"0"+"}".repeat(5000))}catch(e){}})()',
'evalblk':'(()=>{try{eval("{".repeat(5000)+"0"+"}".repeat(5000))}catch(e){}})()',
'evalplus':'(()=>{try{eval("1"+"+1".repeat(30000))}catch(e){}})()',
'evalcls':'(()=>{try{eval("(class{x=".repeat(3000)+"0"+"})".repeat(3000))}catch(e){}})()',
'evaltpl':'(()=>{try{eval("`${".repeat(3000)+"0"+"}`".repeat(3000))}catch(e){}})()',
'evalpat':'(()=>{try{eval("let "+"[".repeat(3000)+"a"+"]".repeat(3000)+"=1")}catch(e){}})()',
'evalelse':'(()=>{try{eval("if(0);else ".repeat(9000)+"0")}catch(e){}})()',
'evallabel':'(()=>{let s="";for(let i=0;i<5000;i++)s+="a"+i+":";try{eval(s+"0")}catch(e){}})()',
'evalunary':'(()=>{try{eval("!".repeat(9000)+"0")}catch(e){};try{eval("a=".repeat(9000)+"0")}catch(e){};try{eval("1?".repeat(9000)+"0"+":0".repeat(9000))}catch(e){};try{eval("new ".repeat(9000)+"Date")}catch(e){};try{eval("f"+"()".repeat(9000))}catch(e){};try{eval("x=>".repeat(9000)+"0")}catch(e){};try{eval("2**".repeat(9000)+"0")}catch(e){}})()',
'json':'(()=>{try{JSON.parse("[".repeat(20000)+"]".repeat(20000))}catch(e){}})()',
'jsonout':'(()=>{let a=[];for(let i=0;i<20000;i++)a=[a];try{JSON.stringify(a)}catch(e){};try{structuredClone(a)}catch(e){};try{String(a)}catch(e){};try{a.flat(1/0)}catch(e){}})()',
'regex':'(()=>{try{new RegExp("(".repeat(3000)+"a"+")".repeat(3000)).test("a")}catch(e){};try{new RegExp("(?:a|".repeat(3000)+"a"+")".repeat(3000)).test("b")}catch(e){};try{/^(a|b)*$/.test("ab".repeat(200000))}catch(e){}})()',
'rope':'(()=>{let s="a";for(let i=0;i<200000;i++)s="b"+s+"c";return s.length+s.charCodeAt(5)})()',
'bound':'(()=>{let g=()=>1;for(let i=0;i<20000;i++)g=g.bind(0);try{g()}catch(e){}})()',
'proxychain':'(()=>{let g={};for(let i=0;i<20000;i++)g=new Proxy(g,{});for(const h of [()=>g.x,()=>g.x=1,()=>"x"in g,()=>Object.keys(g),()=>Object.getPrototypeOf(g),()=>Array.isArray(g),()=>delete g.x]){try{h()}catch(e){}}})()',
'protochain':'(()=>{let g={};for(let i=0;i<200000;i++)g=Object.create(g);g.zzz;"q" in g})()',
'sel':'(()=>{for(const x of [":is(",":not(",":has(",":where("])try{document.querySelector(x.repeat(3000)+"a"+")".repeat(3000))}catch(e){}})()',
'calc':'(()=>{document.body.style.width="calc(".repeat(3000)+"1px"+")".repeat(3000);document.body.style.cssText="--a:"+"(".repeat(9000);getComputedStyle(document.body).width;document.body.offsetWidth})()',
'css':'(()=>{let s=document.createElement("style");s.textContent="@media all{".repeat(3000)+"p{color:red}";document.head.append(s);let t=document.createElement("style");t.textContent="p{&{".repeat(3000);document.head.append(t);document.body.offsetWidth})()',
'path':'(()=>{let c=document.createElement("canvas").getContext("2d");for(let i=0;i<20000;i++)c.save();c.font="9px x";c.fillText("a",0,0);for(let i=0;i<300;i++)c.beginPath?.()})()',
'xpath':'(()=>{for(const x of ["(","not(","-","a["])try{document.evaluate(x.repeat(3000)+"1"+(x=="-"?"":x=="a["?"]":")").repeat(3000),document,null,0,null)}catch(e){}})()',
'clone':'(()=>{let a={};for(let i=0;i<20000;i++)a={a,b:new Map([[a,a]])};try{structuredClone(a)}catch(e){}})()',
'range':'(()=>{let d=document.createElement("p");for(let i=0;i<20000;i++){let x=document.createElement("p");x.append(d);d=x};let r=document.createRange();r.selectNodeContents(d);r.cloneContents();r.extractContents()})()',
'adopt':'(()=>{let D=document.implementation.createHTMLDocument("x");let d=document.createElement("p");for(let i=0;i<20000;i++){let x=document.createElement("p");x.append(d);d=x};D.body.append(d);document.importNode(d,true);d.isEqualNode(d.cloneNode(true));new XMLSerializer().serializeToString(d)})()',
'shadow':'(()=>{let d=document.body;for(let i=0;i<3000;i++){let x=document.createElement("div");d.append(x);d=x.attachShadow({mode:"open"})};document.body.offsetWidth})()',
}


def recursion():
    for name, call in REENTRY.items():
        yield 're-'+name, 'var n=0;function f(){n++;'+call+';return 1}var m;try{f()}catch(e){m=String(e)};[n,m]'
    for name, last in LEAF.items():
        # The error of the last level is caught there, and the leaf runs with almost no stack left.
        yield 'leaf-'+name, ('var n=0;function f(){n++;try{structuredClone({get x(){f()}})}catch(e){if(!globalThis.done){globalThis.done=1;'
                             + last + '}}return 1};f();n')
