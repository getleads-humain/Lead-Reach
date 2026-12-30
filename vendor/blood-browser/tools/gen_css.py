#!/usr/bin/env python3
"""Writes pkg/css/tables*.blood from tools/css_props.py: property names and ids, keyword ids, value
grammars as flat nodes, shorthands, logical properties, named colours. Everything is a constant, so
the engine starts without building a table."""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import css_props as P

COLORS = """aliceblue f0f8ff antiquewhite faebd7 aqua 00ffff aquamarine 7fffd4 azure f0ffff beige f5f5dc bisque ffe4c4 black 000000
blanchedalmond ffebcd blue 0000ff blueviolet 8a2be2 brown a52a2a burlywood deb887 cadetblue 5f9ea0 chartreuse 7fff00 chocolate d2691e
coral ff7f50 cornflowerblue 6495ed cornsilk fff8dc crimson dc143c cyan 00ffff darkblue 00008b darkcyan 008b8b darkgoldenrod b8860b
darkgray a9a9a9 darkgreen 006400 darkgrey a9a9a9 darkkhaki bdb76b darkmagenta 8b008b darkolivegreen 556b2f darkorange ff8c00
darkorchid 9932cc darkred 8b0000 darksalmon e9967a darkseagreen 8fbc8f darkslateblue 483d8b darkslategray 2f4f4f darkslategrey 2f4f4f
darkturquoise 00ced1 darkviolet 9400d3 deeppink ff1493 deepskyblue 00bfff dimgray 696969 dimgrey 696969 dodgerblue 1e90ff firebrick b22222
floralwhite fffaf0 forestgreen 228b22 fuchsia ff00ff gainsboro dcdcdc ghostwhite f8f8ff gold ffd700 goldenrod daa520 gray 808080
green 008000 greenyellow adff2f grey 808080 honeydew f0fff0 hotpink ff69b4 indianred cd5c5c indigo 4b0082 ivory fffff0 khaki f0e68c
lavender e6e6fa lavenderblush fff0f5 lawngreen 7cfc00 lemonchiffon fffacd lightblue add8e6 lightcoral f08080 lightcyan e0ffff
lightgoldenrodyellow fafad2 lightgray d3d3d3 lightgreen 90ee90 lightgrey d3d3d3 lightpink ffb6c1 lightsalmon ffa07a lightseagreen 20b2aa
lightskyblue 87cefa lightslategray 778899 lightslategrey 778899 lightsteelblue b0c4de lightyellow ffffe0 lime 00ff00 limegreen 32cd32
linen faf0e6 magenta ff00ff maroon 800000 mediumaquamarine 66cdaa mediumblue 0000cd mediumorchid ba55d3 mediumpurple 9370db
mediumseagreen 3cb371 mediumslateblue 7b68ee mediumspringgreen 00fa9a mediumturquoise 48d1cc mediumvioletred c71585 midnightblue 191970
mintcream f5fffa mistyrose ffe4e1 moccasin ffe4b5 navajowhite ffdead navy 000080 oldlace fdf5e6 olive 808000 olivedrab 6b8e23
orange ffa500 orangered ff4500 orchid da70d6 palegoldenrod eee8aa palegreen 98fb98 paleturquoise afeeee palevioletred db7093
papayawhip ffefd5 peachpuff ffdab9 peru cd853f pink ffc0cb plum dda0dd powderblue b0e0e6 purple 800080 rebeccapurple 663399 red ff0000
rosybrown bc8f8f royalblue 4169e1 saddlebrown 8b4513 salmon fa8072 sandybrown f4a460 seagreen 2e8b57 seashell fff5ee sienna a0522d
silver c0c0c0 skyblue 87ceeb slateblue 6a5acd slategray 708090 slategrey 708090 snow fffafa springgreen 00ff7f steelblue 4682b4
tan d2b48c teal 008080 thistle d8bfd8 tomato ff6347 turquoise 40e0d0 violet ee82ee wheat f5deb3 white ffffff whitesmoke f5f5f5
yellow ffff00 yellowgreen 9acd32""".split()
# System colours as Chrome gives them on Linux: light, dark (rrggbbaa).
SYSTEM = """accentcolor 0075ffff 0075ffff accentcolortext ffffffff ffffffff activetext ff0000ff ff9e9eff activeborder 000000ff ffffffff
activecaption ffffffff 000000ff appworkspace ffffffff 000000ff background ffffffff 000000ff buttonborder 000000ff ffffffff
buttonface efefefff 6b6b6bff buttonhighlight efefefff 6b6b6bff buttonshadow efefefff 6b6b6bff buttontext 000000ff ffffffff
canvas ffffffff 121212ff canvastext 000000ff ffffffff captiontext 000000ff ffffffff field ffffffff 3b3b3bff fieldtext 000000ff ffffffff
graytext 808080ff 808080ff highlight 1e90ffcc 1e90ffcc highlighttext 000000ff ffffffff inactiveborder 000000ff ffffffff
inactivecaption ffffffff 000000ff inactivecaptiontext 808080ff 808080ff infobackground ffffffff 000000ff infotext 000000ff ffffffff
linktext 0000eeff 9e9effff mark ffff00ff ffff00ff marktext 000000ff 000000ff menu ffffffff 000000ff menutext 000000ff ffffffff
scrollbar ffffffff 000000ff selecteditem 1e90ffcc 1e90ffcc selecteditemtext 000000ff ffffffff threeddarkshadow 000000ff ffffffff
threedface efefefff 6b6b6bff threedhighlight 000000ff ffffffff threedlightshadow 000000ff ffffffff threedshadow 000000ff ffffffff
visitedtext 551a8bff d0adf0ff window ffffffff 000000ff windowframe 000000ff ffffffff windowtext 000000ff ffffffff
-webkit-link 0000eeff 9e9effff -webkit-activelink ff0000ff ff9e9eff -webkit-focus-ring-color 101010ff 101010ff""".split()
# Names the code itself needs, beyond those in grammars.
EXTRA = """-webkit-calc color-stop inherit initial unset revert revert-layer var env attr calc min max clamp round mod rem abs sign sin cos tan asin acos atan atan2
pow sqrt hypot log exp nearest up down to-zero progress calc-size anchor anchor-size sibling-index sibling-count pi e infinity -infinity nan
transparent currentcolor rgb rgba hsl hsla hwb lab lch oklab oklch color color-mix light-dark none in from shorter longer increasing decreasing hue
srgb srgb-linear display-p3 display-p3-linear a98-rgb prophoto-rgb rec2020 xyz xyz-d50 xyz-d65 r g b h s l w c a alpha x y z contrast-color device-cmyk
linear-gradient repeating-linear-gradient radial-gradient repeating-radial-gradient conic-gradient repeating-conic-gradient
-webkit-gradient -webkit-linear-gradient -webkit-repeating-linear-gradient -webkit-radial-gradient -webkit-repeating-radial-gradient
image-set -webkit-image-set cross-fade -webkit-cross-fade image element paint type to at circle ellipse closest-side closest-corner farthest-side farthest-corner
url src important serif sans-serif monospace cursive fantasy system-ui ui-serif ui-sans-serif ui-monospace ui-rounded emoji math fangsong
caption icon menu message-box small-caption status-bar -webkit-body blinkmacsystemfont -apple-system
span repeat auto-fill auto-fit subgrid masonry default and or not only all screen print speech layer supports selector font-tech font-format style
scroll-state width height inline-size block-size aspect-ratio orientation resolution hover any-hover pointer any-pointer prefers-color-scheme
prefers-reduced-motion prefers-contrast prefers-reduced-transparency prefers-reduced-data forced-colors inverted-colors color-gamut
dynamic-range video-dynamic-range monochrome color-index grid scan update overflow-block overflow-inline scripting display-mode device-width device-height
device-aspect-ratio -webkit-device-pixel-ratio -webkit-min-device-pixel-ratio -webkit-max-device-pixel-ratio -webkit-transform-3d portrait landscape
fine coarse no-preference reduce more less custom active enabled fullscreen standalone minimal-ui browser p3 rec2020 high standard interlace progressive fast slow scroll paged optional-paged
media import charset namespace keyframes -webkit-keyframes font-face container scope property page counter-style starting-style font-feature-values
font-palette-values view-transition position-try function document -moz-document viewport -ms-viewport
even odd n of is where matches -webkit-any has nth-child nth-last-child nth-of-type nth-last-of-type first-child last-child only-child
first-of-type last-of-type only-of-type root empty target lang dir defined host host-context slotted part link visited any-link hover focus
focus-within focus-visible active enabled disabled checked indeterminate default required optional valid invalid user-valid user-invalid in-range
out-of-range read-only read-write placeholder-shown autofill -webkit-autofill open closed modal popover-open fullscreen -webkit-full-screen
picture-in-picture playing paused muted seeking buffering stalled volume-locked target-within local-link scope state current past future
-internal-is-html -internal-quirk xr-overlay active-view-transition active-view-transition-type
before after marker first-line first-letter placeholder selection backdrop file-selector-button cue grammar-error spelling-error target-text highlight
-webkit-input-placeholder -webkit-file-upload-button details-content picker picker-icon checkmark scroll-button scroll-marker scroll-marker-group column
view-transition-group view-transition-image-pair view-transition-old view-transition-new search-text
ltr rtl i s inset outset hidden inline inline-block fill add square text break-spaces nowrap pre pre-wrap pre-line legacy -webkit-text
closest-side sign syntax inherits initial-value blink both jump-start start end first last infinite skewx ray legacy
""".split()

