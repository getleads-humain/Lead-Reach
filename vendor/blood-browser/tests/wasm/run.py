#!/usr/bin/env python3
"""Offline conformance tooling. Never loads modules over the network at run time."""
from pathlib import Path
import argparse, concurrent.futures, json, os, re, subprocess, tempfile, collections
ROOT=Path(__file__).resolve().parents[2]
BIN=ROOT/'out/wasmprobe'
OUT=ROOT/'out/wasm'
SPEC=ROOT/'third_party/checkouts/wasm'
WPT=SPEC.with_name('wasm-wpt')
PIN='8e2554a5363cfc97c12b99604cde12bd04c4e11c'
WPIN='38815ba225aac5315b7a87d3f9e300f48053e2e7'

def checkout(path, repo, commit):
    if not path.exists():
        path.mkdir(parents=True)
        def git(*args):
            subprocess.run(['git',*args],cwd=path,check=True,timeout=240)
        git('init','-q')
        git('remote','add','origin',f'https://github.com/{repo}.git')
        if path==WPT:
            git('sparse-checkout','init','--cone')
            git('sparse-checkout','set','wasm','resources')
        git('fetch','--depth=1','--filter=blob:none','origin',commit)
        git('checkout','-q','FETCH_HEAD')
    rev=subprocess.check_output(['git','rev-parse','HEAD'],cwd=path,text=True).strip()
    if rev!=commit: raise RuntimeError(f'{path} must be pinned at {commit}')

def run(tmp, paths):
    manifest=tmp/'manifest'
    manifest.write_text(''.join(f'{p}\n' for p in paths))
    try:
        job=subprocess.run([BIN,manifest],cwd=ROOT,capture_output=True,timeout=22)
        if job.returncode:
            return dict(process=job.returncode,error=job.stderr.decode(errors='replace')[:600])
        data=json.loads(job.stdout)
        if isinstance(data,dict): return data
        return dict(error=str(data)[:500])
    except subprocess.TimeoutExpired: return dict(timeout=True)
    except ValueError: return dict(error='invalid shell result '+repr(job.stdout[:200]))

def script(tmp,key,src):
    p=tmp/(key+'.js')
    p.write_text(src)
    return p

def wpt(p,tmp):
    paths=[script(tmp,'env','globalThis.self=globalThis;globalThis.console={log(){},warn(){},error(){}};'),
        WPT/'resources/testharness.js',script(tmp,'report',"""
        globalThis.__report={pass:0,fail:0,errors:[],complete:false};
        add_result_callback(t=>{
          if(t.status===0)__report.pass++;
          else { __report.fail++; if(__report.errors.length<5)__report.errors.push([t.name,t.message]) }
        });
        add_completion_callback((tests,status)=>{__report.complete=true; __report.status=status.status;});
        """)]
    if p.name.endswith('.wast.js'):
        # Our process limits are uncatchable. The upstream harness deliberately
        # recurses to discover the local stack-overflow error constructor.
        # Substitute the constructor (not an assertion) for this second pass.
        harness=(p.parent/'harness/async_index.js').read_text()
        if not os.getenv('WPT_RAW'):
            begin=harness.index('let StackOverflow;')
            end=harness.index('function assert_exhaustion',begin)
            harness=harness[:begin]+'let StackOverflow=RangeError;\n'+harness[end:]
        paths += [script(tmp,'start','setup({explicit_done:true})'),script(tmp,'core',harness),p,
                  script(tmp,'end','chain.then(()=>done(),e=>{__report.chain=String(e);done()})')]
    else:
        if p.parent.name in ("webapi","serialization"): paths.append("@bindings")
        for rel in re.findall(r'//\s*META:\s*script=([^\s]+)',p.read_text()):
            dep=WPT/rel[1:] if rel.startswith('/') else p.parent/rel
            if not dep.is_file() or not dep.resolve().is_relative_to(WPT):
                return dict(error='missing support script '+rel)
            paths.append(dep)
        paths.append(p)
    return run(tmp,paths)

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('suite',choices=['wpt','spec'])
    parser.add_argument('--match',default='.')
    parser.add_argument('--jobs',type=int,default=4)
    args=parser.parse_args()
    OUT.mkdir(exist_ok=True,parents=True)
    if args.suite=='wpt':
        checkout(WPT,'web-platform-tests/wpt',WPIN)
        root=WPT/'wasm'
        files=list(root.rglob('*.any.js'))+list((root/'core/js').glob('*.wast.js'))
        fn=wpt
    else:
        checkout(SPEC,'WebAssembly/testsuite',PIN)
        root=SPEC
        files=list(root.rglob('*.wast'))
        fn=spec
    def one(p):
        key=str(p.relative_to(root))
        with tempfile.TemporaryDirectory() as d:
            result=fn(p,Path(d))
            result['group']=group(key) if args.suite=='spec' else key.split('/')[0]
            return key,result
    with concurrent.futures.ThreadPoolExecutor(args.jobs) as pool:
        results=dict(pool.map(one,sorted(p for p in files if re.search(args.match,str(p.relative_to(root))))))
    (OUT/(args.suite+'.json')).write_text(json.dumps(results,indent=2))
    for k in sorted({v['group'] for v in results.values()}):
        items=[v for v in results.values() if v['group']==k]
        ok=sum(v.get('pass',0) for v in items)
        bad=sum(v.get('fail',0) for v in items)
        print(k,ok,'/',ok+bad,'complete files',sum(v.get('complete',False) and v.get('status',0)==0 for v in items),'/',len(items), 'aborts',sum('process' in v for v in items))
