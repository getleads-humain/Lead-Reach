"""A parser for WebIDL (https://webidl.spec.whatwg.org/), as far as the web platform uses it.

`parse(text, file)` answers a list of definitions. Everything is a plain object with the fields
the generator reads; nothing here knows about Blood."""
import re

TOKEN = re.compile(r'''\s*(?://[^\n]*\n|/\*.*?\*/|\s)*(?:
    (?P<num>-?(?:0[Xx][0-9A-Fa-f]+|(?:[0-9]+\.[0-9]*|\.[0-9]+|[0-9]+)(?:[Ee][+-]?[0-9]+)?|Infinity\b))
  | (?P<id>[_-]?[A-Za-z][0-9A-Za-z_-]*)
  | (?P<str>"[^"]*")
  | (?P<op>\.\.\.|[^\s0-9A-Za-z_/]|/(?![/*]))
  )''', re.X | re.S)


class IdlError(Exception):
    pass


class Node:
    def __init__(self, **kw):
        self.__dict__.update(kw)

    def __repr__(self):
        return '%s(%s)' % (self.__class__.__name__, ', '.join('%s=%r' % i for i in self.__dict__.items()))


class Type(Node):
    """kind: prim | name | union | seq | record | promise. `ext` holds type attributes (Clamp, ...)."""
    def __init__(self, kind, name='', args=(), nullable=False, ext=None):
        self.kind, self.name, self.args, self.nullable, self.ext = kind, name, list(args), nullable, ext or {}

    def with_(self, **kw):
        t = Type(self.kind, self.name, self.args, self.nullable, dict(self.ext))
        t.__dict__.update(kw)
        return t


class Arg(Node):
    pass


class Member(Node):
    """kind: attr | op | const | ctor | iterable | async_iterable | maplike | setlike | stringifier | field"""


class Def(Node):
    """kind: interface | mixin | callback_interface | namespace | dictionary | enum | typedef | callback | includes"""


INTS = {'byte', 'octet', 'short', 'long', 'bigint', 'float', 'double', 'boolean', 'undefined', 'any', 'object', 'symbol'}
STRINGS = {'DOMString', 'ByteString', 'USVString', 'CSSOMString'}
SEQS = {'sequence', 'FrozenArray', 'ObservableArray', 'async_sequence'}


