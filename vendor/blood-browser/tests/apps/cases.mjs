// name, family, exact output, entry point, optional initial markup.
// The test never writes to the page: updates are part of each application.
export function cases(add) {
  const react = "import React from 'react';import {createRoot} from 'react-dom/client';";
  add('profile','React 18','Hello Mira',react+`
    function Card({name}){ return <strong>Hello {name}</strong> }
    createRoot(root).render(<Card name="Mira"/>);`);
  add('cart','React 18','Total 15',react+`
    function Cart(){
      const [prices,set]=React.useState([5]);
      React.useEffect(()=>set(p=>[...p,10]),[]);
      return <output>Total {prices.reduce((a,b)=>a+b,0)}</output>
    }
    createRoot(root).render(<Cart/>);`);
  add('toggle','React 18','Open',react+`
    function Drawer(){
      const [open,set]=React.useState(false), ref=React.useRef();
      React.useEffect(()=>ref.current.click(),[]);
      return <button ref={ref} onClick={()=>set(true)}>{open?'Open':'Closed'}</button>
    }
    createRoot(root).render(<Drawer/>);`);
  add('album','React Router','Album 72',react+`
    import {MemoryRouter,Routes,Route,useParams,Navigate} from 'react-router-dom';
    function Album(){return <h2>Album {useParams().id}</h2>}
    createRoot(root).render(<MemoryRouter><Routes><Route path="/" element={<Navigate to="/music/72"/>}/>
      <Route path="/music/:id" element={<Album/>}/></Routes></MemoryRouter>);`);
  add('inventory','Vue 3','2 pears',`
    import {createApp,h} from 'vue';
    createApp({data(){return {n:1}},mounted(){this.n++},render(){return h('b',this.n+' pears')}}).mount('#item')`,
    '<span id=item></span>');
  add('tasks','Vue 3','washdry',`
    import {createApp} from 'vue/dist/vue.esm-bundler.js';
    createApp({data(){return {tasks:['wash']}},created(){this.tasks.push('dry')}}).mount('#list')`,
    '<ul id=list><li v-for="name in tasks">{{name}}</li></ul>');
  add('thermometer','Svelte legacy API','21 C',`
    <script>import {onMount} from 'svelte'; let t=19; onMount(()=>{t+=2})</script><b>{t} C</b>`);
  add('receipt','Svelte legacy API','7 units',`
    <script>let amounts=[1,4]; $: total=amounts.reduce((a,b)=>a+b,0); amounts=[...amounts,2]</script>
    <output>{total} units</output>`);
  add('ranking','Preact','BethAna',`
    import {render,h} from 'preact';
    const rows=['Ana','Beth'];
    function paint(){render(h('ol',{},rows.map(n=>h('li',{key:n},n))),root)}
    paint();rows.reverse();paint();`);
  add('hook','Preact','5 votes',`
    import {render,h} from 'preact';import {useLayoutEffect,useState} from 'preact/hooks';
    function Ballot(){const [n,set]=useState(3);useLayoutEffect(()=>set(5),[]);return h('b',null,n+' votes')}
    render(h(Ballot),root);`);
  add('greeting','Lit','Dear Lin',"import {html,render} from 'lit'; const name='Lin'; render(html`<p>Dear ${name}</p>`,root)");
  add('lit-update','Lit','2 saved',"import {html,render} from 'lit'; const card=n=>html`<span>${n} saved</span>`; render(card(0),root);render(card(2),root)");
  add('checkout','Alpine','12',`
    import Alpine from 'alpinejs';Alpine.start();`,
    '<div x-data="{price:4,qty:3}"><output x-text="price*qty"></output></div>');
  add('fragment','htmx','Loaded fragment',`
    import htmx from 'htmx.org';htmx.ajax('GET','./news.html',{target:'#root',swap:'innerHTML'})`);
  add('panels','jQuery plugins','Details',`
    import $ from 'jquery';window.jQuery=$;require('jquery-ui/ui/version');require('jquery-ui/ui/widget');
    $.widget('lab.panel',{_create(){this.element.append($('<summary>').text(this.options.title))}});
    $(root).panel({title:'Details'});`);
  add('validate','jQuery plugins','Required',`
    import $ from 'jquery';import 'jquery-validation';
    $('form').validate({messages:{zip:'Required'}});$('form').valid()`,
    '<form><input name=zip required></form>');
  add('delegate','jQuery','Tea',`
    import $ from 'jquery';$(root).on('click','button',function(){$(root).text($(this).data('drink'))});
    $('<button data-drink="Tea">order</button>').appendTo(root).trigger('click');`);
  add('score','Backbone','Score 9',`
    import Backbone from 'backbone';import $ from 'jquery';Backbone.$=$;
    const V=Backbone.View.extend({initialize(){this.listenTo(this.model,'change',this.render)},
      render(){this.$el.text('Score '+this.model.get('points'))}});
    const model=new Backbone.Model({points:0});new V({model,el:root});model.set('points',9);`);
  add('shelf','Backbone','Apple, Fig',`
    import Backbone from 'backbone';
    const books=new Backbone.Collection([],{comparator:'title'});
    books.on('sort',()=>root.textContent=books.pluck('title').join(', '));
    books.add([{title:'Fig'},{title:'Apple'}]);`);
  add('balance','Redux','Balance 24',`
    import {createStore} from 'redux';
    const store=createStore((state=0,a)=>a.type==='pay'?state+a.amount:state);
    store.subscribe(()=>root.textContent='Balance '+store.getState());
    for(const amount of [15,9])store.dispatch({type:'pay',amount});`);
  add('reading','Redux','page 5 of 40',`
    import {combineReducers,createStore} from 'redux';
    const s=createStore(combineReducers({page:(n=1,a)=>a.page??n,total:(n=40)=>n}));
    s.dispatch({type:'goto',page:5});const {page,total}=s.getState();root.textContent='page '+page+' of '+total;`);
  add('stock','Zustand','4 left',`
    import {createStore} from 'zustand/vanilla';
    const store=createStore(set=>({n:5,buy:()=>set(v=>({n:v.n-1}))}));
    store.subscribe(x=>root.textContent=x.n+' left');store.getState().buy();`);
  add('session','Zustand','Signed in',react+`
    import {create} from 'zustand';const useSession=create(()=>({user:null}));
    function Welcome(){const user=useSession(s=>s.user);return <p>{user?'Signed in':'Guest'}</p>}
    createRoot(root).render(<Welcome/>);useSession.setState({user:'Ji'});`);
  add('query-cache','TanStack Query','plum:1',`
    import {QueryClient} from '@tanstack/react-query';const c=new QueryClient();let calls=0;
    const q={queryKey:['fruit'],queryFn:async()=>{calls++;return 'plum'},staleTime:Infinity};
    c.fetchQuery(q).then(()=>c.fetchQuery(q)).then(f=>root.textContent=f+':'+calls);`);
  add('query-list','TanStack Query','AdaLin',react+`
    import {QueryClient,QueryClientProvider,useQuery} from '@tanstack/react-query';
    function People(){const q=useQuery({queryKey:['team'],queryFn:async()=>['Ada','Lin']});
      return <ul>{q.data?.map(n=><li key={n}>{n}</li>)}</ul>}
    createRoot(root).render(<QueryClientProvider client={new QueryClient()}><People/></QueryClientProvider>);`);
  add('badge','styled-components','Active',react+`
    import styled from 'styled-components';
    const Badge=styled.span({color:'green',padding:6});
    createRoot(root).render(<Badge>Active</Badge>);`);
  add('chip','Emotion','Ready',react+`
    import styled from '@emotion/styled';
    const Chip=styled('button')(({tone})=>({color:tone}));
    createRoot(root).render(<Chip tone="navy">Ready</Chip>);`);
  add('utility','Tailwind Play','37px',`
    import '@tailwindcss/browser';
    function show(){root.textContent=getComputedStyle(root).paddingLeft}
    root.className='pl-[37px]';setTimeout(show,200);`);
  add('notice','Bootstrap JS','Dismissed',`
    import Alert from 'bootstrap/js/dist/alert';const el=root.firstChild;
    el.addEventListener('closed.bs.alert',()=>root.textContent='Dismissed');new Alert(el).close();`,
    '<div class=alert>Warning</div>');
  add('switch','Bootstrap JS','true',`
    import Button from 'bootstrap/js/dist/button';const el=root.firstChild;
    new Button(el).toggle();el.textContent=el.getAttribute('aria-pressed');`,'<button>Off</button>');
  add('bars','D3','ABC',`
    import {select} from 'd3';select(root).append('svg').selectAll('text')
      .data(['A','B','C']).join('text').attr('x',(_,i)=>i*20).text(d=>d);`);
  add('median','D3','median: 7',`
    import {median,csvParse} from 'd3';const rows=csvParse('v\\n1\\n9\\n7');
    root.textContent='median: '+median(rows,r=>+r.v);`);
  add('sales','Chart.js','3 bars',`
    import Chart from 'chart.js/auto';
    const c=new Chart(root.firstChild,{type:'bar',data:{labels:['Q1','Q2','Q3'],datasets:[{data:[3,7,2]}]},
      options:{animation:false,responsive:false}});
    root.append(c.getDatasetMeta(0).data.length+' bars');`,'<canvas width=300 height=160></canvas>');
  add('map','Leaflet','51,2 z6',`
    import L from 'leaflet';const map=L.map('map',{attributionControl:false,zoomControl:false}).setView([51,2],6);
    const c=map.getCenter();root.append(c.lat+','+c.lng+' z'+map.getZoom());`,
    '<div id=map style="height:180px;width:300px"></div>');
  add('scene','Three.js','WebGL unavailable: 1 object',`
    import {Scene,Mesh,BoxGeometry} from 'three';
    const scene=new Scene();scene.add(new Mesh(new BoxGeometry()));
    const canvas=document.createElement('canvas');
    if(!canvas.getContext('webgl2'))root.textContent='WebGL unavailable: '+scene.children.length+' object';
    else root.appendChild(canvas);`);
  add('editor','CodeMirror','line 2: hello',`
    import CodeMirror from 'codemirror';const cm=CodeMirror(root,{value:'title\\nworld'});
    cm.replaceRange('hello',{line:1,ch:0},{line:1,ch:5});
    const v='line '+cm.lineCount()+': '+cm.getLine(1);root.textContent=v;`);
  add('notes','Marked','read this',`
    import {marked} from 'marked';root.innerHTML=marked.parseInline('**read** this');`);
  add('template','Mustache','A&B',`
    import Mustache from 'mustache';root.innerHTML=Mustache.render('<em>{{title}}</em>',{title:'A&B'});`);
  add('calendar','Day.js','2024-02-29',`
    import dayjs from 'dayjs';root.textContent=dayjs('2024-02-28').add(1,'day').format('YYYY-MM-DD');`);
  add('catalog','Lodash','blue-red',`
    import {uniq,sortBy} from 'lodash-es';root.textContent=sortBy(uniq(['red','blue','red'])).join('-');`);
}