def group(name):
    if name.startswith('proposals/'): return name.split('/')[1]
    if 'relaxed' in name: return 'relaxed-simd'
    if name.startswith('legacy/'): return 'legacy-eh'
    if 'simd' in name: return 'simd'
    if '64' in name and not re.search(r'(^|/)[if]64',name): return 'memory64'
    if name.startswith(('return_call','tail_call')): return 'tail-call'
    if name.startswith(('throw','try','tag','exn')): return 'exceptions'
    if re.search(r'^(array|struct|type[-_]|br_on|cast|ref_(cast|test|as|eq|i31)|i31|call_ref|gc)',name): return 'gc/typed-ref'
    if re.search('^(table|ref_|elem|extern)',name): return 'reference-types'
    if re.search('^(bulk|memory_(init|fill|copy)|data_drop)',name): return 'bulk-memory'
    if 'multi' in name: return 'multi-memory'
    return 'other core'

# Adapt vector parameters/results to pairs of signed i64, floating values
# to their bit patterns. The tested implementation, not a second VM,
# executes the imported function. One adapter per signature.
def adapter(tmp,key,num):
    args,results=key
    def flat(types):
        return ' '.join({'v128':'i64 i64','f64':'i64','f32':'i32'}.get(t,t) for t in types)
    text=f'(module (import "m" "f" (func $f (param {" ".join(args)}) (result {" ".join(results)})))'
    text+=f'(func (export "f") (param {flat(args)}) (result {flat(results)})'
    j=sum(2 if t=='v128' else 1 for t in args)
    text+=''.join(f' (local {t})' for t in results)
    k=0
    for t in args:
        text+=f' local.get {k}'
        if t=='v128':
            text+=f' i64x2.splat local.get {k+1} i64x2.replace_lane 1'
            k+=1
        if t in ('f32','f64'): text+=f' {t}.reinterpret_i{t[1:]}'
        k+=1
    text+=' call $f'
    for i in reversed(range(len(results))): text+=f' local.set {j+i}'
    for i,t in enumerate(results):
        text+=f' local.get {j+i}'
        if t=='v128': text+=f' i64x2.extract_lane 0 local.get {j+i} i64x2.extract_lane 1'
        if t in ('f32','f64'): text+=f' i{t[1:]}.reinterpret_{t}'
    path=tmp/f'adapt{num}.wasm'
    subprocess.run(['wat2wasm','-','-o',path],input=text+'))',text=True,capture_output=True,check=True,timeout=10)
    return path

def spec(p,tmp):
    converted=tmp/'cases.json'
    try:
        job=subprocess.run(['wast2json','--enable-all',p,'-o',converted],capture_output=True,timeout=30)
        if job.returncode:
            job=subprocess.run(['wasm-tools','json-from-wast',p,'-o',converted],cwd=tmp,capture_output=True,timeout=30)
        if job.returncode: return dict(converter=job.stderr.decode(errors='replace')[:300])
        commands=json.loads(converted.read_bytes())
        bins=[]
        cache={}
        filtered=0
        cases=[]
        for c in commands['commands']:
            if c.get('module_type')=='text':
                filtered+=1
                continue
            if 'filename' in c:
                c['bin']=len(bins)
                bins.append(tmp/c['filename'])
            action=c.get('action',{})
            if c.get('expected') and c['expected'][0]['type']=='either':
                c['either']=c.pop('expected')[0]['values']
            if 'either' in c: c['expected']=c['either'][:1]
            if action.get('type')=='invoke' and 'expected' in c:
                key=(tuple(a['type'] for a in action['args']),tuple(e['type'] for e in c.get('expected',[])))
                if set(key[0]+key[1]) & {'f32','f64','v128'}:
                    if key not in cache:
                        cache[key]=len(bins)
                        bins.append(adapter(tmp,key,len(bins)))
                    c['adapter']=cache[key]
            cases.append(c)
        data='globalThis.cases=JSON.parse('+json.dumps(json.dumps(cases,separators=(',',':')))+');'
        result=run(tmp,bins+[script(tmp,'input',data),ROOT/'tests/wasm/spec.js'])
        result.update(filteredText=filtered,commands=len(cases))
        return result
    except (KeyError,TypeError,ValueError,subprocess.SubprocessError,OSError) as exc: return dict(converter=str(exc)[:300])
if __name__=="__main__": main()
