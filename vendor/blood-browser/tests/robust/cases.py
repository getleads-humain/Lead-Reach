"""Small generative grammars and byte edits. Randomness is local to a case."""
import ast
import base64
import functools
import html
import json
from pathlib import Path
import random
import re
import struct

import scripts

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / 'tests/corpus/assets'
TABLE = (ROOT / 'pkg/html/encoding_tables.blood').read_text().split(']', 2)[1]
CHARSETS = re.findall(r'"([^"]+)"', TABLE)
FORMATS = 'png jpg gif webp bmp ico avif ppm qoi ttf otf ttc woff woff2'.split()
TARGETS = ('html selectors css url svg js module regex json cookie markdown extract '
           'metadata tables layout script canvas xml api program pdf').split() + FORMATS + ['enc:'+c for c in CHARSETS]
WORDS = ['\0', '\n', '\uffff', '\u0301', '🐝', '京', 'אב', 'a', '!', '9', '\\', ' ', '"', "'", '&', '<', '>', ';', ':', '/', '#']
NUM = ['-1', '0', '.25', '1e38', '-1e39', '1e-20', '2147483648', '65536', '100', '2']
DOC = '<main><p class=x>42 <a href="./x">link</a></p><p><b id=y>京</b></p></main>'


def b64(data):
    return base64.b64encode(data).decode()


def edit(r, data):
    if r.randrange(8) == 0:
        return r.randbytes(r.randrange(2049))
    for _ in range(r.randrange(1, 6)):
        a = r.randrange(len(data)+1)
        n = r.choice((0, 1, 2, 4, 16, len(data)-a))
        replacement = r.choice((b'', r.randbytes(r.randrange(32)), b'\xff'*4,
                                r.choice(NUM).encode(), data[a:a+12]*3))
        data = data[:a] + replacement + data[a+n:]
    return data


def tweak(r, text):
    return text if r.randrange(2) else edit(r, text.encode()).decode(errors='replace')


def selector(r):
    s = r.choice(['p', '*', '.x', 'a[href^="."]', ':scope', '#y'])
    for _ in range(r.randrange(5)):
        s = r.choice([':is(@)', ':where(@)', ':not(@)', ':has(> @)', '@ + *',
                      'main > @', '@:nth-child(-2n+3)', '@, .x', '@ ~ p']).replace('@', s)
    return s


def style(r):
    n = r.choice(NUM + [str(r.randrange(-60, 300))])
    length = n + r.choice(['px', '%', 'em', 'vh'])
    decls = ['display:flex', 'display:grid', 'display:table', 'display:inline-block',
             'float:left', 'float:right', 'clear:both', 'position:absolute', 'position:fixed',
             'position:relative', 'overflow:hidden', 'flex-wrap:wrap', 'flex:1 0 auto',
             'grid-template-columns:repeat(3,minmax(1px,1fr))', 'writing-mode:vertical-rl',
             'white-space:pre-wrap', 'direction:rtl', 'border:3px dashed blue',
             'background:linear-gradient(45deg,red,blue)', 'border-radius:50%',
             'box-shadow:2px 3px 4px #abc', 'opacity:.6', 'filter:blur(1px)',
             'transform:rotate('+n+'deg)', 'transform:scale('+n+')', 'z-index:'+n,
             'width:calc(80% - '+length+')', '--x:var(--y,2px);height:var(--x)']
    prop = r.choice('inset padding font-size left width margin height gap line-height'.split())
    return ';'.join(r.sample(decls, r.randrange(1, 7)) + [prop+':'+length])


def tree(r, depth=4):
    if not depth:
        return r.choice(['abc', '京&amp;🍋', 'אְxyz', '<input>', '<br>', '<span>x</span>'])
    kids = ''.join(tree(r, depth-1) for _ in range(r.randint(1, 3)))
    attr = ' style="'+style(r)+'"'
    if r.randrange(7) == 0:
        return '<table'+attr+'><tr><td rowspan=2>'+kids+'<td>x<tr><td>y</table>'
    return '<div'+attr+'>'+kids+'</div>'


def markup(r):
    tags = 'a svg foreignObject b span p table td tr math select option i template script li form pre main ruby details textarea'.split()
    parts = ['<!doctype html>']
    for _ in range(r.randint(2, 100)):
        t = r.choice(tags)
        parts.append(r.choice(['<'+t+'>', '</'+t+'>', '<'+t+' class=x id=y>',
                               '<a href="#x">', '<!--', '-->', '&#xD800;', r.choice(WORDS)]))
    return ''.join(parts)


def regex(r):
    s = r.choice(['a', '.', '[a-z]', '(a|b)', r'\p{L}', r'\w', r'(?<x>a)\k<x>', '[^]'])
    for _ in range(r.randrange(6)):
        s = r.choice(['(@)+', '(?=@)', '(?:@){0,4}', '(@|a)*', '(?<!@)', '^@$', '@.?']).replace('@', s)
    return s


