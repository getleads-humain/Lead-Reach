// node pkg/css/proof/render.mjs BIN — offline, synthetic documents only.
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {Browser} from '../../../tests/lab/cdp.mjs'
import {direct} from '../../../tests/lab/engine.mjs'
import {decode} from '../../../tests/lab/png.mjs'

const bin=process.argv[2]
assert(bin,'supply a Blood browser executable')
const fixture=new Map([
  ['/tiles',['text/html','<!doctype html><link rel=stylesheet href="/theme/s.css"><div></div><div class=a></div><div class=b></div><div class=c></div>']],
  ['/theme/s.css',['text/css',`
    body{margin:0;--paper:red;--art:url(tile.svg)}
    div{width:50px;height:40px;background:red url(tile.svg) no-repeat center/cover}
    .a{background:var(--paper) url(tile.svg) center/cover no-repeat}
    .b{background:url("tile.svg") var(--fallback,red) center/cover no-repeat}
    .c{background:var(--paper) var(--art) no-repeat center/cover}
  `]],
  ['/theme/tile.svg',['image/svg+xml','<svg xmlns="http://www.w3.org/2000/svg" width="50" height="40"><rect width="50" height="40" fill="lime"/></svg>']],
  ['/doc/index.html',['text/html',`<!doctype html>
    <link rel="stylesheet" href="/definitions/main.css">
    <link rel="stylesheet" href="/consumer/layout.css">
    <b></b><i style="background:var(--art);mask:var(--imported);content:var(--typed)"></i>
    <em style="--art:url(inline.svg);--typed:url(other.svg)"></em>`]],
  ['/definitions/main.css',['text/css',`
    @import "parts/theme.css";
    @property --typed {syntax:"<url>";inherits:true;initial-value:url(empty.svg)}
    :root{--art:url(tile.svg);--typed:url(registered.svg);--icon:url(/root.svg)}
  `]],
  ['/definitions/parts/theme.css',['text/css',':root{--imported:url(from-import.svg)}']],
  ['/consumer/layout.css',['text/css',`
    b{background:var(--art);mask:var(--imported);content:var(--typed)}
    em{background:var(--art);mask:var(--icon);content:var(--typed)}
  `]],
  ['/wrap',['text/html','<!doctype html><body>']]
])
const server=createServer((req,res)=>{
  const data=fixture.get(req.url)
  if(!data) { res.writeHead(404); res.end(); return }
  res.writeHead(200,{'content-type':data[0]})
  res.end(data[1])
})
function breaks() {
  const p=document.createElement('p')
  p.style.cssText='font:16px/20px monospace;margin:0'
  document.body.appendChild(p)
  const rows=[]
  for(const n of [4,5,6,7,8,9,10,12,13,16,19,21,25]) {
    p.innerHTML=Array(n).fill('<span>word</span>').join(' ')
    for(const width of [15,20,25]) {
      p.style.width=width+'ch'
      const row=[]
      for(const mode of ['wrap','pretty','balance']) {
        p.style.textWrap=mode
        const lines=new Map()
        for(const node of p.children) lines.set(node.offsetTop,(lines.get(node.offsetTop)||0)+1)
        row.push([...lines.values()].join(','))
      }
      rows.push(row)
    }
  }
  return rows
}
server.listen(0,'127.0.0.1')
await once(server,'listening')
try {
  const url='http://127.0.0.1:'+server.address().port
  const size={width:800,height:600}
  const {png}=await direct({bin},size,url+'/tiles')
  const {data,w}=decode(png)
  for(const [i,name] of ['static','variable','fallback','inherited'].entries()) {
    const at=4*((20+i*40)*w+20)
    assert.deepEqual([...data.subarray(at,at+4)],[0,255,0,255],name+' image')
  }
  console.log('background pixels: 4/4')
  const expression='('+breaks.toString()+')()'
  const {value}=await direct({bin},size,url+'/wrap',expression)
  const chrome=await Browser.launch({args:['--no-sandbox']})
  try {
    const page=await chrome.page(size)
    const expected=await page.eval(expression)
    assert.equal(value.length,expected.length)
    for(const [i,name] of ['wrap','pretty','balance'].entries()) {
      const n=expected.filter((r,j)=>r[i]===value[j][i]).length
      console.log(name+' line breaks: '+n+'/'+expected.length)
    }
    const query=`Array.from(document.querySelectorAll('b,i,em'),n=>{
      const s=getComputedStyle(n)
      return ['background-image','mask-image','content','--typed'].map(k=>s.getPropertyValue(k))
    })`
    const doc=url+'/doc/index.html'
    await page.send('Page.enable')
    const ready=new Promise(resolve=>page.on('Page.loadEventFired',resolve))
    await page.send('Page.navigate',{url:doc})
    await ready
    const paths=await page.eval(query)
    const actual=await direct({bin},size,doc,query)
    assert.deepEqual(actual.value,paths)
    console.log('URL resolution: 12/12')
    await page.close()
  } finally { await chrome.close() }
} finally { server.close() }
