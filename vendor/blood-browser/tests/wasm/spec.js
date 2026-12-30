// The shell reads only the inputs named by run.py, before executing this file.
const W = WebAssembly;
const report = globalThis.__report = {pass:0, fail:0, errors:[], complete:false};
const modules = new Map(), adapters = new Map(), refs = new Map();
const registry = Object.create(null);
const noop = () => {};
registry.spectest = {
  print:noop,print_i32:noop,print_i64:noop,print_f32:noop,print_f64:noop,
  print_i32_f32:noop,print_f64_f64:noop,global_i32:666,global_i64:666n,
  global_f32:666.6,global_f64:666.6,
  memory:new W.Memory({initial:1, maximum:2}),
  table:new W.Table({element:'anyfunc', initial:10, maximum:20})
};
let last;
function input(x) {
  if (x.type==='v128') {
    const w=BigInt(x.lane_type.slice(1));
    let bits=0n;
    for(let i=x.value.length-1;i>=0;i--) bits=(bits<<w)|BigInt.asUintN(Number(w),BigInt(x.value[i]));
    return [bits, bits>>64n];
  }
  if (x.value==='null') return [null];
  if (x.type==='externref') {
    if(!refs.has(x.value)) refs.set(x.value,{id:x.value});
    return [refs.get(x.value)];
  }
  return [x.type.endsWith('64') ? BigInt(x.value) : Number(x.value)];
}
function equal(t,raw,expected) {
  if (expected==='null') return raw===null;
  if (t==='externref') return raw===refs.get(expected);
  if (t==='funcref') return typeof raw==='function';
  const w=Number(t.slice(1));
  const bits=BigInt.asUintN(w,BigInt(raw));
  if (expected==='nan:canonical'||expected==='nan:arithmetic') {
    const mask=w===32 ? 0x7fc00000n : 0x7ff8000000000000n;
    return expected==='nan:canonical' ? BigInt.asUintN(w-1,bits)===mask : (bits&mask)===mask;
  }
  return bits===BigInt.asUintN(w,BigInt(expected));
}
function verify(actual,expected) {
  const values=Array.isArray(actual) ? actual : actual===undefined ? [] : [actual];
  let j=0;
  for (const x of expected) {
    if (x.type==='v128') {
      const w=BigInt(x.lane_type.slice(1));
      let bits=BigInt.asUintN(64,values[j++]) | (values[j++]<<64n);
      for(const lane of x.value) {
        if(!equal(x.lane_type,bits,lane)) throw Error('lane mismatch: '+lane);
        bits>>=w;
      }
    } else if(!equal(x.type,values[j++],x.value)) throw Error('result mismatch: '+x.value+' vs '+actual);
  }
  if (j!==values.length) throw Error('wrong arity');
}
function expect(error,f) {
  try { f() } catch(e) { if(e instanceof error) return; throw e }
  throw Error('expected '+error.name);
}
function action(c) {
  const a=c.action, ex=a.module ? modules.get(a.module) : last;
  let f=ex[a.field];
  if (a.type==='get') {
    const x=f.value, t=c.expected?.[0]?.type;
    if(t==='f32') return new Uint32Array(new Float32Array([x]).buffer)[0];
    if(t==='f64') return new BigUint64Array(new Float64Array([x]).buffer)[0];
    return x;
  }
  if(c.adapter!==undefined) {
    if (!adapters.has(f)) {
      const m=new W.Module(__bin[c.adapter]);
      adapters.set(f,new W.Instance(m,{m:{f}}).exports.f);
    }
    f=adapters.get(f);
  }
  if(c.adapter===undefined) return f(...a.args.map(x=>{
    if(x.type==='f32')return new Float32Array(new Uint32Array([Number(x.value)]).buffer)[0];
    if(x.type==='f64')return new Float64Array(new BigUint64Array([BigInt(x.value)]).buffer)[0];
    return input(x)[0];
  }));
  return f(...a.args.flatMap(input));
}
function command(c) {
  const make=()=>new W.Module(__bin[c.bin]);
  const instantiate=()=>new W.Instance(make(),registry);
  switch(c.type) {
  case 'module':
    last=undefined;
    last=instantiate().exports;
    if(c.name) modules.set(c.name,last);
    break;
  case 'register':
    registry[c.as]=c.name ? modules.get(c.name) : last;
    if(!registry[c.as]) throw Error('no instance');
    break;
  case 'assert_invalid': case 'assert_malformed': expect(W.CompileError,make); break;
  case 'assert_unlinkable': expect(W.LinkError,instantiate); break;
  case 'assert_uninstantiable': expect(W.RuntimeError,instantiate); break;
  case 'assert_trap': case 'assert_exhaustion': expect(W.RuntimeError,()=>action(c)); break;
  case 'assert_exception': expect(W.Exception,()=>action(c)); break;
  case 'assert_return': {
    const actual=action(c);
    if(c.either) {
      for(const alt of c.either){try{verify(actual,[alt]);return}catch(e){}}
      throw Error('no matching alternative');
    }
    verify(actual,c.expected);
    break;
  }
  case 'action': action(c); break;
  default: throw Error('unsupported command '+c.type);
  }
}
for(const c of cases) {
  try { command(c); report.pass++ }
  catch(e) { report.fail++; if(report.errors.length<6) report.errors.push([c.line,c.type,String(e)]) }
}
report.complete=true;