def js(r, d):
    if not d:
        return r.choice(NUM + ['null', 'true', 'x', '1n', '[]', json.dumps(r.choice(WORDS))])
    return r.choice(['(@)', '({a:@})', '[@,1]', '(x=>@)(3)', '(@)?.a',
                     '(()=>{return @})()', 'typeof @', 'Math.sin(@)', '(@ + #)', '(@ ?? #)']
                    ).replace('@', js(r, d-1)).replace('#', js(r, d-1))


def encoded(r, name):
    sample = '<p>京abcéà한국어カタカナ'
    try:
        prefix = sample.encode(name, errors='replace')
    except LookupError:
        prefix = sample.encode()
    return prefix + r.randbytes(r.randrange(512)) + b'\x1b$B\x21\x81\x30\x81\x30\xed\xa0'


@functools.cache
def fixture(label):
    src = (ROOT/'pkg/fonts/fixtures_tests.blood').read_text()
    line = next(s for s in src.splitlines() if s.startswith('priv const FIX_'+label+':'))
    return ast.literal_eval(line.split(' = ')[1])


def asset(r, kind):
    if kind == 'ppm':
        return b'P6\n2 1\n255\n' + r.randbytes(6)
    if kind == 'qoi':
        return b'qoif' + struct.pack('>IIBB', 1, 1, 4, 0) + b'\xff' + r.randbytes(4) + bytes(7) + b'\1'
    if kind=='otf':
        return fixture(r.choice(['CFF', 'CFF2']))
    if kind=='ttc':
        return fixture('TTC')
    if kind=='ttf' and r.randrange(2):
        return fixture(r.choice(['VARIABLE','COLOR','SBIX','CBDT','LOOKUPS','SCRIPTS']))
    return r.choice(sorted(ASSETS.glob('*.'+kind))).read_bytes()


def media(kind, data):
    url = f'data:image/{kind};base64,'+b64(data)
    if kind in ('ttf', 'otf', 'ttc', 'woff', 'woff2'):
        url = url.replace('image/', 'font/')
        return '<style>@font-face{font-family:QA;src:url('+url+')}body{font-family:QA}</style>AV fi á'
    return '<img width=32 height=32 src="'+url+'">'


