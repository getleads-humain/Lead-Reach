"""Scripts for the fuzzer: calls into everything surface.json lists, and whole
programs from a statement grammar. One statement a line, so the reducer can
drop whole statements."""
import functools
import json

from surface import BODY, FILE

# Things called back into: they change the tree, free memory, throw, and re-enter.
SETUP = '''
var V=[],T=0,L=[],D=0;
var $=s=>document.querySelector(s);
function junk(){for(let i=0;i<4000;i++)({a:[i],b:"x"+i})}
function evil(){if(T++>40||D>4)return 1;D++;try{switch(T%9){
case 0:junk();break;case 1:$("main").innerHTML="<p>z";break;case 2:document.body.appendChild($("main"));break;
case 3:V.length&&(V[T%V.length].length=0);break;case 4:document.body.offsetWidth;break;
case 5:for(const v of V){try{v instanceof ArrayBuffer?v.transfer():v.buffer&&v.buffer.transfer()}catch(e){}}break;
case 6:throw 7;case 7:$("p").remove();break;case 8:L[T%L.length]&&L[T%L.length]()}}finally{D--}return T}
var S={valueOf(){return evil(),3},toString(){return evil(),"1"},get length(){return evil(),5},get x(){return evil()},then:null,
handleEvent(){evil()},next(){return {done:evil()>9,value:S}},[Symbol.iterator](){return this}};
'''
PLAIN = '''0 1 -1 -0 .5 3 255 65536 2147483647 -2147483649 4294967296 9007199254740992 1e21 1e308 NaN Infinity
0n 1n -9223372036854775809n null undefined true false "" "a" "京🐝" "\\ud800" "\\0" "x".repeat(70000) "auto" "none" "1px" "-1"
"beforebegin" "text/html" "constructor" "__proto__" "length" "a,b" "<b>x</b>" "<svg><path>" "p:has(>b)" "https://a.b/" "//p[1]"
"2024-02-30" "utf-8" "gzip" "bytes" "arraybuffer" "2d" "rgb(1,2,3)" "scale(2)" "UTC" "en" "yyyy" [] [1,2,3] [,1] [[1,2],[3]] {}
{length:4294967295} {length:3,0:S} {bubbles:true} {once:true,capture:true} {type:"bytes"} {start:0,end:2}
{maximumFractionDigits:100} {year:2024,month:2,day:30} {years:4294967295} {smallestUnit:"day"} {mode:"open"}
{childList:true,subtree:true,attributes:true} {value:S} {headers:[["a","b"]],method:"POST",body:"x"}
()=>{} evil junk ()=>S x=>x (a,b)=>a-b S S S Symbol() Symbol.iterator /a|(b)/g document window globalThis document.body
$("main") $("p") $("p").firstChild $("canvas") $("#s") document.createElement("b") document.createTextNode("y")
document.createDocumentFragment() Promise.resolve(S) getSelection() Object.create(null) Object.freeze([1])'''.split()
SPACED = '''{get x(){return evil()},configurable:true}
(a,b)=>{evil();return b<a?-1:1}
()=>{throw evil()}
async()=>evil()
function(){return this}
function*(){yield* [evil(),2]}
class{constructor(){evil()}}
new Proxy({},{get(t,k){evil();return t[k]}})
new Proxy([1,2],{})
new Proxy(function(){},{})
new Date(NaN)
new Error(1)
new Uint8Array(9)
new Float32Array(2)
new ArrayBuffer(9)
new ArrayBuffer(8,{maxByteLength:32})
new DataView(new ArrayBuffer(4))
new Map([[S,1]])
new Set([1,S])
new Event("click")
new Blob(["a"])
new AbortController().signal
new ReadableStream()
new MessageChannel().port1'''.splitlines()
VALUES = PLAIN + SPACED


@functools.cache
def surface():
    data = json.loads(FILE.read_text())
    skip = {'close', 'print'}
    return {src: [m for level in levels for m in data['on'][level] if m[0] not in skip]
            for src, levels in data['by'].items()}


def member(name):
    if name.startswith('@@'):
        return '['+name[2:]+']' if name.startswith('@@Symbol.') else '["'+name[2:]+'"]'
    return '['+json.dumps(name)+']'


def value(r, made):
    if made and r.randrange(3) == 0:
        return f'V[{r.randrange(made)}]'
    return r.choice(VALUES)


