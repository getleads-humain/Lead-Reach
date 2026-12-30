#!/usr/bin/env python3
"""Writes pkg/fonts/fixtures_tests.blood: small fonts made from scratch, as byte literals, for the
unit tests of `fonts`. Needs fonttools (test tooling only): pip install fonttools"""
import io, os
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

FIX = {}


def save(name, fb):
    fb.font["head"].created = fb.font["head"].modified = 3_000_000_000
    fb.font.recalcTimestamp = False
    b = io.BytesIO()
    fb.save(b)
    FIX[name] = b.getvalue()


def box(x0, y0, x1, y1):
    p = TTGlyphPen(None)
    p.moveTo((x0, y0)); p.lineTo((x0, y1)); p.lineTo((x1, y1)); p.lineTo((x1, y0)); p.closePath()
    return p.glyph()


def round_glyph():
    p = TTGlyphPen(None)
    p.qCurveTo((0, 250), (250, 500), (500, 250), (250, 0), None)  # no point on the curve
    p.closePath()
    return p.glyph()


def simple(name="Fix Sans", weight=400, italic=False, features=None):
    order = [".notdef", "space", "A", "B", "V", "o", "Aacute", "f", "i", "f_i", "acutecomb"]
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap({32: "space", 65: "A", 66: "B", 86: "V", 111: "o", 0xC1: "Aacute", 102: "f", 105: "i",
                          0x301: "acutecomb"})
    comp = TTGlyphPen({"A": None, "acutecomb": None})
    comp.addComponent("A", (1, 0, 0, 1, 0, 0))
    comp.addComponent("acutecomb", (0.5, 0, 0, 0.5, 200, 700))
    empty = TTGlyphPen(None).glyph()
    glyphs = {".notdef": box(50, 0, 450, 700), "space": empty, "A": box(0, 0, 600, 700), "B": box(100, 0, 500, 700),
              "V": box(0, 0, 600, 700), "o": round_glyph(), "Aacute": comp.glyph(), "f": box(0, 0, 200, 700),
              "i": box(0, 0, 100, 700), "f_i": box(0, 0, 300, 700), "acutecomb": box(0, 0, 100, 100)}
    fb.setupGlyf(glyphs)
    adv = [500, 250, 600, 620, 600, 500, 600, 300, 200, 480, 0]
    fb.setupHorizontalMetrics({g: (a, 0) for g, a in zip(order, adv)})
    fb.setupHorizontalHeader(ascent=900, descent=-200, lineGap=50)
    fb.setupNameTable({"familyName": name, "styleName": "Regular", "psName": name.replace(" ", "")})
    fb.setupOS2(sTypoAscender=800, sTypoDescender=-200, sTypoLineGap=90, usWinAscent=900, usWinDescent=200,
                usWeightClass=weight, sxHeight=500, sCapHeight=700, fsSelection=1 if italic else 0x40)
    fb.setupPost(underlinePosition=-100, underlineThickness=50)
    if features:
        fb.addOpenTypeFeatures(features)
    return fb


save("SIMPLE", simple())
save("BOLD", simple(weight=700))
save("KERNED", simple("Fix Kern", features="""
languagesystem DFLT dflt;
feature kern { pos A V -80; } kern;
feature liga { sub f i by f_i; } liga;
markClass acutecomb <anchor 50 0> @TOP;
feature mark { pos base A <anchor 300 700> mark @TOP; } mark;
"""))


from fontTools.ttLib.tables.TupleVariation import TupleVariation
from fontTools.ttLib import newTable
from fontTools.ttLib.tables import otTables as ot
from fontTools.varLib import builder as vb

v = simple("Fix Variable")
v.setupFvar([("wght", 400, 400, 800, "Weight")], [])
v.font["avar"] = newTable("avar")
v.font["avar"].segments = {"wght": {-1: -1, 0: 0, .5: .75, 1: 1}}
region = {"wght": (0, 1, 1)}
v.setupGvar({"A": [TupleVariation(region, [(0, 0), None, (100, 0), None, (0,0), (80,0), None, None])],
             "Aacute": [TupleVariation(region, [(0,0), (50,0), None, None, None, None])]})
save("VARIABLE", v)

def store(values):
    return vb.buildVarStore(vb.buildVarRegionList([region], ["wght"]),
                            [vb.buildVarData([0], [[x] for x in values])])

for name in ("HVAR","MVAR"):
    v.font[name] = newTable(name)
    table = getattr(ot, name)()
    v.font[name].table = table
    table.Version = 0x10000
    if name == "HVAR":
        table.VarStore = store([0, 0, 120])
        table.AdvWidthMap = table.LsbMap = table.RsbMap = None
    else:
        table.VarStore = store([40])
        table.Reserved = 0
        table.ValueRecordSize = 8
        rec = ot.MetricsValueRecord()
        rec.ValueTag = "xhgt"
        rec.VarIdx = 0
        table.ValueRecord = [rec]