def generate(kind, seed):
    r = random.Random(seed)
    job = dict(html=DOC, what='Screenshot')
    pick = r.choice
    if kind in FORMATS:
        data = asset(r, kind)
        job['html'] = media(kind, edit(r, data) if r.randrange(6) else data)
    elif kind.startswith('enc:'):
        label = kind[4:]
        job = dict(what='Html', url='data:text/html;charset='+label+';base64,'+b64(encoded(r, label)))
    elif kind == 'html':
        job.update(html=tweak(r, markup(r)), what=pick(['Html', 'Text', 'Screenshot']))
    elif kind == 'selectors':
        job.update(selector=tweak(r, selector(r)), what='Html')
    elif kind == 'css':
        rules = ''.join(selector(r)+'{'+style(r)+'}' for _ in range(r.randrange(1, 15)))
        sheet = pick([rules, '@media all{'+rules+'}', '@supports (display:grid){'+rules+'}'])
        job['html'] = '<style>'+tweak(r, sheet)+'</style>'+DOC
    elif kind == 'xml':
        xml = '<?xml version="1.0"?><doc xmlns:x="urn:q"><x:p a="b"><![CDATA[' + markup(r) + ']]></x:p></doc>'
        job = dict(what='Html', url='data:application/xml;base64,'+b64(tweak(r, xml).encode()))
    elif kind == 'script':
        # Script insertion, JS bindings and subsequent paint in the same job.
        text = json.dumps(tweak(r, markup(r))).replace('<',r'\u003c')
        prop = json.dumps(style(r))
        sel = json.dumps(selector(r))
        steps = ['var n=document.querySelector("main")']
        for _ in range(r.randrange(1,8)):
            steps.append(pick(['n.innerHTML='+text, 'n.textContent='+text, 'n.style.cssText='+prop,
                               'n.querySelectorAll('+sel+')', 'document.write('+text+')',
                               'n.appendChild(document.createElement("span"))', 'n.cloneNode(true)',
                               'n.getBoundingClientRect()', 'getComputedStyle(n).display',
                               'Promise.resolve(1).then(x=>n.title=x)', 'n.removeAttribute("id")']))
        job['html'] = DOC+'<script>'+';'.join(steps)+'</script>'
    elif kind in ('api', 'program'):
        # A real origin, so that storage, history and module bases work.
        body, source = getattr(scripts, kind)(r)
        blocks = [source] if isinstance(source, str) else source
        job.update(url='https://x.invalid/', what=pick(['Screenshot', 'Html', 'Text']), html=body + ''.join(
            '\n<script>' + b.replace('</', '<\\/').replace('<!--', '<\\!--') + '\n</script>' for b in blocks))
    elif kind == 'canvas':
        ops = ['var c=document.querySelector("canvas").getContext("2d")']
        for _ in range(r.randint(1,16)):
            op, arity = pick([('fillRect',4),('arc',5),('rect',4),('scale',2),('save',0),
                              ('restore',0),('fill',0),('stroke',0),('bezierCurveTo',6),
                              ('moveTo',2),('lineTo',2),('translate',2),('clip',0),('rotate',1)])
            ops.append('c.'+op+'('+','.join(pick(NUM) for _ in range(arity))+')')
        job['html'] = '<canvas width=96 height=60></canvas><script>'+';'.join(ops)+'</script>'
    elif kind == 'url':
        url = pick(['https://', 'http://', 'blob:', 'file:', 'data:,', '//', '']) + pick(
            ['[::1]', 'täst.invalid:0', 'x.invalid', '0x7f.1:99999', 'a@b.invalid']) + pick(
            ['/../a', '/%ff?a#b', '/%2E%2e/', '/🐝', '/\\foo'])
        url = tweak(r, url)
        if r.randrange(2):
            job = dict(what='Html', url=url)
        else:
            job.update(what='Links', html='<a href="'+html.escape(url)+'">xyz</a>', url='https://x.invalid/')
    elif kind == 'svg':
        p = 'M0 0' + ''.join(pick('QCATlSvH')+' '.join(pick(NUM) for _ in range(6))
                             for _ in range(r.randrange(1, 12)))
        job['html'] = ('<svg width="90" height="70"><g transform="scale('+pick(NUM)+')">'
                       '<path stroke="red" d="'+tweak(r, p)+'"/><circle r="5"/></g></svg>')
    elif kind in ('js', 'module', 'regex', 'json'):
        if kind == 'module':
            job.update(what='Html', html='<script type=module>'+tweak(r, 'export default '+js(r, 4))+'</script>')
        else:
            source = ''
            if kind == 'js':
                expr = js(r, 5)
                source = tweak(r, pick([expr, 'function f(x){return '+expr+'} f(4)',
                                        'class A{f(x){return '+expr+'}} new A().f(1)',
                                        'let x=2; try{'+expr+'}catch(e){e.name}',
                                        '[1,2,3].map(x=>'+expr+')']))
            elif kind == 'regex':
                flags = pick(['', 'u', 'i', 'v', 'gs', 'y', 'dim'])
                source = 'new RegExp('+json.dumps(tweak(r, regex(r)))+',"'+flags+'").exec("abaaaa京")'
            else:
                s = json.dumps({pick(WORDS): [1, None, False, {}, pick(WORDS)]})
                source = 'JSON.parse('+json.dumps(tweak(r, '['*8+s+']'*8))+')'
            job.update(what='Evaluate', source=source)
    elif kind == 'cookie':
        attrs = ['HttpOnly', 'Secure', 'Max-Age='+pick(NUM), 'SameSite=None', 'Path=/',
                 'Domain=.x.invalid', 'Expires=Sun, 01 Jan 2060 00:00:00 GMT']
        cookie = tweak(r, 'name=foo; '+'; '.join(r.sample(attrs, r.randrange(8))))
        job.update(what='Html', url='https://x.invalid/', cookies=[dict(name='', value=cookie)], session_jar=[])
    elif kind == 'markdown':
        job.update(what='Markdown', main_only=r.choice([False, True]), links=bool(r.getrandbits(1)),
                   images=bool(r.getrandbits(1)), html=DOC+tweak(r, markup(r)))
    elif kind == 'extract':
        field = dict(selector=selector(r), type=pick(['text','html','number','markdown']), all=True)
        if r.randrange(2):
            field['regex'] = regex(r)
        for _ in range(r.randrange(4)):
            field = dict(selector='*', fields={'inner': field}, all=True)
        job.update(what='Extract', spec=tweak(r, json.dumps({'data': field})))
    elif kind in ('tables', 'metadata'):
        job.update(what=kind.capitalize(), html='<table><tr><th>X<tr><td colspan='+pick(NUM)+
                   '>Y</table><script type=application/ld+json>{"key":1}</script>'+tweak(r, markup(r)))
    elif kind in ('layout', 'pdf'):
        job.update(html=tree(r, r.choice([3,4,5])), width=r.randint(30, 260), height=r.randint(30, 200),
                   dark=bool(r.getrandbits(1)), scale=pick([.5, 1, 1.25, 2]),
                   format=pick(['Png','Jpeg']), what='Pdf' if kind == 'pdf' else 'Screenshot')
    else:
        raise ValueError(kind)
    return dict(kind=kind, job=job)
