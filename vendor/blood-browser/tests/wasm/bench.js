// Inputs: kernels.wasm, sql-wasm.wasm, squoosh_png_bg.wasm, esbuild.wasm.
// No OS: host imports are stubs. The kernels and libraries operate in memory.
globalThis.__report=[];
function time(name,n,fn) {
  const value=fn(),samples=[];
  for(let i=0;i<5;i++) {
    const start=__clock();
    let result;
    for(let j=0;j<n;j++)result=fn();
    samples.push((__clock()-start)/n);
    if(!Object.is(result,value)) throw Error('unstable output: '+name);
  }
  samples.sort((a,b)=>a-b);
  __report.push([name,value,samples[2]]);
}
function load(i,name) {
  const before=__clock();
  const module=new WebAssembly.Module(__bin[i]), imports={};
  const ms=__clock()-before;
  for(const entry of WebAssembly.Module.imports(module)){
    (imports[entry.module]??={})[entry.name]=()=>0;
  }
  const start=__clock();
  const e=new WebAssembly.Instance(module,imports).exports;
  __report.push([name+' instance',Object.keys(e).length,__clock()-start]);
  __report.push([name+' module',__bin[i].length,ms]);
  return e;
}
const kernels=load(0,'kernels');
for(const key of ['sum','memory','dot'])time(key,3,()=>kernels[key](100000));
const sql=load(1,'sql.js');
sql.N();
let p=sql.Da(512),mem=new Uint8Array(sql.M.buffer);
function write(i,s){
  for(let j=0;j<s.length;++j)mem[i+j]=s.charCodeAt(j);
  mem[i+s.length]=0;
}
write(p,":memory:");
if(sql.Ca(p,p+32)!==0) throw Error('sqlite3_open');
let d=new DataView(sql.M.buffer),db=d.getUint32(p+32,true);
write(p+64,"WITH RECURSIVE seq(x) AS (VALUES(1) UNION ALL SELECT x+1 FROM seq WHERE x<100) SELECT sum(x) FROM seq;");
time('sql.js recursive sum',3,()=>{
  if(sql.R(db,p+64,-1,p+40,0)!==0)throw Error('sqlite3_prepare_v2');
  const st=d.getUint32(p+40,true);
  if(sql.S(st)!==100)throw Error('sqlite3_step');
  const total=sql.qa(st,0);
  sql.V(st);
  if(total!==5050)throw Error('wrong sum');
  return total;
});
const png=load(2,'PNG');
time('PNG encode',2,()=>{
  const n=4096,ret=png.__wbindgen_add_to_stack_pointer(-16),ptr=png.__wbindgen_malloc(n,1);
  const bytes=new Uint8Array(png.memory.buffer);
  for(let i=0;i<n;++i)bytes[ptr+i]=i%256;
  png.encode(ret,ptr,n,32,32,8);
  const view=new DataView(png.memory.buffer),start=view.getUint32(ret,true),len=view.getUint32(ret+4,true);
  if(view.getUint32(start)!==0x89504e47)throw Error('PNG signature');
  png.__wbindgen_free(start,len,1);
  png.__wbindgen_add_to_stack_pointer(16);
  return len;
});
const es=load(3,'esbuild');
time('esbuild getsp',500,()=>es.getsp());