save("V_METRICS", v)

from fontTools.misc.psCharStrings import T2CharString
for two in (False, True):
    fb = FontBuilder(1000, isTTF=False)
    fb.setupGlyphOrder([".notdef","A"])
    fb.setupCharacterMap({65:"A"})
    fb.setupHorizontalMetrics({".notdef":(500,0),"A":(600,0)})
    fb.setupHorizontalHeader(ascent=800, descent=-200)
    fb.setupNameTable({"familyName":"Fix Cubic","styleName":"Regular"})
    fb.setupOS2()
    fb.setupPost()
    program = [0,0,"rmoveto",0,500,200,0,100,-500,"rrcurveto",100]
    if two:
        fb.setupFvar([("wght",400,400,800,"Weight")],[])
        program += [100,1,"blend"]
    program += ["hlineto"]
    end = [] if two else ["endchar"]
    chars = {".notdef":T2CharString(program=end),"A":T2CharString(program=program+end)}
    if two:
        fb.setupCFF2(chars,regions=[region])
    else:
        fb.setupCFF("FixCubic",{},chars,{})
    save("CFF2" if two else "CFF", fb)

from fontTools.colorLib.builder import buildCOLR, buildCPAL
import struct, zlib
fb = simple("Fix Color")
fb.font["CPAL"] = buildCPAL([[(1.,.0,.0,1.)],[(.0,.0,1.,1.)]])
fb.font["COLR"] = buildCOLR({"A":[("B",0),("V",65535)],"B":{
    "Format":14,"dx":50,"dy":25,"Paint":{"Format":10,"Glyph":"V","Paint":{
        "Format":2,"PaletteIndex":0,"Alpha":.5}}}}, glyphMap=fb.font.getReverseGlyphMap())
save("COLOR",fb)

from fontTools.ttLib.tables.DefaultTable import DefaultTable
def raw(fb, tag, data):
    fb.font[tag] = DefaultTable(tag)
    fb.font[tag].data = data

def chunk(tag, b):
    return struct.pack(">I",len(b))+tag+b+struct.pack(">I",zlib.crc32(tag+b))

png = (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR",struct.pack(">IIBBBBB",1,1,8,6,0,0,0)) +
       chunk(b"IDAT",zlib.compress(b"\0\xff\0\0\xff"))+chunk(b"IEND",b""))
fb = simple("Fix Bitmap")
image = struct.pack(">hh4s",-1,3,b"png ")+png
raw(fb,"sbix",struct.pack(">HHIIHH12I",1,1,1,12,16,72,*([52]*3+[52+len(image)]*9))+image)
save("SBIX",fb)
del fb.font["sbix"]
image = struct.pack(">BBbbBI",1,1,-1,4,1,len(png))+png
raw(fb,"CBDT",struct.pack(">I",0x30000)+image)
raw(fb,"CBLC",struct.pack(">IIIIII24xHHBBBBHHIHHIII",0x30000,1,56,24,1,0,2,2,16,16,32,1,
                          2,2,8,1,17,4,0,len(image)))
save("CBDT",fb)

fb = simple("Fix Scripts",features="""
languagesystem DFLT dflt;
languagesystem latn dflt;
languagesystem latn TRK;
languagesystem arab dflt;
languagesystem dev2 dflt;
languagesystem hang dflt;
languagesystem thai dflt;

feature init { script arab; sub A by f; } init;
feature medi { script arab; sub A by i; } medi;
feature fina { script arab; sub A by V; } fina;
feature half { script dev2; sub A o by f; } half;
feature locl { script latn; language TRK; sub B by V; } locl;
feature calt { script latn; sub B A' V by o; } calt;
feature salt { script latn; sub B from [A Aacute]; } salt;
feature ccmp { script latn; sub V by f i; } ccmp;
markClass acutecomb <anchor 50 0> @ABOVE;
feature mark { pos base B <anchor 300 700> mark @ABOVE; } mark;
feature mkmk { pos mark acutecomb <anchor 50 120> mark @ABOVE; } mkmk;
""")
for table in fb.font["cmap"].tables:
    table.cmap.update({0x628:"A",0x915:"A",0x93f:"B",0x94d:"o",0xAC00:"Aacute",0xE01:"A",
                       0xE33:"B",0xE4D:"acutecomb",0xE32:"i"})
save("SCRIPTS",fb)

from fontTools.ttLib import TTCollection
collection = TTCollection()
collection.fonts = [simple("First").font,simple("Second").font]
for font in collection.fonts:
    font.recalcTimestamp = False
    font["head"].created = font["head"].modified = 3_000_000_000