ops = re.compile(r"\s*(<[a-z0-9]+>|[a-z0-9-]+\(|\|\||&&|\{\d+(?:,\d*)?\}|[a-z0-9-]*[a-z0-9][a-z0-9-]*|[\[\]|?*+#,/()])")
TYPES = ["len", "len0", "lp", "lp0", "num", "num0", "int", "int0", "int1", "pct", "pct0", "np", "np0", "angle", "angle0", "time", "time0",
         "color", "image", "url", "str", "ident", "dashed", "pos", "pos2", "family", "ratio", "any", "numw", "lpn", "lpn0", "flex", "gline", "tracks", "res", "num01"]

kws, kwix = [], {}
def kw(w):
    if w not in kwix:
        kwix[w] = len(kws)
        kws.append(w)
    return kwix[w]
kw("")
for i in range(0, len(COLORS), 2): kw(COLORS[i])
for i in range(0, len(SYSTEM), 3): kw(SYSTEM[i])
for w in EXTRA: kw(w)

nodes, nodeix, kids, kidix = ["G.Fail"], {}, [], {}
def node(s):
    if s not in nodeix:
        nodeix[s] = len(nodes)
        nodes.append(s)
    return nodeix[s]
def run(xs):
    t = tuple(xs)
    if t not in kidix:
        kidix[t] = len(kids)
        kids.extend(xs)
    return kidix[t]

