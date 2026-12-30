#!/usr/bin/env node
// Compare an identical target listener on real pages. No remote content.
// BB_BIN=/tmp/blood-browser node tests/lab/input_events.mjs
//
// To run the four event WPT trees (including uievents, outside the default
// checkout) with the regular wptserve, exclusions, reporter and deadlines,
// change only the sparse configuration in a temporary copy of the runner:
// sed -e "s|from './|from '$PWD/tests/lab/|g" -e "/^const cfg=readJson/a cfg.tests=['dom/events','dom/abort','uievents','html/webappapis/scripting'];cfg.support.push('dom/common','dom/nodes','html/resources');" tests/lab/wpt.mjs >/tmp/event-official.mjs
// node /tmp/event-official.mjs --jobs 5 --harness-jobs 15 --bin /tmp/bb-events
import {Browser} from './cdp.mjs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as sleep} from 'node:timers/promises';
import {isDeepStrictEqual} from 'node:util';
import net from 'node:net';

const cases = [
  ['button', '<button id=x>Click</button>'],
  ['checkbox', '<input id=x type=checkbox>'],
  ['canceled checkbox', '<input id=x type=checkbox onclick="return false">'],
  ['link', '<a href="#fragment" id=x>Go</a>'],
  ['summary', '<details><summary id=x>More</summary></details>'],
  ['text', '<input id=x type=text>', 'a'],
  ['cancel edit', '<input id=x type=text onbeforeinput="return false">', 'b']
];
const listen = `
var inputLog=[], el=document.getElementById('x');
for(let type of 'pointerover pointerenter pointermove mouseover mouseenter mousemove pointerdown mousedown focus focusin pointerup mouseup click dblclick input change keydown keypress beforeinput keyup blur focusout'.split(' ')){
  el.addEventListener(type,e=>inputLog.push([
    e.type,e.bubbles,e.cancelable,e.composed,e.eventPhase,e.isTrusted,e.target===el,e.currentTarget===el,
    e.detail,e.clientX,e.clientY,e.button,e.buttons,e.pointerId,e.pointerType,e.pressure,e.isPrimary,
    e.which,e.key,e.code,e.keyCode,e.charCode,e.inputType,e.data,document.activeElement===el
  ]));
}`;
const result = '[inputLog,el instanceof HTMLInputElement?el.value:null,el.checked]';
const size={width:800,height:640};
const probe=net.createServer();
probe.listen(0,'127.0.0.1');
await once(probe,'listening');
const {port}=probe.address();
probe.close();
await once(probe,'close');
const base='http://127.0.0.1:'+port;
const proc=spawn(process.env.BB_BIN||'blood-browser',['serve','--port',String(port),'--workers','1'],{stdio:['ignore','ignore','inherit']});
let browser;
let passed=0;
try {
  browser=await Browser.launch({args:process.argv.slice(2)});
  for(let i=0;i<60;i++) {
    if(await fetch(base+'/health').then(r=>r.ok,()=>false)) break;
    await sleep(50);
  }
  for(const [name,target,key] of cases){
    const html='<!doctype html><meta charset=utf-8><style>#x{position:absolute;left:10px;top:10px;width:100px;height:40px;margin:0;padding:0;border:0}</style>'+target;
    const page=await browser.page(size);
    let expected;
    try{
      await page.eval('document.body.innerHTML='+JSON.stringify(html));
      await page.eval(listen);
      for(const type of ['mouseMoved','mousePressed','mouseReleased']){
        const click=type!=='mouseMoved';
        await page.send('Input.dispatchMouseEvent',{type,x:60,y:30,button:click?'left':'none',clickCount:click?1:0});
      }
      if(key) for(const type of ['keyDown','keyUp']){
        await page.send('Input.dispatchKeyEvent',{type,key,code:'Key'+key.toUpperCase(),
          windowsVirtualKeyCode:key.toUpperCase().charCodeAt(0),text:type==='keyDown'?key:''});
      }
      expected=await page.eval(result);
    } finally {await page.close();}
    const actions=[{evaluate:listen},{click:'#x'}];
    if(key) actions.push({press:key});
    const response=await fetch(base+'/v1/evaluate',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({html,actions,script:result,...size}),signal:AbortSignal.timeout(10000)});
    const actual=await response.json();
    if(isDeepStrictEqual(expected,actual)) passed++;
    else{
      console.error(name,JSON.stringify({expected,actual}));
      process.exitCode=1;
    }
  }
  console.log('Chrome '+browser.version+': '+passed+'/'+cases.length+' logs and final states match');
} finally {
  if(browser) await browser.close();
  if(proc.exitCode===null && proc.signalCode===null){proc.kill();await once(proc,'exit');}
}
