"""Fixed adversarial workloads. Generate large cases on demand, not in git."""
import sys
import signal
import argparse
from collections import Counter
import json
from pathlib import Path
import struct
import zlib

import brotli
import zstandard

from cases import b64, media
import limits
from run import run, shard, Pool
from wire import OK


def pages():
    def page(name, html, what='Screenshot', **kwargs):
        return dict(kind=name, job=dict(html=html, what=what, timeout_ms=400, **kwargs))

    def server(name, data, what='Html'):
        return dict(kind=name, job=dict(what=what, timeout_ms=450), data=b64(data), wire=name)

    scripts = {
        'loop':'while(true){}',
        'promise':'function f(){Promise.resolve(1).then(f)} f()',
        'recurse':'function f(){return f()} f()',
        'big-array':'new Array(4294967295).fill(1)',
        'big-string':'"x".repeat(1e9)',
        'big-typed-array':'new Uint8Array(4294967295)',
        'dom-growth':'while(true){document.body.appendChild(document.createElement("br"))}',
        'alert':'for(;;)alert(1)',
        'deep-expression':'('*16000+'0'+')'*16000,
        'deep-compile':'+'.join(['1']*20000),
        'deep-regex':'new RegExp("'+('('*15000+'a'+')'*15000)+'")',
        'deep-json':'JSON.parse("'+('['*15000+'0'+']'*15000)+'")',
        'regexp-cost':'/^(a+)+$/.test("a".repeat(64)+"!")',
    }
    for k,s in scripts.items():
        yield page(k,'<body>x','Evaluate',source=s)
    yield page('timer','<script>function f(){setTimeout(f,0)} f()</script>','Html',delay_ms=300)
    yield page('write','<script>for(;;)document.write("<p>x")</script>','Html')
    yield page('write-recursive',r'<script>function f(){document.write("<script>f()<\/script>")} f()</script>','Html')
    deep = '<div>'*16000+'x'
    for mode in ('Html','Screenshot','Markdown','Text','Links','Metadata'):
        yield page('deep-'+mode,deep,mode)
    yield page('deep-selector','<p>x','Html',selector=':is('*8000+'p'+')'*8000)
    yield page('deep-css','<style>'+'@media all{'*5000+'p{color:red}'+'}'*5000+'</style><p>x')
    yield page('deep-calc','<p style="width:'+'calc('*4000+'2px'+')'*4000+'">x')
    yield page('deep-svg','<svg>'+'<g>'*10000+'<circle r="4"/>')
    yield page('deep-use','<svg><g id="a"><use href="#a"/></g></svg>')
    yield page('deep-table','<table><tr><td>'*500+'x')
    yield page('deep-grid','<div style="display:grid">'*300+'x')
    yield page('deep-flex','<div style="display:flex">'*300+'x')
    yield page('deep-spec','<p>x','Extract',spec='{"f":{"fields":'*2000+'{}'+'}}'*2000)
    yield page('million','<br>'*1_000_000,'Html')
    yield page('million-layout','<br>'*1_000_000)
    yield page('frames','<iframe srcdoc="Hi"></iframe>'*3000)
    yield page('requests',''.join(f'<img src="data:image/gif,{i}">' for i in range(4000)))
    yield page('nested-layers','<div style="opacity:.9;width:800px;height:600px">'*1000+'x',width=800,height=600)
    # Positions in a text with half a surrogate pair: the painter once took them for those of a cleaned copy.
    for mode in ('writing-mode:vertical-rl;direction:rtl', 'writing-mode:vertical-rl;text-emphasis:dot', 'text-emphasis:dot'):
        yield page('half-surrogate-'+str(len(mode)),'<main></main><script>var n=document.querySelector("main");n.textContent="<!d3d\\udc1d\\n\\u0301<\\/template>&#xtable>\\ud83d<";n.style.cssText="height:190px;'+mode+'"</script>')
    yield page('nested-blur','<style>*{filter:blur(500px)}</style><p>x')
    yield page('big-viewport','x',width=1000000,height=1000000)
    ihdr = b'IHDR'+struct.pack('>IIBBBBB',0x7fffffff,0x7fffffff,8,6,0,0,0)
    images = {
        'png':b'\x89PNG\r\n\x1a\n'+struct.pack('>I',13)+ihdr+struct.pack('>I',zlib.crc32(ihdr)),
        'gif':b'GIF89a'+b'\xff'*4+bytes(3)+b';',
        'qoi':b'qoif'+b'\xff'*8+b'\x04\x00'+bytes(7)+b'\1',
        'ppm':b'P6\n2147483647 2147483647\n255\nX',
        'bmp':b'BM'+bytes(12)+struct.pack('<IIIHH',40,2147483647,2147483647,1,24)+bytes(24),
        'jpeg':b'\xff\xd8\xff\xc0\x00\x0b\x08'+b'\xff'*4+b'\x01\x01\x11\x00\xff\xd9',
        'webp':b'RIFF\x16\0\0\0WEBPVP8X\x0a\0\0\0'+bytes(4)+b'\xff'*6,
    }
    for k,img in images.items():
        yield page('huge-'+k,media(k,img))
    yield server('redirect',b'HTTP/1.1 302 Found\r\nLocation: /\r\nContent-Length: 0\r\nConnection: close\r\n\r\n')
    yield server('iframes',OK+b'\r\n<iframe src="/"></iframe>', 'Screenshot')
    yield server('drip',b'')
    yield server('endless',b'')
    for coding, compress in [('gzip',lambda d:zlib.compress(d,wbits=31)), ('deflate',zlib.compress),
                             ('br',lambda d:brotli.compress(d,quality=2)),
                             ('zstd',zstandard.ZstdCompressor().compress)]:
        data = compress(b' '*(67108864+1))
        yield server('bomb-'+coding,OK+f'Content-Encoding: {coding}\r\nContent-Length: {len(data)}\r\n\r\n'.encode()+data)


    for i, source in enumerate(limits.GROWTH):
        yield dict(kind=f'growth-{i}', about=source[:90], any=True, job=dict(html='<p>', what='Evaluate', source=source, timeout_ms=1500))
    for k, text in limits.LARGE.items():
        yield dict(kind='large-'+k.replace(' ', '-'), any=True, job=dict(html=text, what='Screenshot', timeout_ms=1500, width=300, height=200))
    for k, source in limits.recursion():
        yield dict(kind=k, any=True, job=dict(html='<p>', what='Evaluate', source=source, timeout_ms=1500))