class Gr:
    def __init__(s, src):
        s.t, i = [], 0
        src = src.strip()
        while i < len(src):
            m = ops.match(src, i)
            if not m: raise SystemExit("bad grammar at: " + src[i:])
            s.t.append(m.group(1)); i = m.end()
        s.i = 0
    def pk(s): return s.t[s.i] if s.i < len(s.t) else None
    def nx(s): s.i += 1; return s.t[s.i - 1]
    def alt(s):
        xs = [s.anyo()]
        while s.pk() == "|": s.nx(); xs.append(s.anyo())
        # Runs of plain keywords become one node.
        out, run_ = [], []
        def flush():
            if run_: out.append(node(f"G.Kws {{ from: {run([k for k in run_])}, n: {len(run_)} }}")); run_.clear()
        for x in xs:
            if isinstance(x, tuple): run_.append(x[1])
            else: flush(); out.append(x)
        flush()
        if len(out) == 1: return out[0]
        return node(f"G.Alt {{ from: {run(out)}, n: {len(out)} }}")
    def one(s, x): return node(f"G.Kws {{ from: {run([x[1]])}, n: 1 }}") if isinstance(x, tuple) else x
    def anyo(s):
        xs = [s.allo()]
        while s.pk() == "||": s.nx(); xs.append(s.allo())
        if len(xs) == 1: return xs[0]
        return node(f"G.Any {{ from: {run([s.one(x) for x in xs])}, n: {len(xs)} }}")
    def allo(s):
        xs = [s.seq()]
        while s.pk() == "&&": s.nx(); xs.append(s.seq())
        if len(xs) == 1: return xs[0]
        return node(f"G.All {{ from: {run([s.one(x) for x in xs])}, n: {len(xs)} }}")
    def seq(s):
        xs = []
        while s.pk() not in (None, "]", ")", "|", "||", "&&"): xs.append(s.post())
        if len(xs) == 1: return xs[0]
        return node(f"G.Seq {{ from: {run([s.one(x) for x in xs])}, n: {len(xs)} }}")
    def post(s):
        x = s.atom()
        while True:
            t = s.pk()
            if t == "?": s.nx(); x = node(f"G.Opt({s.one(x)})")
            elif t in ("*", "+"): s.nx(); x = node(f"G.Rep {{ g: {s.one(x)}, min: {1 if t == '+' else 0}, max: 65535 }}")
            elif t == "#":
                s.nx(); lo, hi = 1, 65535
                if s.pk() and s.pk()[0] == "{": lo, hi = s.rng(s.nx())
                x = node(f"G.Commas {{ g: {s.one(x)}, min: {lo}, max: {hi} }}")
            elif t and t[0] == "{": lo, hi = s.rng(s.nx()); x = node(f"G.Rep {{ g: {s.one(x)}, min: {lo}, max: {hi} }}")
            else: return x
    def rng(s, t):
        a = t[1:-1].split(",")
        return int(a[0]), int(a[-1] or 65535)
    def atom(s):
        t = s.nx()
        if t == "[":
            x = s.alt(); assert s.nx() == "]"; return x
        if t == ",": return node("G.Comma")
        if t == "/": return node("G.Slash")
        if t[0] == "<": return node(f"G.T({TYPES.index(t[1:-1])})")
        if t[-1] == "(":
            g = s.one(s.alt()); assert s.nx() == ")", s.t
            return node(f"G.Fn {{ name: {kw(t[:-1])}, g: {g} }}")
        return ("k", kw(t))

