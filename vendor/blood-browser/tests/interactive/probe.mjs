import {RECTS} from '../lab/cdp.mjs';
export const probe=`(()=>{const state=[];for(const e of document.querySelectorAll('input,select,dialog,details,[aria-expanded],[aria-selected],[aria-pressed],output')){
 const tag=e.localName;
 state.push([e.id,tag,tag==='output'?e.textContent:tag==='dialog'||tag==='details'?e.open:tag==='input'&&e.type==='checkbox'?e.checked:tag==='input'||tag==='select'?e.value:e.getAttribute('aria-selected')||e.getAttribute('aria-expanded')||e.getAttribute('aria-pressed')])
}
return JSON.stringify({text:document.body.innerText,rects:JSON.parse(${RECTS}),state})})()`;