def verdict(case, res):
    if 'bug' in res:
        return res['bug']
    if 'any' in case:
        return 'partial/result' if res['status'] == 'None' else ('error' if res['message'] else 'unclear')
    status = res['status']
    messages = [res['message'], *res['notes']]
    if case['kind'] in ('dom-growth','timer','write','write-recursive','alert','promise'):
        if any(word in s.lower() for s in messages for word in ('not a function','not defined','undefined')):
            return 'missing-api'
    if status == 'None':
        return 'partial/result' if res['size'] else ('error' if res['notes'] else 'empty')
    return 'error' if res['message'] else 'unclear'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('binary', type=Path)
    parser.add_argument('names', nargs='*')
    parser.add_argument('--out', type=Path, default=Path('out/robust/hostile'))
    parser.add_argument('--shard', type=shard, default='1/1')
    a = parser.parse_args()
    pool = Pool(a.binary.resolve(), 1)
    counts = Counter()
    a.out.mkdir(parents=True,exist_ok=True)
    names = set(a.names)
    try:
        for at, case in enumerate(pages()):
            k = case['kind']
            if a.names and k not in names or at % a.shard[1] != a.shard[0]-1:
                continue
            res = run(pool,case)
            names.discard(k)
            v = verdict(case,res)
            counts[v]+=1
            print(k, v, json.dumps(res), case.get('about', ''), flush=True)
            if 'bug' in res:
                (a.out/(k+'.json')).write_text(json.dumps(dict(case=case,**res))+'\n')
            if a.names and not names:
                break
    finally:
        pool.close()
    if names:
        parser.error(f'unknown: {names}')
    print(json.dumps(counts))
    return int(bool(set(counts)-{'partial/result','error'}))


if __name__ == '__main__':
    # `timeout` must not leave browsers behind.
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
    raise SystemExit(main())
