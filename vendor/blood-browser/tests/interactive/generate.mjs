// Build server-rendered, self-contained documents. The client JS uses the
// DOM directly; no CDN, hydration, library-specific automation or live data.
import fs from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const require=createRequire(import.meta.url);
const dir=path.dirname(fileURLToPath(import.meta.url));
const {createElement:h}=require('react'), {renderToStaticMarkup:render}=require('react-dom/server');
const mui=require('@mui/material'), ant=require('antd'), ui=require('@headlessui/react');
const {StyleProvider,createCache,extractStyle}=require('@ant-design/cssinjs');
const bootstrap=fs.readFileSync(require.resolve('bootstrap/dist/css/bootstrap.min.css'),'utf8').replace(/\/\*# sourceMappingURL=.*/,'');
const tw=execFileSync(process.execPath,['node_modules/tailwindcss/lib/cli.js','--content','generate.mjs','--minify'],{cwd:dir,encoding:'utf8'});
const stacks=['html','bootstrap','tailwind','material','ant','headless'];
const kinds=['filter','signin','search','calendar','sort','dialog','menu','tabs','accordion','carousel'];
const range=n=>Array.from({length:n},(_,i)=>i);
const pick=(xs,i)=>xs[i%xs.length];
const list=(xs,f)=>xs.map(f).join('');
const products=['Alpine jacket','Cedar boots','Windbreaker','Rope bag','Wool socks','Trail hat','Sun shirt'];
const cities=['Milan','Vienna','Paris','Porto','Pune','Berlin','Seoul','Oslo','Lima'];
const palette=['#3959be','#067c70','#883586','#b44521'];
function fixture(kind,stack,v) {
  const dense=v%2===1, color=palette[v], count=4+v;
  const utility=stack==='tailwind'||stack==='headless';
  const base=utility?tw:stack==='bootstrap'?bootstrap:'';
  const cache=createCache();
  function component(C,props,text) {
    const node=h(C,props,text);
    return render(stack==='ant'?h(StyleProvider,{cache},node):node);
  }
  function btn(id,name,extra={}) {
    const props={id,type:'button',...extra};
    switch(stack){
      case 'bootstrap': return render(h('button',{className:'btn btn-primary',...props},name));
      case 'material': return component(mui.Button,{variant:'contained',...props},name);
      case 'ant': return component(ant.Button,{...props,type:'primary',htmlType:props.type},name);
      case 'headless': case 'tailwind': return component(stack==='headless'?ui.Button:'button',
        {className:'rounded-md bg-indigo-700 px-3 py-2 text-sm text-white shadow-sm',...props},name);
      default: return render(h('button',props,name));
    }
  }
  function field(id,label,type='text') {
    const props={id,type,name:id,placeholder:label};
    if(stack==='ant')return component(ant.Input,props);
    if(stack==='material')return component(mui.TextField,{...props,size:'small',variant:'outlined'});
    return component(stack==='headless'?ui.Input:'input',{...props,className:utility?'border border-gray-400 bg-white rounded p-2':stack==='bootstrap'?'form-control':''});
  }
  const action=[],click=id=>action.push([id]),set=(id,value)=>action.push([id,value]);
  let body,js,heading;
  switch(kind) {
    case 'filter': {
      heading='Trail gear';
      body=`<div class="tools"><label><input id="stock" type="checkbox"> In stock</label>
        <select id="price"><option value="all">Any price</option><option value="50">Under $50</option><option value="90">Under $90</option></select>
        ${btn('apply','Show items')}</div><div class="tiles">${list(products.slice(0,count),(name,i)=>
          `<article data-price="${16+i*17}" data-stock="${Number(i%3!==1)}"><b>${name}</b><p>$${16+i*17}</p>${i%3===1?'Backordered':'Available'}</article>`)}</div>`;
      js=`on('apply','click',()=>{let n=0; for(const item of document.querySelectorAll('article')){
        item.hidden=($('stock').checked && item.dataset.stock==='0')||Number(item.dataset.price)>=Number($('price').value);
        if(!item.hidden)n++}say(n+' matches')})`;
      if(v!==1) click('stock'); set('price',v<2?'50':'90'); click('apply'); break;
    }
    case 'signin': {
      heading=['Sign in','Member access','Team login','Switch account'][v];
      body=`<form id="login"><label for="mail">Email</label>${field('mail','name@example.test','email')}
        <label for="pass">Password</label>${field('pass','Password','password')}
        <label><input type="checkbox" id="keep"> Keep me signed in</label>
        ${btn('go','Continue',{type:'submit'})}</form>`;
      js=`on('login','submit',e=>{e.preventDefault();say($('pass').value.length<6?'Password too short':'Welcome '+$('mail').value+($('keep').checked?' on this device':''))})`;
      set('mail',`reader${v}@example.test`);set('pass',v===1?'abc':'sample-only');if(dense)click('keep');click('go');break;
    }
    case 'search': {
      heading='Find a destination';
      body=`<div class="tools">${field('query','Search cities','search')}${btn('clear','Clear')}</div>
        <ul>${list(cities.slice(0,count+2),c=>`<li>${c}</li>`)}</ul>`;
      js=`function filter(){let n=0;for(let li of document.querySelectorAll('li')){
        li.hidden=!li.textContent.toLowerCase().includes($('query').value.toLowerCase());if(!li.hidden)n++}say(n+' destinations')}
        on('query','input',filter);on('clear','click',()=>{$('query').value='';filter()})`;
      set('query',['p','i','no-match','o'][v]);if(v===3)click('clear');break;
    }
    case 'calendar': {
      heading=['January','February','March','April'][v]+' 2026';
      body=`<div class="week">${list(['Mo','Tu','We','Th','Fr','Sa','Su'],d=>`<b>${d}</b>`)}
        ${'<span></span>'.repeat([3,6,6,2][v])}${list(range([31,28,31,30][v]),i=>btn('d'+(i+1),String(i+1),{'aria-pressed':false,disabled:i<2}))}</div>`;
      js=`for(const day of document.querySelectorAll('button'))day.addEventListener('click',()=>{
        const prev=document.querySelector('[aria-pressed=true]');if(prev)prev.setAttribute('aria-pressed','false');
        day.setAttribute('aria-pressed','true');say('Selected day '+day.textContent)})`;
      click('d8');click('d'+(14+v));break;
    }
    case 'sort': {
      heading='Invoices';
      body=`<table class="${stack==='bootstrap'?'table table-striped':''}"><thead><tr><th>${btn('city','Office')}</th>
        <th>Invoice</th><th>${btn('due','Due')}</th></tr></thead><tbody id="rows">${list(cities.slice(0,count),(c,i)=>
          `<tr data-total="${(17+i*37)%95}"><td>${c}</td><td>INV-10${v}${i}</td><td>$${(17+i*37)%95}</td></tr>`)}</tbody></table>`;
      js=`let asc=false;function sort(num){asc=!asc;const rows=Array.from(document.querySelectorAll('tbody tr'));
        rows.sort((a,b)=>(asc?1:-1)*(num?a.dataset.total-b.dataset.total:(a.textContent<b.textContent?-1:1)));
        for(const row of rows)$('rows').appendChild(row);say(asc?'Ascending':'Descending')}
        on('due','click',()=>sort(true));on('city','click',()=>sort(false))`;
      click(v<2?'due':'city');if(dense)click(v<2?'due':'city');break;
    }
    case 'dialog': {
      heading='Manage booking';
      body=`<article>Two nights in ${cities[v]}<p>Reservation 48${v}2</p>${btn('open','Cancel booking')}</article>
        <dialog id="modal"><h2>Cancel this stay?</h2><p>Refund to original payment method.</p>
        <div class="tools">${btn('back','Keep trip')}${btn('yes','Confirm')}</div></dialog>`;
      js=`on('open','click',()=>$('modal').showModal());on('back','click',()=>{$('modal').close();say('Booking kept')});
        on('yes','click',()=>{$('modal').close();say('Cancelled')})`;
      click('open'); if(v===1)click('back');if(v===3)click('yes');break;
    }
    case 'menu': {
      heading='Workspace';
      body=`<div class="menu">${btn('toggle','Projects',{'aria-expanded':false})}
        <nav id="choices" hidden>${list(cities.slice(0,count),(c,i)=>btn('p'+i,c))}</nav></div><p>Recent documents</p><article>Design notes<br>Budget proposal</article>`;
      js=`function toggle(){$('choices').hidden=!$('choices').hidden;$('toggle').setAttribute('aria-expanded',!$('choices').hidden)}
        on('toggle','click',toggle);on('choices','click',e=>{say(e.target.textContent+' selected');toggle()})`;
      click('toggle');if(dense)click('p'+v);break;
    }
    case 'tabs': {
      heading='Preferences';
      const tabs=['Profile','Alerts','Security','Billing'];
      body=`<div class="tools" role="tablist">${list(tabs,(t,i)=>btn('t'+i,t,{role:'tab','aria-selected':i===0}))}</div>
        ${list(['Display name','Weekly digest','Recovery email','Payment method'],(x,i)=>`<section role="tabpanel" id="s${i}" ${i?'hidden':''}><h2>${x}</h2>${field('f'+i,x)}</section>`)}`;
      js=`for(let i=0;i<4;i++)on('t'+i,'click',()=>{for(let j=0;j<4;j++){$('s'+j).hidden=i!==j;
        $('t'+j).setAttribute('aria-selected',i===j)}})`;
      click('t'+(1+v%3));break;
    }
    case 'accordion': {
      heading='Help center';
      body=list(['Delivery times','Returns','Order changes','Support'].slice(0,3+v%2),(s,i)=>
        `<details ${v===2&&i===0?'open':''}><summary id="a${i}">${s}</summary><p>${['Allow three business days.','Return within 30 days.','Only before dispatch.','Available weekdays.'][i]}</p></details>`)+btn('close','Collapse all');
      js=`on('close','click',()=>{for(const d of document.querySelectorAll('details'))d.open=false})`;
      click('a1');if(v!==0)click('a2');if(v===3){click('close');click('a0')}break;
    }
    case 'carousel': {
      heading='Explore the collection';
      body=`<div class="gallery">${list(products.slice(0,count),(p,i)=>`<article style="background:${palette[i%4]}" ${i?'hidden':''}><h2>${p}</h2>Slide ${i+1} of ${count}</article>`)}</div>
        <div class="tools">${btn('prev','Previous')}${btn('next','Next')}</div>`;
      js=`const slides=document.querySelectorAll('article');let pos=0;function step(d){slides[pos].hidden=true;
        pos=(pos+d+slides.length)%slides.length;slides[pos].hidden=false;say((pos+1)+' / '+slides.length)}
        on('prev','click',()=>step(-1));on('next','click',()=>step(1))`;
      for(let i=0;i<=v;i++)click(dense?'next':'prev');break;
    }
  }
  const css=`
  body{margin:0;background:#f3f5f9;color:#1f2937;font:16px/1.5 Arial,sans-serif}
  main{margin:${dense?12:28}px auto;background:white;padding:${dense?14:24}px;border:1px solid #d6dce4;border-radius:12px;max-width:${dense?390:580}px}
  header{color:${color};font-size:13px;font-weight:bold}
  h1{font-size:${dense?22:28}px;margin:6px 0 18px;font-weight:600;line-height:1.25}
  h2{font-size:19px;margin:12px 0}p{margin:10px 0}
  .tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:12px 0}
  .tiles,.week{display:grid;grid-template-columns:repeat(${dense?2:3},1fr);gap:10px}
  .week{grid-template-columns:repeat(7,1fr);gap:4px;text-align:center}
  .week button{min-width:0;padding:7px 3px}
  form{display:flex;flex-direction:column;gap:10px;max-width:380px}
  select{padding:7px}article,details,section,li{border:1px solid #ced5df;padding:14px;border-radius:6px}
  details,li{margin:6px 0}details[open]{background:#edf4ff}summary{cursor:pointer;font-weight:600}
  ul{padding:0;list-style:none}table{width:100%;border-collapse:collapse;text-align:left}
  th,td{padding:9px;border-bottom:1px solid #dae1ec}tr:nth-child(even){background:#f1f5f9}
  dialog{border:0;border-radius:10px;padding:24px}dialog::backdrop{background:rgba(20,30,50,.48)}
  .menu{position:relative}nav{position:absolute;top:100%;left:0;background:white;box-shadow:0 6px 16px #1233;padding:10px;z-index:3}
  nav button{display:block;margin:5px;width:154px}
  .gallery article{height:180px;color:white;padding:28px}
  button[aria-pressed=true],button[aria-selected=true]{background:#c34310;color:white}
  output{display:block;color:${color};font-weight:bold;margin-top:12px}
  ${v===2?'main{border-top:5px solid '+color+'} .tools{justify-content:space-between}':''}
  ${stack==='html'?'input:not([type=checkbox]){padding:7px}button{padding:7px 12px}':''}
  *{animation:none!important;transition:none!important}`;
  const html=`<!doctype html><meta charset="utf-8"><title>${heading}</title><style>${base}</style>
    ${stack==='ant'?extractStyle(cache):''}<style>${css}</style><main><header>North / ${stack}</header>
    <h1>${heading}</h1>${body}<output id="message"></output></main>
    <script>const $=id=>document.getElementById(id),on=(id,event,fn)=>$(id).addEventListener(event,fn),
      say=msg=>{$('message').textContent=msg};${js}</script>`;
  return {id:kind+'-'+stack+'-'+v,stack,kind,action,width:[760,420,940,375][v],height:[560,640,520,680][v],html};
}

const root=process.argv[2]||'out/interactive';
fs.mkdirSync(path.join(root,'pages'),{recursive:true});
const manifest=[];
for(const [i,kind] of kinds.entries()) for(const [j,stack] of stacks.entries()) {
  for(const v of range(3+Number((i+j)%3===0))) {
    const {html,...p}=fixture(kind,stack,v);
    fs.writeFileSync(path.join(root,'pages',p.id+'.html'),html);
    manifest.push(p);
  }
}
fs.writeFileSync(path.join(root,'manifest.json'),JSON.stringify(manifest,null,1));
console.log(manifest.length+' pages');
