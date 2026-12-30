"""What the IDL files say, merged (partials, mixins, typedefs), plus what the hand-written Blood
files offer. No output here: see gen.py."""
import glob, os, re, sys
import webidl
from webidl import Type

NUM = {  # IDL name -> (Blood type, helper suffix)
    'byte': ('i8', 'i8'), 'octet': ('u8', 'u8'), 'short': ('i16', 'i16'), 'unsigned short': ('u16', 'u16'),
    'long': ('i32', 'i32'), 'unsigned long': ('u32', 'u32'), 'long long': ('i64', 'i64'), 'unsigned long long': ('u64', 'u64'),
    'float': ('f32', 'f32'), 'unrestricted float': ('f32', 'uf32'), 'double': ('f64', 'f64'), 'unrestricted double': ('f64', 'uf64'),
}
BUFFERS = {'ArrayBuffer', 'SharedArrayBuffer', 'DataView', 'Int8Array', 'Int16Array', 'Int32Array', 'Uint8Array', 'Uint16Array',
           'Uint32Array', 'Uint8ClampedArray', 'BigInt64Array', 'BigUint64Array', 'Float16Array', 'Float32Array', 'Float64Array'}
VIEWS = BUFFERS - {'ArrayBuffer', 'SharedArrayBuffer'}
BUILTIN_TYPEDEFS = {
    'ArrayBufferView': Type('buffer', 'ArrayBufferView'), 'BufferSource': Type('buffer', 'BufferSource'),
    'AllowSharedBufferSource': Type('buffer', 'BufferSource'),
    'WindowProxy': Type('name', 'Window'), 'DOMTimeStamp': Type('prim', 'unsigned long long'),
    'Function': Type('callback', 'Function'), 'VoidFunction': Type('callback', 'VoidFunction'),
}
HANDLERS = {'EventHandler', 'OnErrorEventHandler', 'OnBeforeUnloadEventHandler'}
KEYWORDS = set('''as break catch const continue defer else enum errdefer extern fail fails false fn for from if impl in is layer let linear
 loop match move mut namespace needs Option priv provide pub recur region requires return scope self service struct test trait true try type
 view where while with bundle fork race all and or not ensures ffi default dyn default async await static use yield do macro'''.split())


def snake(s):
    s = re.sub(r'([a-z0-9])([A-Z])', r'\1_\2', s)
    s = re.sub(r'([A-Z]+)([A-Z][a-z])', r'\1_\2', s)
    return s.replace('-', '_').lower()


def ident(s):
    return 'r#' + s if s in KEYWORDS else s


def camel(s):
    """An enum value as a variant name: "no-cors" is NoCors, "" is Empty, "2d" is N2d."""
    out = ''.join(p[:1].upper() + p[1:] for p in re.split(r'[^0-9A-Za-z]+', s) if p)
    if not out:
        return 'Empty'
    return 'N' + out if out[0].isdigit() else out


class HandFn:
    """A hand-written function: parameters as (mode, name, type), its result type and whether it fails."""
    def __init__(self, name, params, ret, fails, file, line):
        self.name, self.params, self.ret, self.fails, self.file, self.line = name, params, ret, fails, file, line


def split_top(s):
    out, depth, cur = [], 0, ''
    for i, c in enumerate(s):
        if c in '(<[{':
            depth += 1
        elif c in ')]}' or c == '>' and s[i - 1] != '-':
            depth -= 1
        if c == ',' and depth == 0:
            out.append(cur)
            cur = ''
        else:
            cur += c
    return [p.strip() for p in out + [cur] if p.strip()]


def norm(t):
    """Blood types compare without spaces, `web.` and `std.`."""
    return re.sub(r'\b(web|std)\.', '', re.sub(r'\s+', '', t).replace('view', 'view ')).strip()


FN = re.compile(r'^(?:@\w+(?:\([^)]*\))?\s+)*(?:pub )?fn ([A-Za-z_][\w.]*)\s*(?:<[^(]*>)?\(', re.M)


