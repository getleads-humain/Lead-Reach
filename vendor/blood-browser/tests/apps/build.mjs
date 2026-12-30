// Runs in $BB_LAB/script-build. Keep node_modules and all generated sites there.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {build} from 'esbuild';
import {compile} from 'svelte/compiler';
import {cases,platform} from './cases.mjs';

const root=path.join(process.env.BB_LAB,'script-apps');
let legacyLab=process.env.BB_APPS_SVELTE4_LAB;
const pages=[];
const legacyPages=[];
const put=(name,data)=>{
  fs.mkdirSync(path.dirname(name),{recursive:true});
  fs.writeFileSync(name,data);
};
function page(id,group,text,script='') {
  if(pages.some(p=>p.id===id)) throw Error('duplicate '+id);
  pages.push({id,group,expected:[text],path:'/tmp/'+id+'/',selector:'#root',script});
  return root+'/'+id;
}
function preflightLegacy() {
  if (!legacyLab) return null;
  if (!path.isAbsolute(legacyLab)) throw Error('BB_APPS_SVELTE4_LAB must be an absolute trusted lab path');
  const old = fs.realpathSync(legacyLab), current = fs.realpathSync(process.env.BB_LAB);
  if (old === current || old.startsWith(current+path.sep) || current.startsWith(old+path.sep))
    throw Error('BB_APPS_SVELTE4_LAB must be a separate trusted lab, not BB_LAB or a nested path');
  const oldRoot = path.join(old, 'script-apps');
  if (!fs.statSync(oldRoot).isDirectory() || fs.lstatSync(oldRoot).isSymbolicLink()) throw Error('BB_APPS_SVELTE4_LAB has an unsafe script-apps directory');
  const pkg = JSON.parse(fs.readFileSync(path.join(old, 'script-build', 'package.json'), 'utf8'));
  if (pkg.dependencies?.svelte4 !== 'npm:svelte@4.2.20') throw Error('BB_APPS_SVELTE4_LAB does not identify the trusted Svelte 4.2.20 fixture build');
  const lock = JSON.parse(fs.readFileSync(path.join(old, 'script-build', '.installed-package-lock.json'), 'utf8'));
  if (lock.packages?.['node_modules/svelte4']?.version !== '4.2.20') throw Error('BB_APPS_SVELTE4_LAB lock metadata does not contain Svelte 4.2.20');
  const manifest = JSON.parse(fs.readFileSync(path.join(oldRoot, 'index.json'), 'utf8'));
  return [['thermometer', '21 C'], ['receipt', '7 units']].map(([id,text]) => {
    const entry = manifest.find(p => p.id === id && p.group === 'Svelte 4' && p.expected?.[0] === text && p.script === 'app.js');
    if (!entry) throw Error(`BB_APPS_SVELTE4_LAB is missing trusted Svelte 4 manifest metadata for ${id}`);
    const dir = path.join(oldRoot,id), actual = fs.realpathSync(dir);
    if (!actual.startsWith(oldRoot+path.sep) || !fs.statSync(actual).isDirectory() || fs.lstatSync(dir).isSymbolicLink()) throw Error(`BB_APPS_SVELTE4_LAB has unsafe fixture directory ${id}`);
    const files = Object.fromEntries(['index.html','app.js'].map(name => {
      const file = path.join(actual,name), stat = fs.lstatSync(file);
      if (!stat.isFile() || stat.isSymbolicLink()) throw Error(`BB_APPS_SVELTE4_LAB has unsafe or missing ${id}/${name}`);
      return [name,fs.readFileSync(file)];
    }));
    return {id,text,files};
  });
}
function legacyPage({id,text,files}) {
  const target = page('svelte4-'+id, 'Svelte 4 native (opt-in)', text, 'app.js');
  for (const [name,data] of Object.entries(files)) put(path.join(target,name),data);
  legacyPages.push(id);
}
const html=(body='',script='app.js',type='text/javascript')=>
  `<!doctype html><meta charset=utf-8><title>Lab</title><div id=root>${body}</div><script type="${type}" src="${script}"></script>`;