export function platform(add) {
  add('visits','Analytics','visit,checkout',`
    (function(w,k){w[k]=w[k]||function(){(w[k].q=w[k].q||[]).push(arguments)}})(window,'track');
    track('event','visit');track('event','checkout');
    const events=[];for(const e of track.q) if(e[0]==='event')events.push(e[1]);
    root.textContent=events.join(',');`);
  add('tag-manager','Analytics','view:7',`
    const q=window.dataLayer=window.dataLayer||[];
    q.push({event:'view',id:7});const s=document.createElement('script');
    s.async=true;s.src='./tag.js';document.head.appendChild(s);`);
  add('lazy-card','Observers','Lazy card',`
    const io=new IntersectionObserver(entries=>{
      if(entries.some(e=>e.isIntersecting)){root.textContent=root.dataset.content;io.disconnect()}
    });root.dataset.content='Lazy card';root.style.height='30px';io.observe(root);`);
  add('infinite','Observers','123456',`
    let page=0;
    const io=new IntersectionObserver(entries=>{
      if(!entries.some(e=>e.isIntersecting))return;
      io.disconnect();const next=document.createElement('li');
      for(let i=0;i<3;i++){const li=document.createElement('li');li.textContent=String(++page);root.appendChild(li)}
      root.appendChild(next);if(page<6)io.observe(next)
    });io.observe(root.firstChild);`,'<li></li>');
  add('watch','Observers','email set',`
    const observer=new MutationObserver(records=>{root.textContent=records[0].attributeName+' set';observer.disconnect()});
    observer.observe(root,{attributes:true});root.setAttribute('email','yes');`);
  add('counter-element','Components','connected',`
    customElements.define('lab-count',class extends HTMLElement{
      connectedCallback(){this.textContent='connected'}
    });root.appendChild(document.createElement('lab-count'));`);
  add('upgrade','Components','21 km',`
    class Distance extends HTMLElement{
      static get observedAttributes(){return ['km']}
      attributeChangedCallback(name,old,value){this.textContent=value+' km'}
    }
    customElements.define('trip-distance',Distance);
    root.firstChild.setAttribute('km','21');`,'<trip-distance km="5"></trip-distance>');
  add('shadow','Components','sent',`
    const shadow=root.attachShadow({mode:'open'});
    shadow.innerHTML='<button>send</button>';
    root.addEventListener('done',e=>root.textContent=e.detail);
    shadow.firstChild.dispatchEvent(new CustomEvent('done',{detail:'sent',bubbles:true,composed:true}));`);
  add('contact','Forms','valid email',`
    const form=root.firstChild, field=form.querySelector('input');
    field.value='bad';const invalid=!form.checkValidity();
    field.value='a@example.com';if(invalid && form.checkValidity())root.textContent='valid email';`,
    '<form><input type=email required></form>');
  add('signup','Forms','Ana:pro',`
    const form=root.firstChild;form.addEventListener('submit',e=>{
      e.preventDefault();const data=new FormData(form);root.textContent=data.get('user')+':'+data.get('tier')
    });form.requestSubmit();`,'<form><input name=user value=Ana><input type=radio name=tier checked value=pro></form>');
  add('passwords','Forms','Mismatch',`
    const [a,b]=root.querySelectorAll('input');b.setCustomValidity(a.value===b.value?'':'Mismatch');
    if(!b.checkValidity())root.append(b.validationMessage);`,'<input value=xy><input value=xx>');
  add('search','Routing','Search: cold brew',`
    history.pushState({title:'Search'},'', '?q=cold+brew');
    root.textContent=history.state.title+': '+new URLSearchParams(location.search).get('q');`);
  add('hash','Routing','About',`
    const routes={'#about':'About','#home':'Home'};
    window.addEventListener('hashchange',()=>root.textContent=routes[location.hash]);location.hash='about';`);
  add('filters','Storage','navy / 2',`
    localStorage.setItem('filters',JSON.stringify({color:'navy',size:2}));
    const f=JSON.parse(localStorage.getItem('filters'));root.textContent=f.color+' / '+f.size;`);
  add('chain','Scheduling','123',`
    root.append('1');Promise.resolve().then(()=>root.append('2'));setTimeout(()=>root.append('3'),10);`);
  add('frame','Scheduling','drawn',`
    requestAnimationFrame(()=>requestAnimationFrame(()=>root.textContent='drawn'));`);
  add('table','DOM','FruitTea',`
    const tpl=document.createElement('template');tpl.innerHTML='<tr><td></td></tr>';
    for(const title of ['Fruit','Tea']){
      const row=tpl.content.cloneNode(true);row.querySelector('td').textContent=title;root.firstChild.appendChild(row)
    }`,'<table></table>');
  add('status','Network','200 visitors',`
    fetch('/api/stats/1').then(r=>r.json()).then(day=>root.textContent=day.visits+' visitors');`);
  add('lookup','Network','Ada Moreau',`
    const req=new XMLHttpRequest();req.open('GET','/api/users/1');req.responseType='json';
    req.onload=()=>root.textContent=req.response.name;req.send();`);
  add('reward','Events','Gold 3',`
    const signals=new EventTarget();
    signals.addEventListener('points',e=>root.textContent='Gold '+e.detail,{once:true});
    for(const n of [3,5])signals.dispatchEvent(new CustomEvent('points',{detail:n}));`);
}