class Parser:
    def __init__(self, text, file):
        self.file, self.text, self.toks, self.at = file, text + '\n', [], 0
        pos = 0
        while True:
            m = TOKEN.match(self.text, pos)
            if not m:
                if re.fullmatch(r'(?:\s|//[^\n]*\n|/\*.*?\*/)*', self.text[pos:], re.S):
                    break
                raise IdlError('%s:%d: bad character' % (file, self.text.count('\n', 0, pos) + 1))
            self.toks.append((m.lastgroup, m.group(m.lastgroup), m.start(m.lastgroup)))
            pos = m.end()
        self.toks.append(('eof', '', len(self.text)))

    def fail(self, what):
        line = self.text.count('\n', 0, self.toks[self.at][2]) + 1
        raise IdlError('%s:%d: expected %s, found %r' % (self.file, line, what, self.toks[self.at][1]))

    def peek(self, n=0):
        return self.toks[min(self.at + n, len(self.toks) - 1)][1]

    def kind(self, n=0):
        return self.toks[min(self.at + n, len(self.toks) - 1)][0]

    def take(self, s):
        if self.peek() == s and self.kind() != 'str':
            self.at += 1
            return True
        return False

    def need(self, s):
        if not self.take(s):
            self.fail(repr(s))

    def ident(self):
        if self.kind() != 'id':
            self.fail('a name')
        self.at += 1
        s = self.toks[self.at - 1][1]
        return s[1:] if s[0] == '_' else s

    # -- extended attributes -------------------------------------------------------------------
    def ext(self):
        out = {}
        while self.take('['):
            while True:
                name = self.ident()
                val = True
                if self.take('='):
                    if self.take('('):
                        val = []
                        while not self.take(')'):
                            val.append(self.literal() if self.kind() != 'id' else self.ident())
                            self.take(',')
                    elif self.kind() == 'id':
                        val = self.ident()
                        if self.peek() == '(':
                            val = (val, self.args())
                    elif self.take('*'):
                        val = '*'
                    else:
                        val = self.literal()
                elif self.peek() == '(':
                    val = self.args()
                out.setdefault(name, val) if name != 'LegacyFactoryFunction' else out.setdefault(name, []).append(val)
                if not self.take(','):
                    break
            self.need(']')
        return out

    def literal(self):
        k, s, _ = self.toks[self.at]
        self.at += 1
        if k == 'str':
            return s
        if k == 'num':
            return s
        if s in ('true', 'false', 'null', 'NaN', 'Infinity', '-Infinity', 'undefined'):
            return s
        if s == '[':
            self.need(']')
            return '[]'
        if s == '{':
            self.need('}')
            return '{}'
        if s == '-' and self.peek() == 'Infinity':
            self.at += 1
            return '-Infinity'
        self.at -= 1
        self.fail('a value')

    # -- types ---------------------------------------------------------------------------------
    def type(self):
        ext = self.ext()
        t = self.type_inner()
        t.ext.update(ext)
        return t

    def type_inner(self):
        if self.take('('):
            args = [self.type()]
            while self.take('or'):
                args.append(self.type())
            self.need(')')
            t = Type('union', args=args)
        else:
            s = self.ident()
            if s in SEQS:
                self.need('<')
                t = Type('seq', s, [self.type()])
                if self.take(','):
                    self.type()
                self.need('>')
            elif s == 'record':
                self.need('<')
                a = self.type()
                self.need(',')
                t = Type('record', s, [a, self.type()])
                self.need('>')
            elif s == 'Promise':
                self.need('<')
                t = Type('promise', s, [self.type()])
                self.need('>')
            else:
                if s in ('unsigned', 'unrestricted'):
                    s += ' ' + self.ident()
                if s.endswith('long') and self.take('long'):
                    s += ' long'
                base = s.split()[-1]
                t = Type('prim' if base in INTS or s in STRINGS else 'name', s)
        if self.take('?'):
            t.nullable = True
        return t

    def args(self):
        self.need('(')
        out = []
        while not self.take(')'):
            ext = self.ext()
            opt = self.take('optional')
            t = self.type()
            t.ext.update({k: v for k, v in ext.items() if k in ('Clamp', 'EnforceRange', 'LegacyNullToEmptyString', 'AllowShared', 'AllowResizable', 'Trusted')})
            var = self.take('...')
            name = self.ident()
            default = self.literal() if self.take('=') else None
            out.append(Arg(name=name, type=t, optional=opt, variadic=var, default=default, ext=ext))
            if not self.take(','):
                self.need(')')
                break
        return out

    # -- members -------------------------------------------------------------------------------
    def members(self):
        self.need('{')
        out = []
        while not self.take('}'):
            ext = self.ext()
            line = self.text.count('\n', 0, self.toks[self.at][2]) + 1
            m = self.member(ext)
            m.ext, m.file, m.line = ext, self.file, line
            for k in ('LegacyNullToEmptyString', 'Clamp', 'EnforceRange'):
                if k in ext and getattr(m, 'type', None):
                    m.type.ext[k] = ext[k]
            out.append(m)
            self.need(';')
        return out

    def member(self, ext):
        if self.take('const'):
            t = self.type()
            name = self.ident()
            self.need('=')
            return Member(kind='const', name=name, type=t, value=self.literal())
        if self.peek() == 'constructor' and self.peek(1) == '(':
            self.at += 1
            return Member(kind='ctor', name='constructor', args=self.args())
        static = self.take('static')
        stringifier = self.take('stringifier')
        if stringifier and self.peek() == ';':
            return Member(kind='stringifier', name='toString')
        inherit = self.take('inherit')
        readonly = self.take('readonly')
        if self.peek() in ('attribute',) and self.peek(1) != '(' or self.peek() == 'attribute':
            self.at += 1
            t = self.type()
            return Member(kind='attr', name=self.ident(), type=t, readonly=readonly, static=static, stringifier=stringifier, inherit=inherit)
        for k in ('iterable', 'async_iterable', 'maplike', 'setlike'):
            if self.peek() == k and self.peek(1) == '<':
                self.at += 1
                self.need('<')
                ts = [self.type()]
                if self.take(','):
                    ts.append(self.type())
                self.need('>')
                return Member(kind=k, name=k, types=ts, readonly=readonly, args=self.args() if self.peek() == '(' else [])
        special = []
        while self.peek() in ('getter', 'setter', 'deleter', 'legacycaller') and self.kind() == 'id':
            special.append(self.ident())
        t = self.type()
        name = self.ident() if self.kind() == 'id' else ''
        return Member(kind='op', name=name, type=t, static=static, special=special, stringifier=stringifier, args=self.args())

    def dict_members(self):
        self.need('{')
        out = []
        while not self.take('}'):
            ext = self.ext()
            req = self.take('required')
            t = self.type()
            for k in ('Clamp', 'EnforceRange', 'LegacyNullToEmptyString', 'AllowShared'):
                if k in ext:
                    t.ext[k] = ext[k]
            name = self.ident()
            default = self.literal() if self.take('=') else None
            out.append(Member(kind='field', name=name, type=t, required=req, default=default, ext=ext))
            self.need(';')
        return out

    def definitions(self):
        out = []
        while self.kind() != 'eof':
            start = self.toks[self.at][2]
            ext = self.ext()
            d = self.definition()
            self.need(';')
            d.ext, d.file, d.src = ext, self.file, self.text[start:self.toks[self.at - 1][2] + 1]
            out.append(d)
        return out

    def definition(self):
        partial = self.take('partial')
        if self.take('callback'):
            if self.take('interface'):
                return Def(kind='callback_interface', name=self.ident(), partial=False, parent=None, members=self.members())
            name = self.ident() if self.peek() != 'constructor' else (self.ident(), self.ident())[1]
            self.need('=')
            t = self.type()
            return Def(kind='callback', name=name, type=t, args=self.args())
        if self.take('interface'):
            if self.take('mixin'):
                return Def(kind='mixin', name=self.ident(), partial=partial, parent=None, members=self.members())
            name = self.ident()
            parent = self.ident() if self.take(':') else None
            return Def(kind='interface', name=name, partial=partial, parent=parent, members=self.members())
        if self.take('namespace'):
            return Def(kind='namespace', name=self.ident(), partial=partial, parent=None, members=self.members())
        if self.take('dictionary'):
            name = self.ident()
            parent = self.ident() if self.take(':') else None
            return Def(kind='dictionary', name=name, partial=partial, parent=parent, members=self.dict_members())
        if self.take('enum'):
            name = self.ident()
            self.need('{')
            vals = []
            while not self.take('}'):
                vals.append(self.literal()[1:-1])
                self.take(',')
            return Def(kind='enum', name=name, values=vals)
        if self.take('typedef'):
            t = self.type()
            return Def(kind='typedef', name=self.ident(), type=t)
        name = self.ident()
        self.need('includes')
        return Def(kind='includes', name=name, mixin=self.ident())


def parse(text, file='<idl>'):
    return Parser(text, file).definitions()


if __name__ == '__main__':
    import sys
    for p in sys.argv[1:]:
        try:
            print(p, len(parse(open(p).read(), p)))
        except IdlError as e:
            print('ERROR', e)
