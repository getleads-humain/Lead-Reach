// Editing with keys, compared with what Chrome does: the markup or value left, the selection and the
// events. The expected results in editing.json came from Chrome with `node editing.mjs --record PATH`.
//   node editing.mjs PATH      checks a browser against them
import fs from 'node:fs';
import { chromium } from 'playwright-core';
const file = new URL('./editing.json', import.meta.url);
// Steps: t: type, k: press, c: click an element, i: insert text at once, e: execCommand, d: double click, d3: triple click.
const C=[
 ['', 't:Hello World'], ['', 't:a','k:Enter','t:b'], ['','k:Enter','t:x'], ['','t:a','k:Enter','k:Enter','t:b'],
 ['','t:one two','k:Control+Backspace'], ['','t:abc','k:ArrowLeft','k:Backspace'], ['','t:abc','k:Home','k:Delete'],
 ['<p>hello</p><p>world</p>','c:p:nth-child(2)','k:Home','k:Backspace'], ['<p>hello</p><p>world</p>','c:p:nth-child(1)','k:End','k:Delete'],
 ['<p>hello</p>','c:p','k:End','k:Enter','t:x'], ['<p>hello</p>','c:p','k:Home','k:Enter'], ['<h1>hello</h1>','c:h1','k:End','k:Enter','t:x'],
 ['<ul><li>a</li><li>b</li></ul>','c:li:nth-child(1)','k:End','k:Enter','t:n'], ['<ul><li>a</li></ul>','c:li','k:End','k:Enter','k:Enter','t:out'],
 ['some <b>bold</b> text','k:Control+a','t:x'], ['some <b>bold</b> text','k:Control+a','k:Delete'], ['some <b>bold</b> text','k:Control+a','k:Backspace','t:y'],
 ['some <b>bold</b> text','c:b','k:End','k:Backspace'], ['','t:a','k:Shift+Enter','t:b'], ['','t:a','k:Shift+Enter'], ['','i:John\nDoe'],
 ['','t:a  b'], ['','t: a '], ['','t:123','k:Control+z'], ['','t:123','k:Control+z','k:Control+Shift+z'],
 ['abc','k:Control+a','k:Control+x','k:Control+v','k:Control+v'], ['<div>a</div><div>b</div><div>c</div>','k:Control+a','t:z'],
 ['hello','k:End','k:Shift+ArrowLeft','k:Shift+ArrowLeft','t:p'], ['one two three','k:Home','k:Control+ArrowRight','t:!'], ['one two three','k:End','k:Control+ArrowLeft','t:!'],
 ['<div>aaa</div><div>bbb</div>','c:div>div','k:End','k:ArrowRight','t:!'], ['<div>aaa</div><div>bbb</div>','c:div>div','k:End','k:ArrowDown','t:!'],
 ['a<br>b','k:Control+Home','k:ArrowDown','t:!'], ['a<br><br>b','k:Control+Home','k:ArrowDown','t:!'], ['a<img src="data:,">b','k:End','k:Backspace','k:Backspace'],
 ['','t:👍🏽e\u0301','k:Backspace'], ['','t:👍🏽','k:Backspace'], ['x<i>y</i>','k:End','k:Backspace','t:z'], ['<p>a</p>','k:Control+a','k:Delete','t:b'],
 ['','e:insertHTML:<b>x</b>y','t:z'], ['ab','k:Home','k:ArrowRight','e:insertHTML:<b>x</b>'], ['hello world','d:'], ['hello world','d:','t:X'], ['hello world','d3:'],
 ['<pre>a</pre>','c:pre','k:End','k:Enter','t:b'], ['text<div>in</div>','c:div>div','k:Home','k:Backspace'],
 ['<blockquote>q</blockquote>','c:blockquote','k:End','k:Enter','t:n'], ['','t:abc','k:Enter','t:def','k:Home','k:Backspace'],
];
const F=[ ['input','abc def','k:End','k:Control+Backspace'], ['input','abc','k:Home','t:x'], ['textarea','ab\ncd','k:Control+Home','k:ArrowDown','t:!'],['textarea','ab\ncd\nef','k:Control+End','k:Home','t:!'],
 ['textarea','ab\ncd','k:Control+Home','k:End','t:!'], ['textarea','abc','k:Control+a','k:Control+x','k:Control+v','k:Control+v'], ['input','abc','k:End','t:de','k:Control+z'],['input','hello world','d:','t:X'],
 ['textarea','one two','k:Control+Home','k:Control+Shift+ArrowRight','t:X'],['input','abc','k:Home','k:Shift+End','t:Z'],['textarea','','t:a','k:Enter','t:b','k:ArrowUp','t:c'] ];