def rows(src):
    for l in src.strip().splitlines():
        a = l.split("|", 3)
        yield a[0].strip(), a[1].strip(), a[2].strip(), a[3].strip()

names, flags, inits, grams = [""], [0], [""], [0]
for src, typed in ((P.FIRST, 4), (P.TYPED, 4), (P.OTHER, 0)):
    for n, f, init, g in rows(src):
        gr = Gr(g); root = gr.one(gr.alt())
        assert gr.i == len(gr.t), (n, gr.t[gr.i:])
        names.append(n); inits.append(init); grams.append(root)
        flags.append((1 if "i" in f else 0) | (2 if "L" in f else 0) | typed)
nlong = len(names)
pid = {n: i for i, n in enumerate(names)}
assert len(pid) == len(names)
fams = list(P.PHYS)
logi = []
for n, fam, slot in P.LOGICAL:
    pid[n] = len(names); names.append(n); logi.append((fams.index(fam), slot))
nlogi = len(names)
shk, shl, kinds = [], [], []
for n, (k, ls) in P.SHORT.items():
    pid[n] = len(names); names.append(n)
    if k not in kinds: kinds.append(k)
    shk.append((kinds.index(k), len(shl), len(ls)))
    shl += [pid[x] for x in ls]
lookup = [(n, i) for i, n in enumerate(names) if n] + [(a, pid[b]) for a, b in P.ALIAS.items()]
for n, i in lookup: kw(n)  # transition-property and will-change name properties
kw("revert-rule")
kw("has-slotted")

def const(n):
    c = re.sub(r"[^A-Za-z0-9]", "_", n).upper().strip("_") if n[0] == "-" else re.sub(r"[^A-Za-z0-9]", "_", n).upper()
    return c if not c[0].isdigit() else "N" + c
def h32(s):
    h = 2166136261
    for c in s.encode(): h = ((h ^ c) * 16777619) & 0xFFFFFFFF
    return h ^ (h >> 15)
def table(items, size):
    t = [0] * size
    for name, val in items:
        i = h32(name) & (size - 1)
        while t[i]: i = (i + 1) & (size - 1)
        t[i] = val
    return t
def arr(out, name, ty, xs, per=16):
    out.append(f"pub const {name}: [{ty}; {len(xs)}] = [")
    for i in range(0, len(xs), per): out.append("    " + ", ".join(str(x) for x in xs[i:i + per]) + ",")
    out.append("]\n")
HEAD = "// Generated by tools/gen_css.py from tools/css_props.py. Do not edit.\nnamespace css\n"
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "pkg", "css")