def scan_hand(paths):
    fns, structs, idents = {}, {}, set()
    for p in paths:
        src = open(p).read()
        code = re.sub(r'//[^\n]*', lambda m: ' ' * len(m.group()), src)
        ns = re.search(r'^namespace ([\w.]+)', code, re.M)
        if not ns:
            continue
        ns = ns.group(1)
        # A variant like net.Event.CookieList isn't the WebIDL typedef CookieList.
        idents.update(re.findall(r'(?<![.\w])[A-Z]\w*|(?<=web\.)[A-Z]\w*', code))
        for m in re.finditer(r'^(?:pub )?(?:linear )?(?:struct|enum) (\w+)', code, re.M):
            structs[(ns, m.group(1))] = (os.path.basename(p), src.count('\n', 0, m.start()) + 1)
        for m in FN.finditer(code):
            depth, i = 1, m.end()
            while depth and i < len(code):
                depth += (code[i] == '(') - (code[i] == ')')
                i += 1
            params = []
            for part in split_top(code[m.end():i - 1]):
                name, _, ty = part.partition(':')
                mode, name = ([''] + name.split())[-2:]
                params.append((mode, name, norm(ty)))
            tail = code[i:i + 300]
            r = re.match(r'\s*->\s*(.*?)\s*(?:\bfrom\b|\bneeds\b|\bfails\b|\{|$)', tail, re.S)
            fails = re.match(r'\s*(?:->\s*[^{]*?)?\s*fails\b', tail, re.S) is not None
            fns[(ns, m.group(1))] = HandFn(m.group(1), params, norm(r.group(1)) if r else '()', fails, os.path.basename(p), src.count('\n', 0, m.start()) + 1)
    return fns, structs, idents


