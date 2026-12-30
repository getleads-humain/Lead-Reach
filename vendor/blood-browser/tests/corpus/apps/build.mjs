// Run from the cache, via build.sh. Source strings are separate tiny applications,
// not emulations of framework APIs. Only compiled output goes to the web root.
import { build } from 'esbuild';
import { compile } from 'svelte/compiler';
import { transformSync } from '@babel/core';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const root=path.join(process.env.BB_LAB,'corpus/apps');
function put(file,data) {
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,data);
}
const css='body{margin:4vw;font:18px/1.6 sans-serif;color:#142249}a{margin-right:1em}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:15px}article{padding:1em;background:#edf2fe;border-left:4px solid teal}';
const nav='<nav><a href="#latest">Latest</a><a href="#older">Older</a></nav>';
const route=`
const root=document.querySelector('#root');
function subscribe(show){
  async function load(){
    const n=location.hash==='#older'?2:1;
    const r=await fetch('/api/posts?limit=6&page='+n);
    show((await r.json()).items);
  }
  window.addEventListener('hashchange',load);
  load();
}
`;
const items='<main><article v-for="p in posts" :key="p.id"><b>{{p.title}}</b><p>{{p.body}}</p>{{p.author}}</article></main>';
const html=`<article><b>{{p.title}}</b><p>{{p.body}}</p>{{p.author}}</article>`;
const sources={
  react:`import React from 'react'; import {createRoot} from 'react-dom/client';
    function Feed(){const [posts,set]=React.useState([]); React.useEffect(()=>subscribe(set),[]);
      return <main>{posts.map(p=><article key={p.id}><b>{p.title}</b><p>{p.body}</p>{p.author}</article>)}</main>}
    createRoot(root).render(<Feed/>);`,
  preact:`import {h, render} from 'preact';
    subscribe(posts=>render(h('main',null,posts.map(p=>h('article',{key:p.id},h('b',null,p.title),h('p',null,p.body),p.author))),root));`,
  vue:`import {createApp,ref} from 'vue/dist/vue.esm-bundler.js';
    createApp({setup(){const posts=ref([]);subscribe(list=>posts.value=list);return {posts}},template:'${items}'}).mount(root);`,
  svelte:`import {mount} from 'svelte'; import Feed from './Feed.js'; mount(Feed,{target:root,props:{subscribe}});`,
  solid:`import {render} from 'solid-js/web'; import {createSignal,For} from 'solid-js';
    function Feed(){const [posts,set]=createSignal([]);subscribe(set);
      return <main><For each={posts()}>{p=><article><b>{p.title}</b><p>{p.body}</p>{p.author}</article>}</For></main>}
    render(Feed,root);`,
  angular:`import 'zone.js'; import '@angular/compiler'; import {Component,signal} from '@angular/core';
    import {bootstrapApplication} from '@angular/platform-browser';
    class Feed { posts=signal([]); constructor(){subscribe(list=>this.posts.set(list))} }
    Component({selector:'#root',standalone:true,template:'<main>@for(p of posts(); track p.id){${html}}</main>'})(Feed);
    bootstrapApplication(Feed);`,
  lit:"import {html,render} from 'lit';subscribe(posts=>render(html`<main>${posts.map(p=>html`<article><b>${p.title}</b><p>${p.body}</p>${p.author}</article>`)}</main>`,root));",
  alpine:`import Alpine from 'alpinejs';
    root.innerHTML='<main x-data="feed"><template x-for="p in posts"><article><b x-text="p.title"></b><p x-text="p.body"></p><span x-text="p.author"></span></article></template></main>';
    Alpine.data('feed',()=>({posts:[],init(){subscribe(list=>this.posts=list)}})); Alpine.start();`,
  jquery:`import $ from 'jquery'; const feed=$('<main>').appendTo(root);
    subscribe(posts=>{feed.empty(); for(const p of posts) $('<article>').append($('<b>').text(p.title),$('<p>').text(p.body),p.author).appendTo(feed)});`,
  htmx:`import htmx from 'htmx.org';
    function load(){htmx.ajax('GET',location.hash==='#older'?'older.html':'latest.html',{target:'#root',swap:'innerHTML'})}
    window.addEventListener('hashchange',load);load();`
};
fs.rmSync(root,{recursive:true,force:true});
put('Feed.js',compile(`<script>export let subscribe; let posts=[]; subscribe(list=>posts=list);</script>
  <main>{#each posts as p (p.id)}<article><b>{p.title}</b><p>{p.body}</p>{p.author}</article>{/each}</main>`,{filename:'Feed.svelte'}).js.code);
