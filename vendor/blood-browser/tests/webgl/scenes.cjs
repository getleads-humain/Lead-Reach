// Local fixtures only. Same bundled script, camera, sample count and viewport in both browsers.
const {launch} = require('puppeteer-core');
const {PNG} = require('pngjs');
const {buildSync} = require('esbuild');
const {createServer} = require('node:http');
const fs = require('node:fs');
const {promisify} = require('node:util');
const exec = promisify(require('node:child_process').execFile);
const [bin,dir,...selection] = process.argv.slice(2);
const size = 160;
const bundle = code => buildSync({stdin:{contents:code,resolveDir:process.env.NODE_PATH},write:false,
  bundle:true,format:'iife',minify:true,platform:'browser',nodePaths:[process.env.NODE_PATH]}).outputFiles[0].text;
const catalog=require('./catalog.cjs');
const materials=require('./materials.cjs');
catalog.material='function(i){'+materials.code+'(i)}';
const counts={shader:8,three:10,regl:6,pixi:5,babylon:5,maplibre:3,deck:3,material:materials.names.length};
const scenes={};
for(const [lib,count] of Object.entries(counts))for(let i=0;i<count;i++){
  const id=lib==='material'?materials.names[i]:lib==='shader'&&i===0?'gradient':lib==='three'&&i===0?'three':lib+i;
  if(!selection.length||selection.includes(id)||selection.includes(lib+'*'))scenes[id]={lib,i};
}
if(!Object.keys(scenes).length)throw Error('no matching scenes');
const scripts={material:'import * as T from "three";import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";window.THREE=T;window.GLTFLoader=GLTFLoader',
  three:'window.THREE=require("three")',pixi:'window.PIXI=require("pixi.js")',
  regl:'window.createREGL=require("regl")',babylon:'window.BABYLON=require("babylonjs")',
  deck:'import * as core from "@deck.gl/core"; import * as layers from "@deck.gl/layers"; window.deckgl=core;window.layers=layers'};
