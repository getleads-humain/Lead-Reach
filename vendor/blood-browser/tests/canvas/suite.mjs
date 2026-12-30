// Offline native API tests. See README for the limits of this adapter.
import fs from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { Browser } from '../lab/cdp.mjs'
import { inertMarkup } from '../lab/markup.mjs'

const [binary, mode, root] = process.argv.slice(2)
function run(scripts) {
  const dir = fs.mkdtempSync(join(tmpdir(), 'canvas-'))
  try {
    const paths = scripts.map((s, i) => {const p = join(dir, i+'.js'); if(s.html)fs.writeFileSync(p+'.html',s.html);fs.writeFileSync(p,s.source??s);return p})
    const results = []
    while (results.length < paths.length) {
      const chunk = paths.slice(results.length, results.length + 32)
      const r = spawnSync(binary, chunk, {encoding:'utf8', timeout:30000, maxBuffer:32<<20})
      if (r.error && r.error.code !== 'ETIMEDOUT') throw r.error
      const lines = r.stdout.split('\n').slice(0,-1)
      for (const line of lines) results.push(JSON.parse(line))
      if (lines.length < chunk.length) results.push('probe failed: '+(r.signal || r.status)+' '+r.stderr.slice(0,200))
    }
    return results
  } finally { fs.rmSync(dir, {recursive:true, force:true}) }
}

// Run the generated test bodies and WPT's own canvas assertions. Supply the
// synchronous part of testharness and a single load with the actual canvas node.
const harness = `
var completed = 0, pending = 0, failure = "";
function test(f){pending++; f({}); completed++}
function promise_test(f){pending++; Promise.resolve(f({})).then(()=>completed++,e=>failure=String(e)||"rejection")}
function promise_rejects_dom(t,name,p) {
  return p.then(()=>{throw Error("missing "+name)},e=>assert_throws_dom(name,()=>{throw e}))
}
function promise_rejects_js(t,C,p) {
  return p.then(()=>{throw Error("missing "+C)},e=>assert_throws_js(C,()=>{throw e}))
}
function assert_regexp_match(s,re,m){assert_true(re.test(s),m)}
function assert_unreached(m){throw Error(m||'unreachable')}
function assert_greater_than(a,b,m){assert_true(a>b,m)}
function assert_less_than(a,b,m){assert_true(a<b,m)}
function assert_greater_than_equal(a,b,m){assert_true(a>=b,m)}
function assert_less_than_equal(a,b,m){assert_true(a<=b,m)}
function assert_in_array(a,b,m){assert_true(b.includes(a),m)}
function async_test() {pending++;var ended=false;
  return {step: function(f){ f(); }, step_func: function(f){return f;}, done: function(){if(!ended)completed++;ended=true;}};
}
function assert_true(x,m){if(x!==true)throw Error(m||'expected true')}
function assert_false(x,m){if(x!==false)throw Error(m||'expected false')}
function assert_equals(x,y,m){if(!Object.is(x,y))throw Error(m+': '+x+' != '+y)}
function assert_not_equals(x,y,m){if(Object.is(x,y))throw Error(m)}
function assert_approx_equals(x,y,d,m){if(!(Math.abs(x-y)<=d))throw Error(m+': '+x+' != '+y)}
function assert_array_equals(x,y,m){assert_equals(x.length,y.length,m);for(var i=0;i<y.length;i++)assert_equals(x[i],y[i],m)}
function assert_throws_js(C,f){try{f()}catch(e){if(e.constructor===C)return;throw e}throw Error("missing "+C)}
function assert_throws_dom(name,f) {
  var names={INDEX_SIZE_ERR:"IndexSizeError",INVALID_STATE_ERR:"InvalidStateError",SYNTAX_ERR:"SyntaxError",SECURITY_ERR:"SecurityError",NOT_SUPPORTED_ERR:"NotSupportedError"};
  try{f()}catch(e){assert_equals(e.name,names[name]||name);return}throw Error("missing "+name);
}
function _addTest(f,attrs) { f(canvas,canvas.getContext("2d",attrs)); if(!_deferred)t.done() }
`

function wpt(area) {
  const dir = join(root,'html/canvas',area)
  const helpers = fs.readFileSync(join(root,'html/canvas/resources/canvas-tests.js'),'utf8')
  const common = harness + helpers.slice(0,helpers.indexOf('function _addTest')) +
    helpers.slice(helpers.indexOf('function _assertGreen'),helpers.indexOf('function addCrossOrigin'))
  const files = fs.readdirSync(dir,{recursive:true}).sort().filter(f=>f.endsWith('.html')&&!f.includes('-ref.'))
  const cases = []
  for (const name of files) {
    const html = fs.readFileSync(join(dir,name),'utf8')
    if (!html.includes('/html/canvas/tools/gentest.py')) continue
    const code = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)].map(m=>m[1]).join('\n')
    if (!/\b(?:async_test|test|promise_test)\s*\(/.test(code)) continue
    const fixture = inertMarkup(html)
    const group=code.includes('var t = async_test(')&&code.includes(area==='element'?'_addTest(':'t.step(')?'legacy':'other'
    cases.push({name, group, html:fixture, source:common+'\n'+code+'\n;function canvasResult(){return failure || (pending>0 && completed===pending ? "pass" : "incomplete")}'})
  }
  const results = run(cases)
  for(const g of ['legacy','other']){
    const counts=cases.flatMap((c,i)=>c.group===g?[results[i]]:[])
    console.log(area,g,counts.filter(s=>s==='pass').length,'/',counts.length)
  }
  const failures = results.flatMap((status,i)=>status==='pass'?[]:[[cases[i].name,status]])
  console.log(area, {html:files.length, selected:cases.length, passed:cases.length-failures.length, failed:failures.length})
  for (const [file,status] of failures) console.log(file, status)
}