def api(r):
    """(body, script): members called on several live objects, in try blocks."""
    known = surface()
    receivers = list(known)
    out, kinds = [], []
    for _ in range(r.randint(1, 4)):
        src = r.choice(receivers)
        kinds.append(src)
        make = '('+src+')' if not src.startswith('function') and not src.startswith('async') else src.replace('(){', 'q(){', 1)
        if src.startswith(('function', 'async')):
            make = '('+src[:-2]+')()'
        out.append(f'try{{V.push({make})}}catch(e){{V.push(S)}}')
    for _ in range(r.randint(1, 14)):
        at = r.randrange(len(kinds))
        members = known.get(kinds[at]) or [['toString', 0]]
        name, arity = r.choice(members)
        spot = f'V[{at}]{member(name)}'
        args = ','.join(value(r, len(kinds)) for _ in range(max(0, arity) + r.choice([0, 0, 0, 1, 2])))
        roll = r.randrange(24)
        if arity < 0:
            code = spot + '=' + value(r, len(kinds)) if arity == -1 and roll < 16 else 'x=' + spot
        elif roll == 0:
            code = f'new V[{at}]{member(name)}({args})'
        elif roll == 1:
            code = f'V[{at}]{member(name)}.call({value(r, len(kinds))}{"," if args else ""}{args})'
        elif roll == 2:
            code = f'L.push(()=>V[{at}]{member(name)}({args}))'
        else:
            code = f'x={spot}({args})'
        if roll in (3, 4) and arity >= 0:
            code += ';V.push(x)'
        elif roll in (5, 6) and arity >= 0:
            code = f'for(let i of {spot}({args})){{if(T++>60)break;evil()}}'
        elif roll == 7:
            code += ';x&&x.then&&x.then(evil,evil)'
        elif roll == 8:
            code = f'try{{V[{at}](...[{args}])}}catch(e){{new V[{at}]({args})}}'
        out.append('try{' + code + '}catch(e){}')
        if r.randrange(9) == 0:
            out.append(r.choice(['junk()', 'try{evil()}catch(e){}', 'document.body.offsetHeight',
                                 'setTimeout(()=>evil(),0)', 'queueMicrotask(evil)', 'requestAnimationFrame(evil)']))
    return BODY, SETUP + 'var x;\n' + '\n'.join(out)