const legacyFixtures=preflightLegacy();
fs.rmSync(root,{recursive:true,force:true});
const entries=[];
cases((...a)=>entries.push(a));
platform((...a)=>entries.push(a));
for(let [id,group,text,contents,body] of entries) {
  const dir=page(id,group,text,'app.js');
  if(group==='Svelte legacy API') {
    put('Card.js',compile(contents,{filename:'Card.svelte',compatibility:{componentApi:4}}).js.code);
    contents="import Card from './Card.js';new Card({target:root})";
  }
  put(dir+'/index.html',html(body));
  await build({stdin:{contents:"const root=document.getElementById('root');\n"+contents,loader:'jsx',resolveDir:process.cwd()},
    bundle:true,minify:true,format:'iife',outfile:dir+'/app.js',define:{'process.env.NODE_ENV':'"production"'}});
}
if (legacyFixtures) legacyFixtures.forEach(legacyPage);
put(root+'/fragment/news.html','<article>Loaded fragment</article>');
put(root+'/tag-manager/tag.js',`
  for(const entry of window.dataLayer)document.getElementById('root').textContent=entry.event+':'+entry.id;`);

// Each build has a real module boundary and a different application.
const cli=(name,args,cwd)=>execFileSync(path.resolve('node_modules/.bin/'+name),args,
  {cwd,timeout:90000,stdio:'inherit'});
for(const [tool,text,lib,expr] of [
  ['vite','USD 3.50','export function price(n){return "USD "+n.toFixed(2)}','price(3.5)'],
  ['webpack','6 seats','export const available=(n,used)=>(n-used)+" seats"','available(8,2)'],
  ['rollup','Cloudy','export const icons={cloud:"Cloudy"}','icons.cloud'],
  ['esbuild','AB','export const initials=s=>s.split(" ").map(w=>w[0]).join("")','initials("Ada Byrne")'],
  ['parcel','Light','export default n=>n<3?"Light":"Heavy"','weight(1)'],
]){
  const dir=page(tool,tool,text);
  const cwd=path.resolve('tool-'+tool);
  const binding=tool==='parcel'?'weight':'{'+expr.match(/^\w+/)[0]+'}';
  put(cwd+'/lib.js',lib);
  put(cwd+'/main.js',`import ${binding} from './lib.js';document.getElementById('root').textContent=${expr}`);
  put(cwd+'/index.html',html('','./main.js','module'));
  if(tool==='parcel') {
    cli(tool,['build','index.html','--no-source-maps','--no-autoinstall','--public-url','./','--dist-dir',dir],cwd);
  } else if(tool==='vite') {
    cli(tool,['build','--base','./','--outDir',dir],cwd);
  } else {
    put(dir+'/index.html',html('','./app.js','module'));
    if(tool==='webpack'){
      const {default:webpack}=await import('webpack');
      await new Promise((ok,no)=>webpack({context:cwd,entry:'./main.js',mode:'production',
        experiments:{outputModule:true},output:{module:true,path:dir,filename:'app.js'}},
        (err,stats)=>err||stats.hasErrors()?no(err||Error(stats.toString())):ok()));
    } else if(tool==='rollup'){
      const {rollup}=await import('rollup');
      const out=await rollup({input:cwd+'/main.js'});
      await out.write({format:'es',file:dir+'/app.js'});await out.close();
    } else await build({entryPoints:[cwd+'/main.js'],outfile:dir+'/app.js',format:'esm',bundle:true});
  }
}

const kit=page('kit','SvelteKit','Hydrated');
// A prior SvelteKit 2 build leaves this unsupported config behind in reused labs.
fs.rmSync('kit/svelte.config.js',{force:true});
put('kit/package.json',JSON.stringify({type:'module',private:true}));
put('kit/vite.config.js',`import adapter from '@sveltejs/adapter-static';import {sveltekit} from '@sveltejs/kit/vite';export default {plugins:[sveltekit({adapter:adapter(),paths:{base:'/tmp/kit'}})]};`);
put('kit/src/app.html','<!doctype html><html><head>%sveltekit.head%</head><body><div>%sveltekit.body%</div></body></html>');
put('kit/src/routes/+page.js','export const prerender=true;export const trailingSlash="always";');
put('kit/src/routes/+page.svelte',`<script>import {onMount} from 'svelte';let label='Loading';onMount(()=>{label='Hydrated'})</script><main id="root">{label}</main>`);
cli('vite',['build'],'kit');
fs.cpSync('kit/build',kit,{recursive:true});
put(root+'/index.json',JSON.stringify(pages,null,2));
console.log(pages.length+' new apps'+(legacyPages.length ? `; reused native Svelte 4: ${legacyPages.join(', ')}` : ''));
