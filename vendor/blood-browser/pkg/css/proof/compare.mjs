// node pkg/css/proof/compare.mjs [--bench [--paired]]. No browser dependencies beyond Chrome.
import {spawn,spawnSync,execFileSync} from 'node:child_process'
import {mkdtempSync,cpSync,writeFileSync,mkdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
const here = fileURLToPath(new URL('.',import.meta.url))
const tmp = mkdtempSync(join(tmpdir(),'css-proof-'))
const binary = join(tmp,'probe-bin')
function build() {
  // Avoid adding an IO-capable test executable to the engine workspace.
  for (const p of ['dom','base','css']) cpSync(resolve(here,'../..',p),join(tmp,p),{recursive:true})
  mkdirSync(join(tmp,'probe'))
  cpSync(join(here,'probe.txt'),join(tmp,'probe/main.blood'))
  writeFileSync(join(tmp,'workspace.blood'),'Workspace { members: ["base","dom","css","probe"], toolchain: "0.0.21" }')
  writeFileSync(join(tmp,'probe/package.blood'),'Package { name: "probe", entry: "probe.main", deps: [Dep {name:"base"},Dep {name:"dom"},Dep {name:"css"}] }')
  execFileSync('blood',['build','probe.main','-o',binary],{cwd:tmp,stdio:'inherit',timeout:180000})
}
const variants = [
 'color:rebeccapurple;background:rgba(255,0,20,.4);font-weight:bold',
 'display:flex;flex-flow:row-reverse wrap;flex:1 2 20%;gap:12px;align-items:center',
 'margin:auto 10%;padding:4px 2em 3px;border:2px solid teal;border-radius:20%',
 'font:italic 600 18px/1.5 Arial,sans-serif; text-decoration:underline dotted red',
 'display:grid;grid-template-columns:repeat(2,1fr);justify-items:center;place-content:end',
 'position:absolute;inset:1em 2em;z-index:5;overflow:auto;opacity:.5',
 'color:hsl(200 80% 30%);box-shadow:2px 3px 4px #aaa;outline:1px dotted',
 'background:linear-gradient(to right,#ffa,blue);transform:translate(1em,20px) rotate(45deg)',
 'white-space:pre-wrap;list-style:square inside;word-break:break-all;text-indent:2em',
 'direction:rtl;margin-inline:3em 4px;padding-block:5px;border-inline-start:thin dashed red',
 'visibility:hidden;cursor:pointer;pointer-events:none;filter:blur(4px);object-fit:cover',
 'font-size:clamp(12px,2vw,24px);width:min(300px,50%);height:5vh;aspect-ratio:3/2',
 'color:color-mix(in srgb, red 25%, blue);text-transform:uppercase;column-count:3',
 'writing-mode:vertical-rl;inline-size:60px;block-size:20px;align-self:stretch',
 'border:4px double currentColor;background:orange;overflow-x:scroll;letter-spacing:1px'
]
const docs = Array.from({length:300},(_,i)=>
  `body {font-size:${12+i%13}px;--gap:${i%21}px;} div {padding-left:var(--gap);color:rgb(${i%255},45,70);} #target { ${variants[i%variants.length]}; margin-top:${i%30}px; } `+
  (i%2?'@media (min-width:800px){body>div{border-bottom:3px solid}}':''))
async function compare() {
  const chrome=spawn('google-chrome',['--headless','--no-sandbox','--disable-gpu','--disable-background-networking','--no-first-run','--remote-debugging-pipe','--user-data-dir='+join(tmp,'browser'),'about:blank'],{stdio:['ignore','ignore','ignore','pipe','pipe']})
  let id=0, buf='', pending=new Map()
  chrome.stdio[4].setEncoding('utf8').on('data',data=>{
    const frames=(buf+data).split('\0'); buf=frames.pop()
    for(const frame of frames){ const msg=JSON.parse(frame);pending.get(msg.id)?.(msg);pending.delete(msg.id) }
  })
  const call=(method,params={},sessionId)=>new Promise((res,rej)=>{
    pending.set(++id,msg=>msg.error?rej(Error(JSON.stringify(msg.error))):res(msg.result))
    chrome.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0')
  })
  const timer=setTimeout(()=>chrome.kill('SIGKILL'),90000)
  try {
    const {targetId}=await call('Target.createTarget',{url:'about:blank'})
    const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true})
    await call('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false},sessionId)
    const evaluate=async expression=>{
      const r=await call('Runtime.evaluate',{expression,returnByValue:true},sessionId)
      if(r.exceptionDetails) throw Error(r.exceptionDetails.exception.description)
      return r.result.value
    }
    const apply = async (declaration, args) => {
      const r = await call('Runtime.callFunctionOn', { objectId: declaration.objectId, functionDeclaration: declaration.source, arguments: args.map(value => ({ value })), returnByValue: true }, sessionId)
      if (r.exceptionDetails) throw Error(r.exceptionDetails.exception.description)
      return r.result.value
    }
    const global = await call('Runtime.evaluate',{expression:'globalThis'},sessionId);
    if (global.exceptionDetails || !global.result.objectId) throw Error(global.exceptionDetails?.exception?.description || 'no global object');
    const baselineFn = { objectId: global.result.objectId, source: "function(names) { document.open(); document.write('<!doctype html><body><div></div>'); document.close(); const s=getComputedStyle(document.querySelector('div')); return names.map(n=>s.getPropertyValue(n)); }" }
    const expectedFn = { objectId: global.result.objectId, source: "function(html,names) { document.open(); document.write(html); document.close(); const s=getComputedStyle(document.querySelector('div')); return names.map(n=>s.getPropertyValue(n)); }" }
    const names=await evaluate('[...getComputedStyle(document.documentElement)]')
    const input=join(tmp,'cases')
    writeFileSync(input,[names.join(' '),...docs].join('\n'))
    const rows=execFileSync(binary,[input],{maxBuffer:32e6,timeout:60000,encoding:'utf8'}).trim().split('\n').map(s=>JSON.parse(s))
    if(rows.length!==docs.length) throw Error('row count')
    let ok=0, total=0,changed=0,same=0
    const misses=new Map()
    const baseline=await apply(baselineFn, [names])
    for(let i=0;i<docs.length;i++){
      const expected=await apply(expectedFn, ['<!doctype html><style>'+docs[i]+'</style><body><div id="target"></div>', names])
      names.forEach((name,j)=>{
        total++
        const match=expected[j]===rows[i][j]
        if(expected[j]!==baseline[j]) { changed++;if(match)same++ }
        if(match)ok++;else{
          const x=misses.get(name)??{n:0,expected:expected[j],actual:rows[i][j]}
          x.n++;misses.set(name,x)
        }
      })
    }
    console.log(`${docs.length} documents × ${names.length} Chrome properties: ${ok}/${total} (${(100*ok/total).toFixed(2)}%); changed vs unstyled div: ${same}/${changed} (${(100*same/changed).toFixed(2)}%)`)
    console.table(Object.fromEntries([...misses].sort((a,b)=>b[1].n-a[1].n).slice(0,20)))
  } finally {clearTimeout(timer);chrome.kill();await new Promise(r=>chrome.once('exit',r))}
}
// Alternate fresh processes to reduce order effects. Keep the original
// 768-block fixture and a control with a distinct RGB value for every rule.
function pairedBench() {
  const times = {original: [[], []], distinct: [[], []]}
  for(let i=0;i<5;i++) {
    const order = Object.keys(times)
    if(i%2) order.reverse()
    for(const mode of order) {
      const result = spawnSync(binary,mode==='distinct'?['--distinct']:[],{encoding:'utf8',timeout:60000})
      if(result.status!==0) throw result.error ?? Error(result.stderr)
      const rows = [...result.stderr.matchAll(/median (\d+) ns/g)]
      if(rows.length!==2) throw Error(result.stderr)
      rows.forEach((row,j)=>times[mode][j].push(Number(row[1])/1e6))
    }
  }
  for(const [name,groups] of Object.entries(times)) {
    for(const [i,ms] of groups.entries()) {
      const median=[...ms].sort((a,b)=>a-b)[2]
      console.log(`${name}, ${i?5000:20} used classes: ${ms.join(', ')} ms; median ${median} ms`)
    }
  }
}
try {
  build()
  if(!process.argv.includes('--bench')) await compare()
  else if(process.argv.includes('--paired')) pairedBench()
  else execFileSync(binary,[],{timeout:60000,stdio:'inherit'})
}
finally {rmSync(tmp,{recursive:true,force:true,maxRetries:3})}