class Model:
    def __init__(self, idl_dir):
        self.ifaces, self.mixins, self.dicts, self.enums, self.typedefs = {}, {}, {}, {}, dict(BUILTIN_TYPEDEFS)
        self.callbacks, self.cb_ifaces, self.namespaces, self.includes = {}, {}, {}, []
        self.errors, self.areas = [], []
        partials = []
        for p in sorted(glob.glob(os.path.join(idl_dir, '*.idl'))):
            area = os.path.basename(p)[:-4]
            self.areas.append(area)
            for d in webidl.parse(open(p).read(), os.path.basename(p)):
                d.area = area
                for m in getattr(d, 'members', []):
                    m.area, m.owner = area, d.name
                    if m.kind in ('attr', 'const', 'op') and 'Exposed' in d.ext and d.partial:
                        m.ext.setdefault('Exposed', d.ext['Exposed'])
                    # Said of a partial or a mixin, it is about what that adds, never about the interface it adds to.
                    if m.kind in ('attr', 'op') and 'SecureContext' in d.ext and (d.partial or d.kind == 'mixin'):
                        m.ext.setdefault('SecureContext', True)
                if d.kind == 'includes':
                    self.includes.append(d)
                elif getattr(d, 'partial', False):
                    partials.append(d)
                else:
                    table = {'interface': self.ifaces, 'mixin': self.mixins, 'dictionary': self.dicts, 'enum': self.enums, 'typedef': self.typedefs,
                             'callback': self.callbacks, 'callback_interface': self.cb_ifaces, 'namespace': self.namespaces}[d.kind]
                    if d.name in table:
                        self.errors.append('%s: %s is defined twice' % (d.file, d.name))
                    table[d.name] = d.type if d.kind == 'typedef' else d
        for d in partials:
            table = {'interface': self.ifaces, 'mixin': self.mixins, 'dictionary': self.dicts, 'namespace': self.namespaces}[d.kind]
            if d.name in table:
                table[d.name].members += d.members
                for k, v in d.ext.items():
                    if k != 'SecureContext':
                        table[d.name].ext.setdefault(k, v)
        for d in self.includes:
            if d.name in self.ifaces and d.mixin in self.mixins:
                self.ifaces[d.name].members += [webidl.Member(**{**m.__dict__, 'mixin': d.mixin}) for m in self.mixins[d.mixin].members]
        for i in list(self.ifaces.values()):
            if i.parent and i.parent not in self.ifaces:
                self.errors.append('%s: %s inherits from the unknown %s' % (i.file, i.name, i.parent))
                i.parent = None
        for table in (self.ifaces, self.dicts):
            for d in table.values():
                seen = set()
                a = d
                while a and a.parent:
                    if a.name in seen or a.parent not in table:
                        self.errors.append('%s: invalid inheritance: %s : %s' % (a.file, a.name, a.parent))
                        a.parent = None
                        break
                    seen.add(a.name)
                    a = table[a.parent]
        self.number()

    def number(self):
        """Classes in preorder, so "is a Node" is one range check."""
        kids = {}
        for i in self.ifaces.values():
            kids.setdefault(i.parent, []).append(i)
        self.order = []

        def walk(i):
            i.cls = len(self.order) + 1
            self.order.append(i)
            for k in sorted(kids.get(i.name, []), key=lambda k: k.name):
                walk(k)
            i.last = len(self.order)
        for r in sorted(kids.get(None, []), key=lambda k: k.name):
            walk(r)

    def ancestors(self, i):
        while i:
            yield i
            i = self.ifaces.get(i.parent)

    def is_node(self, name):
        return any(a.name == 'Node' for a in self.ancestors(self.ifaces.get(name)))

    # -- types ---------------------------------------------------------------------------------
    def resolve(self, t):
        """Typedefs replaced, nested unions flattened, names classified. The union's own name is kept."""
        t0 = t
        if t.kind == 'name':
            if t.name in self.typedefs:
                r = self.resolve(self.typedefs[t.name])
                n = r.with_(nullable=r.nullable or t.nullable)
                n.ext.update(t.ext)
                if n.kind == 'union':
                    n.name = t.name
                return n
            for table, kind in ((self.ifaces, 'iface'), (self.dicts, 'dict'), (self.enums, 'enum'), (self.callbacks, 'callback'), (self.cb_ifaces, 'cb_iface')):
                if t.name in table:
                    return t.with_(kind=kind)
            if t.name in BUFFERS:
                return t.with_(kind='buffer')
            if t.name in HANDLERS:
                return t.with_(kind='callback')
            return t.with_(kind='unknown')
        if t.args:
            args = [self.resolve(a) for a in t.args]
            nullable = t.nullable
            if t.kind == 'union':
                flat = []
                for a in args:
                    nullable = nullable or a.nullable
                    for b in a.args if a.kind == 'union' else [a]:
                        if b.kind == 'prim' and b.name == 'undefined':
                            nullable = True
                        elif not any(repr(b.with_(nullable=False)) == repr(c) for c in flat):
                            flat.append(b.with_(nullable=False))
                args = flat
                if len(args) == 1:
                    return args[0].with_(nullable=nullable)
            t = t.with_(args=args, nullable=nullable)
        assert t is not None, t0
        return t

    def unknowns(self, t):
        t = self.resolve(t)
        return [t.name] if t.kind == 'unknown' else [u for a in t.args for u in self.unknowns(a)]

    def type_name(self, t):
        """The name of a type inside a union's or a helper's name."""
        if t.kind == 'union':
            return t.name or 'Or'.join(self.type_name(a) for a in t.args)
        if t.kind in ('seq', 'record', 'promise'):
            return ''.join(self.type_name(a) for a in t.args[-1:]) + {'seq': 'List', 'record': 'Record', 'promise': 'Promise'}[t.kind]
        base = {'DOMString': 'Text', 'USVString': 'Usv', 'ByteString': 'Bytes', 'CSSOMString': 'Text'}.get(t.name, camel(t.name))
        return base + ('OrNull' if t.nullable else '')