const libs={};
for(const lib of new Set(Object.values(scenes).map(s=>s.lib))){
  if(lib==='maplibre')libs[lib]=fs.readFileSync(require.resolve('maplibre-gl'),'utf8');
  else if(lib!=='shader')libs[lib]=bundle(scripts[lib]);
}
function diagnostics() {
  result.errors=[];result.trace=[];
  const old=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(...args){
    const g=old.apply(this,args);
    if(!g||!g.getError||g.traced)return g;
    g.traced=true;
    const ids=new Map();
    function compact(x){
      if(x==null||typeof x!=='object')return String(x).slice(0,40);
      if(ArrayBuffer.isView(x))return x.constructor.name+'['+x.length+']';
      if(!ids.has(x))ids.set(x,'#'+ids.size);
      return ids.get(x);
    }
    const error=g.getError.bind(g);
    for(const k of Object.getOwnPropertyNames(Object.getPrototypeOf(g))){
      if(k==='constructor'||k==='getError'||typeof g[k]!=='function')continue;
      const orig=g[k];
      g[k]=function(...x){
        const y=orig.apply(g,x);
        const err=error();
        const text=k+'('+x.map(compact).join(',')+')'+(y!==undefined?' = '+compact(y):'');
        if(err&&result.errors.length<25)result.errors.push([err,text]);
        if(k==='compileShader'&&!g.getShaderParameter(x[0],g.COMPILE_STATUS))result.errors.push(g.getShaderInfoLog(x[0]));
        if(/[bB]uffer|Block|^draw|Program|Attrib|^uniform/.test(k))result.trace.push(text);
        if(result.trace.length>200)result.trace.shift();
        return y;
      }
    }
    return g;
  };
}
function html(id) {
  const {lib,i}=scenes[id];
  return '<!doctype html><style>*{margin:0}canvas{display:block}</style><canvas width="'+size+'" height="'+size+'"></canvas>'+
    '<script>var result={},canvas=document.querySelector("canvas");window.onerror=(m,s,l,c)=>{result.error=[m,l,c]};'+
    'console.error=(...args)=>{result.console=String(args).slice(0,2000)}</script>'+
    (process.env.GL_TRACE?'<script>('+diagnostics+')()</script>':'')+
    (libs[lib]?'<script src="/'+lib+'.js"></script>':'')+
    '<script>(async()=>{try{let gl=await ('+catalog[lib]+')('+i+');result.gl=gl.getError();}'+
    'catch(e){result.error=String(e.stack||e).slice(0,600)}finally{result.done=true}})()</script>';
}
function compare(id){
  const read=s=>PNG.sync.read(fs.readFileSync(dir+'/'+id+'.'+s+'.png'));
  const a=read('chrome'), b=read('blood');
  if (a.width!==b.width||a.height!==b.height) throw Error("viewport mismatch");
  let sum=0,bad=0,chromeArt=false,bloodArt=false;
  for(let i=0;i<a.data.length;i+=4){
    let max=0;
    for(let j=0;j<3;j++){
      chromeArt ||= a.data[i+j]!==a.data[j];
      bloodArt ||= b.data[i+j]!==b.data[j];
    }
    for(let j=0;j<3;j++){
      const d=Math.abs(a.data[i+j]-b.data[i+j]);sum+=d;max=Math.max(max,d);
    }
    bad+=max>2;
  }
  return {chromeArt,bloodArt,mae:+(sum/(size*size*3)).toFixed(3),over2:bad,total:size*size};
}
async function run(){
  fs.mkdirSync(dir,{recursive:true});
  const server=createServer((req,res)=>{
    const path=req.url.slice(1);
    if (path.endsWith('.js')&&libs[path.slice(0,-3)]) {
      res.setHeader('content-type','text/javascript');
      res.end(libs[path.slice(0,-3)]);
    }else if(Object.hasOwn(scenes,path)) {
      res.setHeader('content-type','text/html');
      res.end(html(path));
    }else{res.statusCode=404;res.end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try {
    browser=await launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:[
      '--no-sandbox','--disable-lcd-text','--font-render-hinting=slight','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
    const page=await browser.newPage();
    page.on('pageerror',e=>console.error('Chrome',String(e).slice(0,200)));
    await page.setViewport({width:size,height:size});
    await page.evaluateOnNewDocument(()=>{
      window.sources=[];
      for(const ctor of [WebGLRenderingContext,WebGL2RenderingContext]){
        const original=ctor.prototype.shaderSource;
        ctor.prototype.shaderSource=function(sh,source){
          sources.push(source);return original.call(this,sh,source);
        };
      }
    });
    for(const id of Object.keys(scenes)){
      const url='http://127.0.0.1:'+server.address().port+'/'+id;
      await page.goto(url,{waitUntil:'load'});
      await page.waitForFunction(()=>window.result?.done,{timeout:8000}).catch(()=>{});
      const chrome=await page.evaluate(()=>result);
      const sources=await page.evaluate(()=>window.sources);
      sources.forEach((s,i)=>fs.writeFileSync(dir+'/'+id+'.'+i+'.glsl',s));
      await page.screenshot({path:dir+'/'+id+'.chrome.png'});
      if(bin==='-'){console.log({id,chrome});continue;}
      const common=['--viewport',size+'x'+size,'--timeout-ms','15000','--wait-until','load',url];
      if(['maplibre','babylon','deck','material'].includes(scenes[id].lib)) common.push('--wait-function','window.result && window.result.done');
      const opts={timeout:45000,maxBuffer:4096*1024};
      try{
        const {stdout}=await exec(bin,['eval','--script','result',...common],opts);
        const blood=JSON.parse(stdout);
        await exec(bin,['screenshot','-o',dir+'/'+id+'.blood.png',...common],opts);
        console.log(JSON.stringify({id,chrome,blood,...compare(id)}));
      }catch(e){console.error(id,e.message.slice(0,500));process.exitCode=1;}
    }
  }finally{if(browser)await browser.close();server.closeAllConnections();server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1});