for(const [name,source] of Object.entries(sources)){
  const dir=root+'/'+name;
  put(dir+'/index.html',`<!doctype html><meta charset=utf-8><title>${name}</title><style>${css}</style><h1>${name} journal</h1>${nav}<div id=root></div><script type=module src="./app.js"></script>`);
  let contents=route+source;
  if(name==='solid') contents=transformSync(contents,{presets:['babel-preset-solid']}).code;
  await build({stdin:{contents,loader:'jsx',resolveDir:process.cwd()},bundle:true,minify:true,format:'esm',outfile:dir+'/app.js',
    define:{'process.env.NODE_ENV':'"production"',__VUE_OPTIONS_API__:'true',__VUE_PROD_DEVTOOLS__:'false',__VUE_PROD_HYDRATION_MISMATCH_DETAILS__:'false'}});
}
for(const label of ['latest','older']) put(root+'/htmx/'+label+'.html','<main>'+Array.from({length:6},(_,i)=>`<article>${label} item ${i+1}</article>`).join('')+'</main>');

function generate(name,command,output) {
  const cwd=path.resolve(name);
  execFileSync(path.resolve('node_modules/.bin/'+name),[command],{cwd,timeout:150000,stdio:'inherit'});
  fs.cpSync(cwd+'/'+output,root+'/'+name,{recursive:true});
}
put('next/next.config.mjs',`export default {output:'export',basePath:'/apps/next',trailingSlash:true,experimental:{cpus:2},generateBuildId:async()=>'lab'}`);
put('next/pages/index.jsx',`import {useEffect,useState} from 'react';
export default function App(){
  const [posts,set]=useState([]);
  useEffect(()=>{ ${route} subscribe(set) },[]);
  return <><style>{'${css}'}</style><h1>Next journal</h1>${nav}<main>{posts.map(p=><article key={p.id}>{p.title}<p>{p.body}</p></article>)}</main></>
}`);
generate('next','build','out');
put('nuxt/nuxt.config.ts',`export default defineNuxtConfig({compatibilityDate:'2025-01-01',devtools:{enabled:false},app:{baseURL:'/apps/nuxt/'}})`);
put('nuxt/app.vue',`<script setup>
const posts=ref([]); onMounted(()=>{ ${route} subscribe(v=>posts.value=v) })
</script><template><div><h1>Nuxt journal</h1>${nav}${items}</div></template><style>${css}</style>`);
generate('nuxt','generate','.output/public');
put('astro/astro.config.mjs',`export default {base:'/apps/astro'}`);
put('astro/src/pages/index.astro',`<!doctype html><title>Astro</title><style is:global>${css}</style>
<h1>Astro journal</h1>${nav}<main id="root"></main>
<script is:inline>${route} subscribe(posts=>root.innerHTML=posts.map(p=>'<article>'+p.title+'<p>'+p.body+'</p></article>').join(''))</script>`);
generate('astro','build','dist');
const pages=[];
for(const name of fs.readdirSync(root).sort()){
  const dir=root+'/'+name,h=crypto.createHash('sha256');
  for(const f of fs.readdirSync(dir,{recursive:true}).sort()) if(fs.statSync(dir+'/'+f).isFile()) h.update(f).update(fs.readFileSync(dir+'/'+f));
  const hash=h.digest('hex');
  for(const tab of ['latest','older']) pages.push({id:'apps/'+name+'/'+tab,category:'app-'+name,path:'/apps/'+name+'/#'+tab,hash,
    width:tab==='latest'?1024:390,height:768,shot:'full',wait:"document.querySelectorAll('article').length===6"});
}
put(root+'/index.json',JSON.stringify({pages}));
console.log(pages.length+' routes');