class Program:
    """Mostly valid JavaScript with a few variables that are always bound."""
    def __init__(self, r):
        self.r = r
        self.budget = r.randint(10, 90)

    def name(self):
        return self.r.choice('abcdfg')

    def expr(self, d):
        r = self.r
        self.budget -= 1
        if d <= 0 or self.budget < 0:
            return r.choice([self.name(), self.name(), r.choice(['1', '0', '-1', '.1', '2**31', '1n', 'null', '"s"', '"京"', 'S',
                                                               'undefined', 'NaN', '[]', '{}'.join('()'), '/a/g', '`t`', 'this'])])
        e = lambda: self.expr(d-1)
        n = self.name
        return r.choice([
            lambda: f'({e()}{r.choice("+ - * / % ** | & ^ << >> >>> < <= == === != instanceof in".split() + ["&&", "||"]).join("  ")}{e()})',
            lambda: f'({e()} ?? {e()})',
            lambda: f'({e()}?{e()}:{e()})',
            lambda: f'({n()}{r.choice(["=", "+=", "??=", "||=", "&&=", "**=", ">>>="])}{e()})',
            lambda: f'({n()}{r.choice(["++", "--"])})',
            lambda: f'({r.choice(["typeof ", "void ", "!", "~", "-", "+", "delete "])}{e()}{r.choice(["", ".x", "[0]"])})',
            lambda: f'[{e()},...{r.choice(["[1,2]", "S", n(), "new Set([1])"])},{e()},,]',
            lambda: '({x:' + e() + ',[' + e() + ']:' + e() + ',...' + n() + ',get y(){' + self.block(d-1) + '},m(){return super.x},async*g(){yield ' + e() + '}})',
            lambda: f'(({self.pattern(1)}={r.choice(["[1,2]", "{}", "S"])},...z)=>{e()})({e()})',
            lambda: '(function ' + r.choice(['', 'q']) + '(' + n() + '){' + self.block(d-1) + '})' + r.choice(['', f'({e()})', f'.call({e()},{e()})', f'.apply({e()},[{e()}])']),
            lambda: '[...function*(){' + self.block(d-1, gen=True) + '}()]',
            lambda: '(async()=>{' + self.block(d-1, wait=True) + '})()',
            lambda: 'new ' + self.klass(d-1) + f'({e()})',
            lambda: f'{n()}?.x?.[{e()}]?.({e()})',
            lambda: f'({e()}).{r.choice(["x", "length", "constructor", "map?.(x=>x)", "toString()", "slice?.(1)", "sort?.(()=>evil())", "at?.(0)"])}',
            lambda: f'[{e()},{e()}].{r.choice(["map", "filter", "flatMap", "reduce", "sort", "find", "some", "forEach"])}(({n()},i)=>{e()})',
            lambda: f'String({e()}).{r.choice(["replace(/./g,", "split(", "padEnd(9,", "concat(", "localeCompare(", "matchAll(", "at("])}{e()})',
            lambda: f'(v=>v`a${{{e()}}}b`)((t,...u)=>[t.raw,u])',
            lambda: f'new Proxy({r.choice(["{}", "[]", "function(){}", n()])},{{{r.choice(["get", "has", "set", "ownKeys", "deleteProperty", "getPrototypeOf", "defineProperty", "apply", "construct"])}(){{return {e()}}}}})',
            lambda: f'Reflect.{r.choice(["ownKeys", "getPrototypeOf", "apply", "construct", "set", "get", "defineProperty"])}({e()},{e()},{e()})',
            lambda: f'eval({json.dumps(self.stmt(d-1))})',
            lambda: f'JSON.stringify({e()},{r.choice(["null", "(k,v)=>v", "S"])},{e()})',
            lambda: f'new {r.choice(["Uint8Array", "Float64Array", "Map", "Set", "Array", "BigInt64Array", "Date", "RegExp"])}({e()})',
            lambda: f'Object.{r.choice(["entries", "assign", "freeze", "fromEntries", "getOwnPropertyDescriptors", "setPrototypeOf", "defineProperties", "groupBy"])}({e()},{e()})',
            lambda: f'({e()},{e()})',
        ])()

    def pattern(self, d):
        r, n = self.r, self.name
        if d <= 0 or r.randrange(3) == 0:
            return n()
        # Distinct names: duplicates are an early error in parameters.
        a, b, c = r.sample('abcdfg', 3)
        return r.choice([f'[{a},,{b}=1,...{c}]', f'{{x:{a}=evil(),...{b}}}', f'{{length:{a},[S]:{b}}}', f'[[{a}]=[1],{{y:{b}}}={{}}]'])

    def klass(self, d):
        r = self.r
        base = r.choice(['', '', ' extends Object', ' extends Array', ' extends (class{constructor(){return S}})', ' extends Promise', ' extends HTMLElement', ' extends null'])
        body = [f'#p={self.expr(d)}', 'static #s=1', 'get #q(){return this.#p}', f'static{{{self.block(d)}}}',
                f'm(){{return this.#p}}', f'static [{self.expr(d-1)}](){{}}', 'has(o){return #p in o}',
                f'accessor(){{{self.block(d)}}}', f'async*#g(){{yield 1}}', f'x={self.expr(d)}']
        first = body[:1] if r.randrange(5) else []
        made = 'constructor(...a){' + ('super(...a);' if base else '') + self.block(d) + '}' if r.randrange(2) else ''
        return '(class' + base + '{' + ';'.join(first + ['']) + ';'.join(x if x.endswith('1') or '=' in x[:4] else x for x in r.sample(body[1:], r.randrange(4)) if '#p' not in x or first) + (';' + made if made else '') + '})'

    def block(self, d, **kw):
        return ';'.join(self.stmt(d, **kw) for _ in range(self.r.randint(1, 3)))

    def stmt(self, d, gen=False, wait=False):
        r, e, n = self.r, lambda: self.expr(d-1), self.name
        b = lambda: '{' + self.block(d-1, gen=gen, wait=wait) + '}'
        if d <= 0 or self.budget < 0:
            return r.choice(['evil()', n()+'=1', ';', '$("p")?.remove()'])
        extra = []
        if gen:
            extra = [lambda: f'{n()}=yield {e()}', lambda: f'yield*[{e()}]', lambda: f'try{{yield {e()}}}finally{b()}'] * 3
        if wait:
            extra = [lambda: f'{n()}=await {e()}', lambda: f'for await(const q of [{e()}]){b()}', lambda: f'await using q=null'] * 3
        return r.choice(extra + [
            lambda: e(), lambda: e(),
            lambda: f'{r.choice(["let", "const"])} {self.pattern(2)}={e()}'.join(['{', ';' + e() + '}']),
            lambda: f'var {self.pattern(1)}={e()}',
            lambda: f'if({e()}){b()}else{b()}',
            lambda: f'for(let i=0;i<{r.choice([3, 3, 9, 300])};i++){b()}',
            lambda: f'for({r.choice(["let", "const", "var"])} {self.pattern(1)} of {r.choice(["[1,2]", "S", "new Map([[1,S]])", e()])}){b()}',
            lambda: f'for(let k in {e()}){b()}',
            lambda: f'o:for(;;){{if(T++>50)break o;{self.block(d-1)};if({e()})continue o;break}}',
            lambda: f'for(let i=0;i<9&&T++<200;i++){{{self.block(d-1)}}}',
            lambda: f'switch({e()}){{case {e()}:{e()};default:{e()};case 1:break}}',
            lambda: f'try{b()}catch{r.choice(["", "(" + self.pattern(1) + ")"])}{b()}finally{b()}',
            lambda: f'with({e()}){b()}',
            lambda: f'function {n()}({n()}){b()}',
            lambda: f'{n()}={self.klass(d-1)}',
            lambda: f'throw {e()}',
            lambda: f'setTimeout(()=>{b()},0)',
            lambda: f'Promise.{r.choice(["all", "race", "any", "allSettled"])}([{e()},{e()}]).then(()=>{b()},evil)',
            lambda: f'[{n()},{n()}]=[{e()},{e()}]',
            lambda: '{using q={[Symbol.dispose](){evil()}};' + e() + '}',
        ])()


def program(r):
    p = Program(r)
    lines = ['var a=1,b=[1,2,3],c={x:1,y:[2]},d="str",f=()=>S,g=2n;']
    for _ in range(r.randint(1, 8)):
        s = p.stmt(4)
        lines.append('try{' + s + '}catch(e){}' if r.randrange(4) else 'try{(0,eval)(' + json.dumps(s) + ')}catch(e){}')
    # A syntax error in one line must not hide the others: each is its own script.
    return BODY, [SETUP] + lines