b = io.BytesIO()
collection.save(b)
FIX["TTC"] = b.getvalue()

web = simple("Fix Web")
web.font.flavor = "woff"
save("WEB",web)

fb = simple("Fix Lookups", features="""
languagesystem DFLT dflt;
lookup Substitute useExtension { sub V by o; } Substitute;
feature ss01 { lookup Substitute; } ss01;
feature ss02 { rsub A B' V by o; } ss02;
feature ss03 { sub A' B' by f_i; } ss03;
lookup Shift useExtension { pos V <10 20 30 0>; } Shift;
feature ss04 { lookup Shift; } ss04;
feature ss05 { pos A B' <10 20 30 0> V; } ss05;
feature ss06 { pos A' <10 20 30 0> B' <5 10 15 0>; } ss06;
feature ss07 {
    pos cursive A <anchor NULL> <anchor 550 10>;
    pos cursive B <anchor 20 0> <anchor NULL>;
} ss07;
markClass acutecomb <anchor 50 0> @ABOVE;
feature ss08 {
    pos ligature f_i <anchor 100 600> mark @ABOVE ligComponent <anchor 300 700> mark @ABOVE;
} ss08;
""")
raw(fb,"kern",struct.pack(">HHHHHHHHHHHh",0,1,0,20,1,1,6,0,0,2,4,-40))
save("LOOKUPS",fb)

fb = simple("Fix Syllables",features="""
languagesystem bng2 dflt;
languagesystem tel2 dflt;
languagesystem mym2 dflt;
languagesystem khmr dflt;
feature half { script bng2; sub A o by f; } half;
feature pstf { script bng2; sub o B by i; script khmr; sub o B by i; } pstf;
feature blwf { script tel2; sub o B by i; } blwf;
feature pres { script tel2; sub A V by f; } pres;
feature clig { script khmr; sub i V by f_i; } clig;
feature ccmp { script mym2; sub B A by f; } ccmp;
""")
for table in fb.font["cmap"].tables:
    table.cmap.update({0x995:"A",0x9cd:"o",0x9af:"B",0x9b8:"V",
                       0xc15:"A",0xc4d:"o",0xc2f:"B",0xc3e:"V",
                       0x1780:"A",0x17d2:"o",0x179f:"B",0x17b6:"V",
                       0x1000:"A",0x103c:"B"})
save("SYLLABLES",fb)

# Separate so that the contextual Khmer and Myanmar tests use the same
# character map without inheriting the older fixture's ccmp substitutions.
fb = simple("Fix Southeast",features="""
languagesystem mym2 dflt;
languagesystem khmr dflt;
feature pref { script khmr; sub o B by i; } pref;
feature rphf { script mym2; sub V o o by f; } rphf;
feature ccmp { script mym2; sub Aacute by space A; } ccmp;
markClass acutecomb <anchor 50 0> @TOP;
feature mark { script mym2; pos base A <anchor 300 700> mark @TOP; } mark;
""")
for table in fb.font["cmap"].tables:
    table.cmap.update({0x1780:"A",0x17D2:"o",0x179A:"B",0x17C1:"V",0x17C5:"f",
                       0x1000:"A",0x103C:"B",0x1031:"V",0x1004:"V",0x103A:"o",
                       0x1025:"A",0x1026:"B",0x102E:"acutecomb",0x1039:"o",0x102F:"i",0x1036:"f",0x101B:"Aacute",0x102D:"acutecomb",0x25CC:"f_i"})
save("SOUTHEAST",fb)


save("BOUNDARY", simple("Fix Boundary", features="""
languagesystem DFLT dflt;
table GDEF { GlyphClassDef [space], , , ; } GDEF;
feature liga { sub f i by f_i; } liga;
feature ss01 { sub A' space [f_i acutecomb] by B; } ss01;
feature ss02 { sub f_i space A by B; } ss02;
feature ss03 { lookupflag IgnoreBaseGlyphs; sub f' [i o] by B; } ss03;
feature ss04 {
    pos f_i <0 0 0 0> space <0 0 0 0>;
    pos space <0 0 -81 0> A <0 0 0 0>;
    pos B <0 0 -11 0> V <0 0 1 0>;
} ss04;
"""))


def literal(b):
    return "".join(f"\\x{c:02X}" for c in b)


out = ["// Generated by tools/fonts/make_fixtures.py. Do not edit.", "namespace fonts", ""]
for name, b in FIX.items():
    out.append(f"priv const FIX_{name}: [u8; {len(b)}] = b\"{literal(b)}\"")
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "pkg", "fonts", "fixtures_tests.blood")
open(path, "w").write("\n".join(out) + "\n")
print({k: len(v) for k, v in FIX.items()})