o = [HEAD]
used = {}
for i, w in enumerate(kws):
    if not w: continue
    c = const(w)
    while c in used: c = "X_" + c
    used[c] = i
    o.append(f"pub const css.kw.{c}: u16 = {i}")
o.append("")
arr(o, "KW_NAMES", "str", [f'"{w}"' for w in kws], 10)
arr(o, "KW_HASH", "u16", table([(w, i) for i, w in enumerate(kws) if w], 8192), 24)
o.append(f"pub const N_COLORS: u16 = {len(COLORS) // 2}")
arr(o, "NAMED_RGB", "u32", [0] + ["0x" + COLORS[i + 1] for i in range(0, len(COLORS), 2)], 12)
arr(o, "SYSTEM_RGBA", "(u32, u32)", [f"(0x{SYSTEM[i+1]}, 0x{SYSTEM[i+2]})" for i in range(0, len(SYSTEM), 3)], 6)
open(os.path.join(root, "tables_kw.blood"), "w").write("\n".join(o))

o = [HEAD]
for i, n in enumerate(names):
    if n: o.append(f"pub const css.prop.{const(n)}: u16 = {i}")
o.append("")
o.append(f"/// Property ids: longhands below `N_LONG`, then logical longhands, then shorthands.\npub const N_LONG: u16 = {nlong}\npub const N_LOGICAL_END: u16 = {nlogi}\npub const N_PROPS: u16 = {len(names)}\n")
arr(o, "PROP_NAMES", "str", [f'"{n}"' for n in names], 6)
arr(o, "PROP_LOOKUP", "(str, u16)", ['("", 0)'] + [f'("{n}", {i})' for n, i in lookup], 6)
arr(o, "PROP_HASH", "u16", table([(n, k + 1) for k, (n, _) in enumerate(lookup)], 4096), 24)
o.append("/// Bits: 1 inherited, 2 comma-separated layers, 4 has a field in `ComputedStyle` or `TextStyle`.")
arr(o, "PROP_FLAGS", "u8", flags, 32)
arr(o, "PROP_INITIAL", "str", ["\"" + x.replace('"', '\\"') + "\"" for x in inits], 6)
arr(o, "PROP_GRAMMAR", "u16", grams, 20)
arr(o, "LOGICAL", "(u8, u8)", [f"({a}, {b})" for a, b in logi], 12)
arr(o, "FAMILIES", "[u16; 4]", ["[" + ", ".join(str(pid[x]) for x in (v + v)[:4]) + "]" for v in P.PHYS.values()], 4)
o.append("@derive(Copy, Eq, Show)\npub enum ShortKind { " + ", ".join(kinds) + " }\n")
o.append("@derive(Copy)\npub struct Short { pub kind: ShortKind, pub from: u16, pub n: u16 }\n")
arr(o, "SHORTS", "Short", [f"Short {{ kind: .{kinds[k]}, from: {f}, n: {n} }}" for k, f, n in shk], 2)
arr(o, "SHORT_LONGS", "u16", shl, 20)
o.append("""/// A value grammar node. Children and keyword sets are runs in `GRAMMAR_KIDS`.
@derive(Copy)
pub enum G {
    Fail
    Kws { from: u16, n: u16 }
    T(u8)
    Seq { from: u16, n: u16 }
    Alt { from: u16, n: u16 }
    /// `||`: at least one, any order. `All` is `&&`.
    Any { from: u16, n: u16 }
    All { from: u16, n: u16 }
    Opt(u16)
    Rep { g: u16, min: u16, max: u16 }
    Commas { g: u16, min: u16, max: u16 }
    Fn { name: u16, g: u16 }
    Comma, Slash
}
""")
arr(o, "GRAMMAR", "G", [n.replace("G.", ".", 1) for n in nodes], 4)
arr(o, "GRAMMAR_KIDS", "u16", kids, 20)
for i, t in enumerate(TYPES): o.append(f"pub const css.ty.{t.upper()}: u8 = {i}")
open(os.path.join(root, "tables_props.blood"), "w").write("\n".join(o) + "\n")
print(nlong - 1, "longhands,", nlogi - nlong, "logical,", len(shk), "shorthands,", len(kws), "keywords,", len(nodes), "grammar nodes,", len(kids), "kids")