async function run(exe){ const b=await chromium.launch({executablePath:exe}); const out=[]
 for(const [k,list] of [['rich',C],['field',F]]) for(const c of list){ const p=await b.newPage(); p.setDefaultTimeout(3000); let steps, sel
  try{ if(k=='rich'){ await p.setContent(`<style>body{font:16px monospace}</style><div id=e contenteditable style="width:400px">${c[0]}</div>`); steps=c.slice(1); sel='#e'} else { await p.setContent(`<${c[0]} id=e></${c[0]}>`); await p.$eval('#e',(e,v)=>e.value=v,c[1]); steps=c.slice(2); sel='#e'}
   await p.evaluate(()=>{window.ev=[]; for(const t of ['beforeinput','input']) e.addEventListener(t,x=>ev.push((t=='input'?'i:':'b:')+x.inputType+(x.data==null?'':'='+x.data)))})
   await p.focus(sel)
   for(const s of steps){ const v=s.slice(s.indexOf(':')+1); switch(s.slice(0,s.indexOf(':'))){case 't':await p.keyboard.type(v);break;case 'k':await p.keyboard.press(v);break;case 'c':await p.click('#e '+v.replace('div>div','div'),{position:{x:3,y:5}});break;case 'i':await p.keyboard.insertText(v);break
     case 'e':{const [c,...h]=v.split(':');await p.evaluate(([c,h])=>document.execCommand(c,false,h),[c,h.join(':')]);break}
     case 'd':await p.dblclick('#e',{position:{x:12,y:8}});break;case 'd3':await p.click('#e',{position:{x:12,y:8},clickCount:3});break} }
   out.push([JSON.stringify(c),await p.evaluate(()=>{const e=document.getElementById('e'); if(e.value!==undefined&&e.tagName!='LI')return e.value+' ['+e.selectionStart+','+e.selectionEnd+'] '+ev.join(' '); const s=getSelection(); const path=(n,o)=>{let r=[o];while(n&&n!==e){r.unshift([...n.parentNode.childNodes].indexOf(n));n=n.parentNode}return r.join('.')}; return e.innerHTML+' ['+path(s.anchorNode,s.anchorOffset)+','+path(s.focusNode,s.focusOffset)+'] '+JSON.stringify(s.toString())+' '+ev.join(' ')})])
  }catch(x){out.push([JSON.stringify(c),'ERR '+String(x).slice(0,150)])} await p.close() }
 await b.close(); return out }

const record = process.argv[2] === '--record', exe = process.argv[record ? 3 : 2];
if (!exe) { console.error('usage: node editing.mjs [--record] PATH'); process.exit(2); }
const got = await run(exe);
if (record) { fs.writeFileSync(file, '[\n' + got.map(x => JSON.stringify(x)).join(',\n') + '\n]\n'); console.log(`recorded ${got.length}`); process.exit(); }
const want = JSON.parse(fs.readFileSync(file)); let same = 0;
got.forEach((x, i) => { if (x[0] === want[i]?.[0] && x[1] === want[i][1]) same++; else console.log(`${x[0]}\n  want ${want[i]?.[1]}\n  got  ${x[1]}`); });
console.log(`editing: ${same}/${want.length}`);
process.exit(same === want.length ? 0 : 1);