if (mode==='wpt') { process.env.CANVAS_WPT=root; wpt('element'); wpt('offscreen') }

const modes = 'source-over source-atop source-in source-out destination-over destination-atop destination-in destination-out copy lighter xor multiply screen overlay darken lighten color-dodge color-burn hard-light soft-light difference exclusion hue saturation color luminosity'.split(' ')
function scene(i, k) {
  const x = (7*i%31)+2, y = (9*i%23)+1, a=i*.14
  const lines = [
    `c.fillRect(${x},${y},20,20); c.clearRect(18,16,5,5);c.strokeRect(4,4,36,32)`,
    `c.translate(32,24);c.rotate(${a});c.beginPath();c.roundRect(-20,-14,40,28,[2,4,8]);c.fill();c.stroke()`,
    `c.beginPath();c.ellipse(32,24,24,10,${a},0,5.7);c.lineTo(${x},${y});c.closePath();c.fill();c.stroke()`,
    `c.setLineDash([4,3,7]);c.lineDashOffset=${i};c.beginPath();c.moveTo(0,20);c.bezierCurveTo(10,48,${x},${y},60,3);c.stroke()`,
    `c.beginPath();c.arc(32,24,20,0,Math.PI*2);c.clip();c.fill(new Path2D('M0 0H60V48H0Z M${x} ${y}h22v20h-22z'),'evenodd')`,
    `var g=c.createLinearGradient(0,0,${x},${y})`,
    `var g=c.createRadialGradient(32,24,0,${x},${y},35)`,
    `var g=c.createConicGradient(${a},32,24)`,
    `c.globalCompositeOperation='${modes[i%modes.length]}';c.fillRect(4,2,${x+24},${y+15})`,
    `c.shadowColor='rgba(0,0,0,.7)';c.shadowBlur=${i%7};c.shadowOffsetX=4;c.shadowOffsetY=3;c.fillRect(${x},${y},17,13)`,
    `c.filter='invert(${i%11*10}%)';c.fillRect(${x},${y},21,13)`,
    `var o=new OffscreenCanvas(8,8),p=o.getContext('2d');p.fillStyle='orange';p.fillRect(0,0,6,6);c.fillStyle=c.createPattern(o,'repeat');c.fillRect(${x},${y},36,25);c.drawImage(o,32,12,${x},${y})`
  ]
  const stops = 'g.addColorStop(1,"#085");g.addColorStop(0,"#002080");g.addColorStop(.25,"#fab");c.fillStyle=g;c.fillRect(0,0,64,48)'
  return `canvas.width=64;canvas.height=48;var c=canvas.getContext("2d",{willReadFrequently:true});
    c.fillStyle="#e0e0e0";c.fillRect(0,0,64,48);c.fillStyle="rgba(220,18,42,0.8)";
    c.strokeStyle="#345";c.lineWidth=${1+i%5};c.lineJoin="round";c.lineCap="round";
    ${lines[k]};${k>=5&&k<=7?stops:''};c.getImageData(0,0,64,48).data.join(",")`
}

async function compare() {
  const cases = Array.from({length:312},(_,i)=>scene(Math.floor(i/12),i%12))
  const ours = run(cases)
  const b = await Browser.launch()
  try {
    const page = await b.page({width:800,height:600})
    let exact=0, near=0, bad=0, sum=0, pixels=0, errors=0
    const bands=Array(12).fill(0)
    for (let i=0;i<cases.length;i++) {
      const expected = await page.eval('(()=>{let canvas=document.createElement("canvas");'+cases[i].replace('c.getImageData','return c.getImageData')+'})()')
      const a=ours[i].split(',').map(Number), ref=expected.split(',').map(Number)
      if (a.length!==ref.length || a.some(Number.isNaN)) { if(errors++<10)console.log(i,ours[i].slice(0,130));continue }
      let total=0
      for(let j=0;j<a.length;j+=4){
        let max=0
        for(let l=j;l<j+4;l++){const d=Math.abs(a[l]-ref[l]);total+=d;max=Math.max(max,d)}
        if(max>8)bad++
      }
      const mae=total/a.length
      if(!total)exact++
      if(mae<=1)near++
      bands[i%12]+=mae/26
      sum+=total;pixels+=a.length/4
    }
    console.log({scripts:cases.length,errors,exact,maeAtMostOne:near,mae:sum/pixels/4,pixels,maxChannelOver8:bad,byGroup:bands})
  } finally {await b.close()}
}
if (mode==='compare') await compare()

