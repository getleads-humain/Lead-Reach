#!/usr/bin/env python3
"""Which page of under 100 KB takes seconds, and does its time grow faster than its size?

    timeout 110 python3 tests/robust/scale.py BIN --shard 1/8 [--seconds 100] [--only TEXT] [--over 700]

Every structure is combined with every style and some scripts, at 100 KB. What takes longer than `--over` ms is run
again at a half and a quarter of the size: the last number is the exponent of the growth (1 is linear).
"""
import argparse
import json
import math
from pathlib import Path
import random
import signal
import sys
from time import monotonic

import worker
from worker import Pool

SIZE = 98_000


def rep(unit, after=''):
    return lambda n: ''.join(unit.replace('@', str(i)) for i in range(max(1, n//len(unit))))+after


def nest(a, b='', inner='x'):
    return lambda n: a*(k := max(1, n//(len(a)+len(b))))+inner+b*k


BODY = {
    'p': rep('<p>some words here'), 'div': rep('<div>a</div>'), 'text': rep('some words in one paragraph '), 'word': rep('x'), 'spaces': rep(' '), 'lines': rep('a\n'), 'inline': rep('<b>a</b> <i>b</i> '), 'span nest': nest('<span>', '</span>'), 'div nest': nest('<div>', '</div>'), 'b misnest': rep('<b><p>x'), 'i misnest': rep('<i><div></i>'), 'a misnest': rep('<a><table><a>'), 'font tags': nest('<font size=1>'), 'open tags': rep('<x@>'),
    'table': lambda n: '<table>'+rep('<tr><td>a<td>b<td>c')(n), 'wide table': lambda n: '<table><tr>'+rep('<td>a')(n), 'spans': lambda n: '<table>'+rep('<tr><td colspan=@ rowspan=9>a<td>b')(n), 'rowspans': lambda n: '<table>'+rep('<tr><td rowspan=60000>a')(n), 'colspans': lambda n: '<table>'+rep('<tr><td colspan=1000>a')(n), 'table nest': nest('<table><td>'), 'cols': lambda n: '<table>'+rep('<col span=1000>')(n)+'<tr><td>a', 'foster': lambda n: '<table>'+rep('<b>x')(n), 'inline tables': rep('<span style=display:inline-table>a</span>'),
    'ul': lambda n: '<ul>'+rep('<li>a')(n), 'ul nest': nest('<ul><li>'), 'floats': rep('<div style=float:left>ab</div>'), 'float mix': rep('<p style=float:right;clear:left;width:@px>ab</p><i>t </i>'), 'float text': lambda n: rep('<img style=float:left width=3 height=@>')(n//2)+rep('word ')(n//2), 'iblock': rep('<b style=display:inline-block>ab</b> '), 'iblock nest': nest('<b style=display:inline-block>', '</b>'), 'abs': rep('<div style="position:absolute;left:@px">a</div>'), 'flex nest': nest('<div style=display:flex>', '</div>'), 'flex wrap nest': nest('<div style="display:flex;flex-wrap:wrap">', '</div>'), 'grid nest': nest('<div style=display:grid>', '</div>'), 'flex col nest': nest('<div style="display:flex;flex-direction:column">', '</div>'), 'table in flex': nest('<div style=display:flex><table><td>'), 'mixed nest': nest('<div style=display:grid><div style=display:flex><div style="float:left">'), 'percent nest': nest('<div style="height:50%;padding:1px">', '</div>'), 'fit nest': nest('<div style=width:fit-content>', '</div>'), 'columns nest': nest('<div style=columns:2>', '</div>'), 'scroll nest': nest('<div style=overflow:auto>', '</div>'), 'opacity nest': nest('<div style=opacity:.9>', '</div>'), 'filter nest': nest('<div style=filter:blur(1px)>', '</div>'), 'clip nest': nest('<div style="overflow:hidden;border-radius:9px">', '</div>'), 'transform nest': nest('<div style="transform:rotate(1deg)">', '</div>'), 'container nest': nest('<div style=container-type:inline-size>', '</div>'),
    'accents': rep('e\u0301\u0302\u0303'), 'only accents': rep('\u0301'), 'emoji': rep('\U0001f469\u200d\U0001f4bb'), 'flags': rep('\U0001f1e6'), 'bidi': rep('ab \u05d0\u05d1 12 '), 'bidi marks': rep('\u202e\u2066a'), 'arabic': rep('\u0633\u0644\u0627\u0645'), 'cjk': rep('\u6f22\u5b57'), 'thai': rep('\u0e20\u0e32\u0e29\u0e32'), 'khmer': rep('\u1781\u17d2\u1798\u17c2'), 'hangul': rep('\u1100\u1161'), 'shy': rep('a\u00ad'), 'zwsp': rep('a\u200b'), 'wbr': rep('a<wbr>'), 'br': rep('a<br>'), 'ruby': rep('<ruby>a<rt>b</ruby>'), 'hyphens': rep('ab-'), 'slashes': rep('a/'), 'brackets': rep('('), 'nbsp': rep('a&nbsp;'), 'entities': rep('&notit;'), 'ampersands': rep('&'), 'tabs': rep('a\t'), 'fallback': rep('a\u0f40\u10a0\u13a0\u1680\u2d30'),
    'attributes': lambda n: '<p '+rep('a@=1 ')(n)+'>x', 'same attributes': lambda n: '<p '+rep('a=1 ')(n)+'>x', 'classes': lambda n: '<p class="'+rep('c@ ')(n)+'">x', 'long id': lambda n: '<p id='+'a'*n+'>x', 'ids': rep('<i id=a@></i>'), 'same id': rep('<i id=a></i>'), 'comments': rep('<!--->'), 'comment': lambda n: '<!--'+'-'*n, 'lt': rep('<'), 'end tags': rep('</p>'), 'cdata': lambda n: '<svg>'+rep('<![CDATA[x]]>')(n), 'select': lambda n: '<select>'+rep('<option>a')(n), 'selects': rep('<select><option>a</select>'), 'inputs': rep('<input value=a>'), 'textareas': rep('<textarea>a</textarea>'), 'buttons': rep('<button>a</button>'), 'radio': rep('<input type=radio name=a checked>'), 'datalist': rep('<input list=l><datalist id=l><option>a</datalist>'), 'details': rep('<details open><summary>a</summary>b</details>'), 'details nest': nest('<details open><summary>'), 'fieldsets': nest('<fieldset><legend>a</legend>', '</fieldset>'), 'templates': nest('<template>', '</template>'), 'shadow': rep('<div><template shadowrootmode=open><slot></slot></template>a</div>'), 'shadow nest': nest('<div><template shadowrootmode=open><slot></slot></template>', '</div>'), 'iframes': rep('<iframe srcdoc=a></iframe>'), 'imgs': rep('<img src=data:,x alt=a>'), 'pictures': rep('<picture><source srcset="a 1x,b 2x"><img></picture>'), 'forms': rep('<form><input></form>'), 'labels': rep('<label>a<input></label>'), 'labels for': rep('<label for=q>a</label>', '<input id=q>'), 'headings': rep('<h2>a</h2>'), 'marquee': rep('<marquee>a</marquee>'), 'popovers': rep('<div popover>a</div>'), 'dialogs': rep('<dialog open>a</dialog>'),
    'svg rects': lambda n: '<svg>'+rep('<rect width=9 height=@ />')(n), 'svg path': lambda n: '<svg><path d="M0 0'+rep('L@ 9 3 @')(n)+'"/>', 'svg stroke': lambda n: '<svg><path fill=none stroke=red stroke-width=9 stroke-linejoin=round d="M0 0'+rep('Q@ 9 3 @')(n)+'"/>', 'svg dash': lambda n: '<svg><path fill=none stroke=red stroke-dasharray=".01" d="M0 0'+rep('L999 @')(n)+'"/>', 'svg arcs': lambda n: '<svg><path d="M0 0'+rep('A9 9 0 1 1 @ 5')(n)+'"/>', 'svg g': lambda n: '<svg>'+nest('<g transform="scale(1)">')(n)+'<rect width=9 height=9 />', 'svg text': lambda n: '<svg>'+rep('<text x=1 y=@>a</text>')(n), 'svg tspans': lambda n: '<svg><text>'+rep('<tspan dx=1>a</tspan>')(n), 'svg use': lambda n: '<svg><g id=g0><rect width=1 height=1 /></g>'+''.join(f'<g id=g{i+1}><use href=#g{i} /><use href=#g{i} /></g>' for i in range(n//60)), 'svg use many': lambda n: '<svg><g id=a>'+'<rect width=1 height=1 />'*(n//50)+'</g>'+'<use href=#a />'*(n//30), 'svg masks': lambda n: '<svg>'+rep('<mask id=m@><rect width=9 height=9 /></mask><rect width=99 height=99 mask=url(#m@) />')(n), 'svg clips': lambda n: '<svg>'+rep('<clipPath id=m@><rect width=9 height=9 /></clipPath><rect width=99 height=99 clip-path=url(#m@) />')(n), 'svg filters': lambda n: '<svg><filter id=f>'+rep('<feGaussianBlur stdDeviation=9 />')(n//20)+'</filter><rect width=300 height=150 filter=url(#f) />', 'svg turbulence': lambda n: '<svg><filter id=f>'+rep('<feTurbulence baseFrequency=.1 numOctaves=99 />')(n//40)+'</filter><rect width=300 height=150 filter=url(#f) />', 'svg pattern': lambda n: '<svg><pattern id=p width=1 height=1 patternUnits=userSpaceOnUse><rect width=.5 height=.5 /></pattern>'+rep('<rect width=300 height=150 fill=url(#p) />')(n), 'svg gradient': lambda n: '<svg><linearGradient id=g>'+rep('<stop offset=.@ stop-color=red />')(n)+'</linearGradient><rect width=300 height=150 fill=url(#g) />', 'svg markers': lambda n: '<svg><marker id=m><rect width=9 height=9 /></marker><path marker-mid=url(#m) d="M0 0'+rep('L@ 9')(n)+'"/>', 'svg textpath': lambda n: '<svg><path id=t d="M0 0'+rep('L@ 9')(n//2)+'"/><text><textPath href=#t>'+'a'*(n//2)+'</textPath></text>', 'math nest': lambda n: '<math>'+nest('<mfrac><mi>a</mi>')(n), 'math row': lambda n: '<math>'+rep('<mi>a</mi>')(n), 'math sqrt': lambda n: '<math>'+nest('<msqrt>')(n), 'math scripts': lambda n: '<math>'+nest('<msup><mi>a</mi>')(n),
}
STYLE = ['', '*{display:flex}', '*{display:grid}', '*{display:inline-block}', '*{display:table}', '*{display:table-cell}', '*{display:inline-flex}', '*{display:contents}', '*{float:left}', '*{position:absolute}', '*{position:sticky;top:0}', '*{position:relative;z-index:1}', 'body{columns:3}', '*{columns:2}', 'body{columns:9;height:90px}', '*{width:min-content}', '*{width:max-content}', '*{width:50%;height:50%}', '*{display:flex;flex-wrap:wrap}', '*{display:grid;grid:auto/repeat(auto-fit,minmax(1px,1fr))}', '*{display:grid;grid:subgrid/subgrid}', '*{display:grid;grid-auto-flow:column dense}', '*{overflow:auto}', '*{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}', '*{writing-mode:vertical-rl}', '*{writing-mode:vertical-rl}*>*{writing-mode:horizontal-tb}', '*{direction:rtl;unicode-bidi:isolate}', '*{text-wrap:balance}', '*{text-wrap:pretty;hyphens:auto}', '*{text-align:justify;text-align-last:justify}', '*{word-break:break-all;width:1px}', '*{overflow-wrap:anywhere;width:9px}', '*{line-clamp:3;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical}', '*{white-space:pre-wrap;tab-size:3}', 'body::first-line{color:red}body::first-letter{float:left;font-size:9em}', '*::before{content:counters(a,".") "x";counter-increment:a}', '*{counter-reset:a}*::after{content:counter(a)}', '*::before{content:open-quote}*::after{content:close-quote}', '*{opacity:.9}', '*{filter:blur(2px)}', '*{mix-blend-mode:multiply}', '*{transform:rotate(1deg)}', '*{transform-style:preserve-3d;transform:rotateX(5deg)}', '*{clip-path:circle(50%)}', '*{mask:linear-gradient(red,transparent)}', '*{box-shadow:0 0 50px red}', '*{text-shadow:0 0 9px red,1px 1px red}', '*{border:3px dotted red;border-radius:9px}', '*{background:conic-gradient(red,blue)}', '*{background:url(data:image/svg+xml,<svg/>)}', '*{outline:auto}', '*{backdrop-filter:blur(3px)}', '*{shape-outside:circle();float:left}', '*{container-type:inline-size}@container (width>1px){*{color:red}}', '*:has(*){color:red}', ':has(+ *){color:red}*:not(:has(b)) *{color:blue}', '* * * * * *{color:red}', '*~*~*{color:red}*+*~*{color:blue}', ':nth-child(2n+1 of *){color:red}:nth-last-of-type(3){color:blue}', ':is(* *,* > *,* ~ *) :where(* *){color:red}', '*{--a:1}*{--b:var(--a)var(--a);--c:var(--b)var(--b)}*{width:var(--c)}', '*{color:color-mix(in lab,currentcolor,red)}', '*{font-size:.99em}', '*{font-size:1.01em;line-height:1.1em}', '*{zoom:1.01}', '*{height:calc(100% - 1px)}', '*{aspect-ratio:1;min-height:1px}', '*{margin:1em;margin-trim:all}', '*{margin:-1px}', '*{position:relative;top:1%;inset:auto}', '*{break-inside:avoid;break-before:column;columns:2}', '*{transition:all 1s}*{animation:a 1s}@keyframes a{to{width:1px}}', '*{contain:size layout}', '*{content-visibility:auto}', '*{text-decoration:underline wavy red}', '*{text-emphasis:dot}', '*{font-variant:small-caps;font-feature-settings:"liga" 0}', '*{letter-spacing:1px;word-spacing:2px}', '*{vertical-align:super}', '*{vertical-align:middle;display:inline-block}', '*{vertical-align:bottom;display:table-cell}', '*{display:ruby}', '*{display:list-item;list-style:lower-roman inside}', '*{resize:both;overflow:scroll}', '*{will-change:transform;isolation:isolate}', '*{border-collapse:collapse;border:1px solid}', '*{table-layout:fixed;width:100%}', '*{all:unset}', '*{initial-letter:3}', '*{page-break-after:always}', '@layer a,b;@layer a{*{color:red}}@scope(body){*{color:blue}}']
SCRIPT = {
    'read layout in a loop': 'for(const e of A.slice(0,2000)){e.style.width=(i++%9)+"px";e.offsetWidth}', 'append and read': 'for(;i<1500;i++){document.body.append(document.createElement("p"));document.body.offsetHeight}', 'innerText': 'for(;i<20;i++)document.body.innerText', 'query each': 'for(const e of A.slice(0,3000))e.querySelectorAll("*").length', 'matches has': 'for(const e of A.slice(0,3000))e.matches(":has(b)")', 'closest': 'for(const e of A)e.closest("q")', 'styles': 'for(const e of A.slice(0,3000))getComputedStyle(e).width', 'class each': 'for(const e of A.slice(0,3000)){e.className="c"+i++;getComputedStyle(e).color}', 'remove front': 'while(document.body.firstChild&&i++<5000)document.body.firstChild.remove()', 'prepend': 'for(;i<3000;i++)document.body.prepend("a")', 'live lists': 'const l=document.getElementsByTagName("*");for(;i<l.length&&i<5000;i++)l[l.length-1-i].title="a"', 'child index': 'for(;i<document.body.childNodes.length&&i<5000;i++)document.body.childNodes[i].nodeType', 'ranges': 'const r=[];for(const e of A.slice(0,1000)){const q=document.createRange();q.selectNodeContents(e);r.push(q)}for(const e of A.slice(0,1000))e.append("x");for(const q of r)q.toString()', 'rects': 'for(const e of A.slice(0,2000))e.getClientRects().length', 'from point': 'for(;i<500;i++)document.elementsFromPoint(i,i)', 'clone': 'document.body.append(document.body.cloneNode(true))', 'observers': 'const o=new MutationObserver(()=>1);for(const e of A.slice(0,2000))o.observe(e,{subtree:true,attributes:true,childList:true});for(const e of A.slice(0,2000))e.title="a"', 'resize observers': 'const o=new ResizeObserver(()=>1),p=new IntersectionObserver(()=>1);for(const e of A){o.observe(e);p.observe(e)}', 'compare': 'for(;i<A.length&&i<3000;i++)A[0].compareDocumentPosition(A[A.length-1-i])', 'split text': 'let t=document.createTextNode("a".repeat(5000));document.body.append(t);while(t.length>1&&i++<5000)t=t.splitText(1);document.body.normalize()', 'text append': 'const t=document.createTextNode("");document.body.append(t);for(;i<5000;i++){t.data+="ab "}t.parentNode.offsetWidth', 'listeners': 'for(const e of A)e.addEventListener("click",()=>1);for(const e of A.slice(0,1000))e.dispatchEvent(new Event("click",{bubbles:true}))', 'selection': 'for(const e of A.slice(0,1000)){getSelection().selectAllChildren(e);getSelection().toString()}', 'insert rules': 'const s=document.createElement("style");document.head.append(s);for(;i<1500;i++){s.sheet.insertRule(".r"+i+" *{color:red}",0);if(i%50==0)document.body.offsetWidth}', 'custom elements': 'customElements.define("x-a",class extends HTMLElement{connectedCallback(){this.offsetWidth}});document.body.innerHTML="<x-a>a</x-a>".repeat(1500)', 'xpath': 'document.evaluate("//*[count(preceding::*)>5]//*[position()=last()]",document,null,6,null).snapshotLength', 'walker': 'const w=document.createTreeWalker(document.body);while(w.nextNode())w.currentNode.parentNode;while(w.previousNode()&&i++<9999);', 'slots': 'for(const e of A.slice(0,1000))try{e.attachShadow({mode:"open"}).innerHTML="<slot></slot>"}catch(q){}', 'outer': 'for(const e of A.slice(0,300))e.outerHTML', 'inner add': 'for(;i<300;i++)document.body.innerHTML+="<b>a</b>"', 'anims': 'for(const e of A.slice(0,2000))e.animate([{opacity:0},{opacity:1}],1000)', 'focus all': 'for(const e of A.slice(0,2000)){e.tabIndex=0;e.focus()}', 'adopt': 'const d=document.implementation.createHTMLDocument("");for(const e of A.slice(0,2000))d.body.append(e);document.body.append(d.body)',
}
CSS = {
    'rules': lambda n: rep('.a@{color:red}')(n), 'rules that match': lambda n: rep('p{color:red}')(n), 'selector list': lambda n: rep('p,')(n)+'p{color:red}', 'long selector': lambda n: rep('* ')(n)+'{color:red}', 'child selector': lambda n: rep('*>')(n)+'*{color:red}', 'compound': lambda n: 'p'+rep('.a')(n)+'{color:red}', 'nots': lambda n: 'p'+rep(':not(.a)')(n)+'{color:red}', 'is nest': lambda n: ':is('*(n//5)+'p'+')'*(n//5)+'{color:red}', 'has': lambda n: rep(':has(.a@){color:red}')(n), 'nesting': lambda n: 'p{'*(n//3)+'color:red', 'nesting &': lambda n: rep('&,& p{')(n//4)+'color:red', 'media nest': lambda n: rep('@media all{')(n)+'p{color:red}', 'declarations': lambda n: 'p{'+rep('color:red;')(n)+'}', 'variables': lambda n: 'p{'+rep('--a@:1;')(n)+'}', 'variable chain': lambda n: 'p{--a0:1;'+''.join(f'--a{i+1}:var(--a{i});' for i in range(n//22))+f'width:var(--a{n//22})'+'}', 'variable doubling': lambda n: 'p{--a0:xx;'+''.join(f'--a{i+1}:var(--a{i})var(--a{i});' for i in range(n//33))+'}', 'calc nest': lambda n: 'p{width:'+'calc('*(n//6)+'1px'+')'*(n//6)+'}', 'calc sum': lambda n: 'p{width:calc(1px'+rep(' + 1px')(n)+')}', 'min list': lambda n: 'p{width:min(9px'+rep(',1px')(n)+')}', 'gradients': lambda n: 'p{background:linear-gradient(red'+rep(',blue')(n)+')}', 'backgrounds': lambda n: 'p{background-image:none'+rep(',linear-gradient(red,blue)')(n)+'}', 'shadows': lambda n: 'p{box-shadow:0 0 1px red'+rep(',0 0 9px red')(n)+'}', 'text shadows': lambda n: 'p{text-shadow:0 0 1px red'+rep(',0 0 9px red')(n)+'}', 'fonts': lambda n: 'p{font-family:a'+rep(',a@')(n)+'}', 'font faces': lambda n: rep('@font-face{font-family:a@;src:local(x)}')(n)+'p{font-family:a1}', 'keyframes': lambda n: '@keyframes a{'+rep('@%{width:1px}')(n)+'}p{animation:a 1s}', 'grid lines': lambda n: 'body{display:grid;grid-template-columns:'+rep('[a@]1px')(n)+'}', 'grid areas': lambda n: 'body{display:grid;grid-template-areas:"'+rep('a@ ')(n)+'"}', 'grid repeat': lambda n: 'body{display:grid;grid-template-columns:repeat(9999,1px)}'+rep('p:nth-child(@){grid-column:@}')(n), 'grid far': lambda n: 'body{display:grid}'+rep('p:nth-child(@){grid-row:@00;grid-column:9@}')(n), 'transforms': lambda n: 'p{transform:'+rep('rotate(1deg)')(n)+'}', 'filters': lambda n: 'p{filter:'+rep('blur(1px)')(n//20)+'}', 'clip polygon': lambda n: 'p{clip-path:polygon(0 0'+rep(',@px 9px')(n)+')}', 'content': lambda n: 'p::before{content:"a"'+rep(' "b"')(n)+'}', 'unclosed': lambda n: 'p{color:'+'('*n, 'comments': lambda n: rep('/**/')(n)+'p{color:red}', 'layers': lambda n: rep('@layer a@{p{color:red}}')(n), 'supports': lambda n: '@supports '+rep('(a:b) or ')(n)+'(c:d){p{color:red}}', 'attr selectors': lambda n: rep('[a@*="b"]{color:red}')(n), 'nth': lambda n: rep('p:nth-last-child(@n+1 of p){color:red}')(n), 'siblings': lambda n: rep('p~p.a@{color:red}')(n), 'containers': lambda n: 'body{container-type:inline-size}'+rep('@container(width>@px){p{color:red}}')(n), 'imports': lambda n: rep('@import "data:text/css,p{}";')(n), 'counters': lambda n: 'p{counter-increment:a'+rep(' a@')(n)+'}', 'escapes': lambda n: rep('\\61 ')(n)+'{}', 'urls': lambda n: 'p{background:url('+rep('a')(n)+')}',
}


def cases(only):
    ps = '<p>a<b>b</b></p>'*60
    for b, make in BODY.items():
        for k, s in enumerate(STYLE):
            yield f'{b} / {s or "plain"}', (lambda n, make=make, s=s: f'<!doctype html><style>{s}</style><body>{make(n)}')
        for k, s in SCRIPT.items():
            yield f'{b} / script {k}', (lambda n, make=make, s=s: f'<!doctype html><body>{make(n)}</table></svg></select></template></textarea><script>try{{let i=0;const A=[...document.body.querySelectorAll("*")];{s}}}catch(e){{}}</script>')
    for c, make in CSS.items():
        yield f'css {c}', (lambda n, make=make: f'<!doctype html><style>{make(n)}</style>{ps}')
        yield f'css {c} on many', (lambda n, make=make: f'<!doctype html><style>{make(n//2)}</style>{"<p>a" * (n//8)}')


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('binary', type=Path)
    p.add_argument('--shard', default='1/1')
    p.add_argument('--seconds', type=float, default=100)
    p.add_argument('--only', default='')
    p.add_argument('--over', type=float, default=1000)
    p.add_argument('--what', default='Screenshot')
    p.add_argument('--sample', type=int, default=0, help='take cases in an order of this seed')
    p.add_argument('--html', type=Path, help='write the pages here and stop')
    a = p.parse_args()
    i, n = map(int, a.shard.split('/'))
    todo = [c for c in cases(a.only) if a.only in c[0]]
    if a.sample:
        random.Random(a.sample).shuffle(todo)
    todo = todo[i-1::n]
    if a.html:
        a.html.mkdir(parents=True, exist_ok=True)
        for k, (name, make) in enumerate(todo):
            (a.html/f'{k}.html').write_text(make(SIZE))
        return 0
    worker.SECONDS = 12
    pool, end, done, slow = Pool(a.binary.resolve(), 20), monotonic()+a.seconds, 0, 0

    def ask(html):
        r = pool.run(dict(what=a.what, html=html, timeout_ms=10000, wait_until='load'))
        return r, r['ms']
    try:
        for name, make in todo:
            if monotonic() > end:
                break
            done += 1
            r, ms = ask(make(SIZE))
            if ms < a.over and 'bug' not in r:
                continue
            slow += 1
            half, quarter = ask(make(SIZE//2)), ask(make(SIZE//4))
            grow = math.log2(max(ms, 1)/max(half[1], 1))
            print(f"{ms:7.0f} {half[1]:7.0f} {quarter[1]:6.0f} ms  {grow:4.1f}  {r['peak'] >> 20:4} MB  {r.get('bug', '')} {r.get('status', '')}  {name}  {str(r.get('error', ''))[:160]}", flush=True)
    finally:
        pool.close()
    print(json.dumps(dict(done=done, of=len(todo), slow=slow)))
    return 0


if __name__ == '__main__':
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
    raise SystemExit(main())