// Compare both the actual library and a replay of its Chrome canvas calls:
// the latter separates DOM / JS compatibility from drawing differences.
const charts = [
  ['d3/dist/d3.min.js', `
    var ctx=canvas.getContext("2d");ctx.strokeStyle="#086abc";ctx.lineWidth=3;
    ctx.beginPath();d3.line().curve(d3.curveBasis).context(ctx)([[4,30],[35,80],[80,11],[120,56],[155,10]]);ctx.stroke();`],
  ['chart.js/dist/chart.umd.js',`
    new Chart(canvas,{type:"bar",platform:Chart.BasicPlatform,data:{labels:["A","B","C","D"],datasets:[{data:[2,4,5,3],backgroundColor:"#0098ac"}]},
      options:{responsive:false,animation:false,plugins:{legend:{display:false}},scales:{x:{display:false},y:{display:false}}}});`],
  ['echarts/dist/echarts.min.js',`
    var chart=echarts.init(canvas,null,{renderer:"canvas",width:160,height:100});
    chart.setOption({animation:false,series:[{type:"pie",radius:["35%","85%"],label:{show:false},data:[{value:3},{value:5},{value:6}]}]});`],
  ['uplot/dist/uPlot.iife.min.js',`
    var plot=new uPlot({width:160,height:100,axes:[{show:false},{show:false}],legend:{show:false},cursor:{show:false},scales:{x:{time:false}},series:[{},{stroke:"#277cff",width:3}]},[[1,2,3,4,5],[2,4,3,8,2]],document.body);
    canvas=plot.ctx.canvas;`]
]
function record() {
  const calls = window.calls = []
  const ids = new WeakMap()
  let next = 0
  const path = Path2D
  function encode(v) { return ids.get(v) ?? JSON.stringify(v) ?? 'undefined' }
  window.Path2D = new Proxy(path,{construct(t,args){
    const p=new t(...args), id='p'+next++
    calls.push([null,'var '+id+'=new Path2D('+args.map(encode)+');'])
    ids.set(p,id);return p
  }})
  for(const proto of [path.prototype, CanvasRenderingContext2D.prototype]){
    for(const k of Object.getOwnPropertyNames(proto)){
      if (k==='constructor') continue
      const d=Object.getOwnPropertyDescriptor(proto,k)
      if(typeof d.value==='function'){
        Object.defineProperty(proto,k,{...d,value:function(...args){
          const id=ids.get(this)??'c'
          calls.push([id==='c'?this.canvas:null,id+'.'+k+'('+args.map(encode)+');'])
          return d.value.apply(this,args)
        }})
      }else if(d.set){
        Object.defineProperty(proto,k,{...d,set:function(v){
          calls.push([this.canvas,'c.'+k+'='+encode(v)+';'])
          d.set.call(this,v)
        }})
      }
    }
  }
}
function chartStats(result, pixels) {
  const a=result.split(',').map(Number)
  if (a.length!==pixels.length) return {actualLength:a.length,expectedLength:pixels.length,preview:result.slice(0,160)}
  let sum=0,painted=0
  for(let i=0;i<a.length;i++){sum+=Math.abs(pixels[i]-a[i]); if(i%4===3&&a[i])painted++}
  return {mae:sum/pixels.length,painted}
}
if(mode==='charts'){
  const b=await Browser.launch()
  try {
    for(const [name,body] of charts) {
      const library=fs.readFileSync(join(root,name),'utf8')
      const page=await b.page({width:640,height:480})
      try {
        const init='canvas.width=160;canvas.height=100;'
        await page.eval('var canvas=document.createElement("canvas");document.body.appendChild(canvas);'+init+'('+record.toString()+')();')
        await page.eval(library+'\n;0')
        await page.eval(body+'\n;0')
        await page.eval('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(0))))')
        const trace=await page.eval('calls.filter(x=>!x[0]||x[0]===canvas).map(x=>x[1]).join("\\n")')
        const read='canvas.getContext("2d").getImageData(0,0,canvas.width,canvas.height).data.join(",")'
        const pixels=(await page.eval(read)).split(',').map(Number)
        const direct=init+'\n'+library+'\n;'+body+'\n;function canvasResult(){return '+read+'} void 0'
        const replay=init+'var c=canvas.getContext("2d");\n'+trace+'\n'+read
        const [full, recorded]=run([direct,replay])
        console.log(name, 'reference nontransparent', pixels.filter((v,i)=>i%4===3&&v).length,'direct',chartStats(full,pixels),'trace',chartStats(recorded,pixels))
      } finally {await page.close()}
    }
  } finally {await b.close()}
}
