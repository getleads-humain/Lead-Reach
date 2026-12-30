#!/usr/bin/env python3
"""Writes every Unicode table in the tree from one pinned version of the Unicode data.

    python3 tools/gen_unicode.py [--data DIR] [--fetch-only]

The data files are fetched once into DIR (default ~/.cache/blood-browser/ucd-17.0.0) and checked
against the hashes below. Unicode 17.0 is what Chrome 151 uses (ICU 78).

Output:
    pkg/fonts/unidata.blood     bidi, line breaking, scripts, segmentation, emoji
    pkg/unorm/unidata.blood     normalization, case, identifiers

A table is a trie of two or three stages; the script tries every split and keeps the smallest.
"""
import argparse, hashlib, os, re, sys, urllib.request

VERSION = "17.0.0"
BASE = "https://www.unicode.org/Public/"
FILES = {  # name in DIR: (path under BASE, sha256)
    "UnicodeData.txt": ("17.0.0/ucd/UnicodeData.txt",
        "2e1efc1dcb59c575eedf5ccae60f95229f706ee6d031835247d843c11d96470c"),
    "BidiBrackets.txt": ("17.0.0/ucd/BidiBrackets.txt",
        "dadbaf38a0d0246e5b805bf8725cb81b7c621f93d030595635f5ba2c2f179428"),
    "BidiMirroring.txt": ("17.0.0/ucd/BidiMirroring.txt",
        "a2f16fb873ab4fcdf3221cb1a8a85a134ddd6ed03603181823ff5206af3741ce"),
    "BidiTest.txt": ("17.0.0/ucd/BidiTest.txt",
        "888bdfc8090652272d1f859cdb00ae659e2dc6c26740be61ef1d03998a687620"),
    "BidiCharacterTest.txt": ("17.0.0/ucd/BidiCharacterTest.txt",
        "a3e6e905ab5afbe318a96df5401d0372a04cd73ef139ab5e3cf0ae241c255488"),
    "LineBreak.txt": ("17.0.0/ucd/LineBreak.txt",
        "e6a18fa91f8f6a6f8e534b1d3f128c21ada45bfe152eb6b1bcc5e15fd8ac92e6"),
    "Scripts.txt": ("17.0.0/ucd/Scripts.txt",
        "9f5e50d3abaee7d6ce09480f325c706f485ae3240912527e651954d2d6b035bf"),
    "ScriptExtensions.txt": ("17.0.0/ucd/ScriptExtensions.txt",
        "ec2107e58825a1586acee8e0911ce18260394ac8b87e535ca325f1ccbeb06bc6"),
    "PropertyValueAliases.txt": ("17.0.0/ucd/PropertyValueAliases.txt",
        "64e9a5f76f7a1e8b5a47d6a1f9a26522a251208f5276bdfa1559dac7cf2e827a"),
    "SpecialCasing.txt": ("17.0.0/ucd/SpecialCasing.txt",
        "efc25faf19de21b92c1194c111c932e03d2a5eaf18194e33f1156e96de4c9588"),
    "CaseFolding.txt": ("17.0.0/ucd/CaseFolding.txt",
        "ff8d8fefbf123574205085d6714c36149eb946d717a0c585c27f0f4ef58c4183"),
    "DerivedNormalizationProps.txt": ("17.0.0/ucd/DerivedNormalizationProps.txt",
        "71fd6a206a2c0cdd41feb6b7f656aa31091db45e9cedc926985d718397f9e488"),
    "NormalizationTest.txt": ("17.0.0/ucd/NormalizationTest.txt",
        "5019ffd530751a741900c849c0e010332f142a3612234639bd200b82138a87db"),
    "DerivedCoreProperties.txt": ("17.0.0/ucd/DerivedCoreProperties.txt",
        "24c7fed1195c482faaefd5c1e7eb821c5ee1fb6de07ecdbaa64b56a99da22c08"),
    "EastAsianWidth.txt": ("17.0.0/ucd/EastAsianWidth.txt",
        "ea7ce50f3444a050333448dffef1cadd9325af55cbb764b4a2280faf52170a33"),
    "PropList.txt": ("17.0.0/ucd/PropList.txt",
        "130dcddcaadaf071008bdfce1e7743e04fdfbc910886f017d9f9ac931d8c64dd"),
    "GraphemeBreakProperty.txt": ("17.0.0/ucd/auxiliary/GraphemeBreakProperty.txt",
        "d6b51d1d2ae5c33b451b7ed994b48f1f4dc62b2272a5831e7fd418514a6bae89"),
    "WordBreakProperty.txt": ("17.0.0/ucd/auxiliary/WordBreakProperty.txt",
        "72274cac1e6b919507db35655c3e175aa27274668a1ece95c28d2069f2ad9852"),
    "SentenceBreakProperty.txt": ("17.0.0/ucd/auxiliary/SentenceBreakProperty.txt",
        "871c0c985ad95125e25b302414065a10839d068970bceb383ecec138f22a0a18"),
    "GraphemeBreakTest.txt": ("17.0.0/ucd/auxiliary/GraphemeBreakTest.txt",
        "e2d134d2c52919bace503ebb6a551c1855fe1a1faec18478c78fff254a1793ec"),
    "WordBreakTest.txt": ("17.0.0/ucd/auxiliary/WordBreakTest.txt",
        "1de23a75f37904abc7d206239ee8d34f8fdf0fb4ab32a7174dfbabbde25419b2"),
    "SentenceBreakTest.txt": ("17.0.0/ucd/auxiliary/SentenceBreakTest.txt",
        "12cb47d028ded0c1cb8a28558f95479cbcd24559c46977015c82f3b50a1cc6e4"),
    "LineBreakTest.txt": ("17.0.0/ucd/auxiliary/LineBreakTest.txt",
        "e69884e0dde6a8724873f885d68c52dc14518abf9ae4ca9e2283b8773db3b752"),
    "emoji-data.txt": ("17.0.0/ucd/emoji/emoji-data.txt",
        "2cb2bb9455cda83e8481541ecf5b6dfda66a3bb89efa3fa7c5297eccf607b72b"),
    "emoji-variation-sequences.txt": ("17.0.0/ucd/emoji/emoji-variation-sequences.txt",
        "bb3d09ef03f206012c7532dd52dc0a21c9efddba0135ea4cf0d9201b8b9bba7e"),
    "DerivedBidiClass.txt": ("17.0.0/ucd/extracted/DerivedBidiClass.txt",
        "4867b4b7f0731ed1bfcd34cc6251211ff1542541fce0734b6fbda139ee80b3a4"),
    "DerivedGeneralCategory.txt": ("17.0.0/ucd/extracted/DerivedGeneralCategory.txt",
        "d62e5bab70ca74f099343f71224fa051cb1fdd61a1ab45c0488c44cfc0b6102e"),
    "emoji-test.txt": ("17.0.0/emoji/emoji-test.txt",
        "1d8a944f88d7952f7ef7c5167fef3c67995bcae24543949710231b03a201acda"),
}
N = 0x110000
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


# ---------------------------------------------------------------- input

def fetch(data):
    os.makedirs(data, exist_ok=True)
    for name, (path, want) in FILES.items():
        dst = os.path.join(data, name)
        if not os.path.exists(dst):
            print("fetching", path, file=sys.stderr)
            with urllib.request.urlopen(BASE + path) as r:
                body = r.read()
            with open(dst + ".tmp", "wb") as f:
                f.write(body)
            os.replace(dst + ".tmp", dst)
        got = hashlib.sha256(open(dst, "rb").read()).hexdigest()
        if got != want:
            sys.exit(f"{dst}: sha256 {got}, expected {want}")


def rows(data, name):
    """(first, last, fields) for each data line of a UCD file."""
    for line in open(os.path.join(data, name), encoding="utf8"):
        line = line.split("#")[0].strip()
        if not line:
            continue
        f = [x.strip() for x in line.split(";")]
        a, _, b = f[0].partition("..")
        yield int(a, 16), int(b or a, 16), f[1:]


def prop(data, name, default, field=0, want=None):
    """One property as a list over all code points, @missing lines included."""
    out = [default] * N
    for line in open(os.path.join(data, name), encoding="utf8"):
        m = re.match(r"# @missing: ([0-9A-F]+)\.\.([0-9A-F]+); (.*)", line)
        if m and want is None:
            v = m.group(3).split(";")[field].split("#")[0].strip()
            a, b = int(m.group(1), 16), int(m.group(2), 16)
            out[a:b + 1] = [v] * (b - a + 1)
    for a, b, f in rows(data, name):
        if want is not None:
            if f[0] == want:
                out[a:b + 1] = [True] * (b - a + 1)
        else:
            out[a:b + 1] = [f[field]] * (b - a + 1)
    return out


def unicode_data(data):
    """UnicodeData.txt with its First/Last ranges filled in: code point -> fields."""
    out = {}
    first = None
    for line in open(os.path.join(data, "UnicodeData.txt"), encoding="utf8"):
        f = line.rstrip("\n").split(";")
        c = int(f[0], 16)
        if f[1].endswith(", First>"):
            first = c
        elif f[1].endswith(", Last>"):
            for x in range(first, c + 1):
                out[x] = f
        else:
            out[c] = f
    return out


# ---------------------------------------------------------------- output

SIZES = []


def ints(name, values, bits, doc=None):
    """A const array. Bytes go out as a byte string, which is shorter and quicker to parse."""
    assert all(0 <= v < 1 << bits for v in values), name
    SIZES.append((name, len(values) * bits // 8))
    head = f"/// {doc}\n" if doc else ""
    if bits == 8:
        body = 'b"' + "".join(
            chr(v) if 32 <= v < 127 and chr(v) not in '"\\$' else "\\x%02x" % v for v in values) + '"'
    else:
        body = "[" + ", ".join(map(str, values)) + "]"
    return f"{head}priv const {name}: [u{bits}; {len(values)}] = {body}\n"


def blocks(values, shift):
    """Splits into blocks of 1 << shift, shares equal ones: (index, pool)."""
    size = 1 << shift
    seen, index, pool = {}, [], []
    for i in range(0, len(values), size):
        b = tuple(values[i:i + size])
        if b not in seen:
            seen[b] = len(pool) // size
            pool.extend(b)
        index.append(seen[b])
    return index, pool


def width(vs):
    m = max(vs)
    return 8 if m < 256 else 16 if m < 65536 else 32


def trie(name, values, doc):
    """The smallest two- or three-stage trie, with its lookup function `<name>_of(c)`."""
    default = values[-1]
    end = N
    while end > 0 and values[end - 1] == default:
        end -= 1
    vb = width(values)
    best = None
    for lo in range(2, 9):
        i1, pool = blocks(values[:end] + [default] * (-end % (1 << 12)), lo)
        two = len(i1) * width(i1) // 8 + len(pool) * vb // 8
        if best is None or two < best[0]:
            best = (two, lo, None, i1, None, pool)
        for hi in range(2, 9):
            if lo + hi > 12:
                continue
            i2, p2 = blocks(i1, hi)
            three = len(i2) * width(i2) // 8 + len(p2) * width(p2) // 8 + len(pool) * vb // 8
            # A third load must earn its place.
            if three < best[0] * (0.8 if best[2] is None else 1):
                best = (three, lo, hi, i2, p2, pool)
    _, lo, hi, i1, i2, pool = best
    limit = (end + (1 << 12) - 1) >> 12 << 12
    up = name.upper()
    out = ints(up + "_1", i1, width(i1))
    if i2 is not None:
        out += ints(up + "_2", i2, width(i2))
    out += ints(up + "_V", pool, vb)
    out += f"\n/// {doc}\n@inline\n@overflow(wrap)\npriv fn {name}_of(c: u32) -> u{vb} {{\n"
    out += f"    if c >= {limit:#x} {{ return {default} }}\n    let i: u64 = c.to_u64()\n"
    if i2 is None:
        out += f"    let b: u64 = {up}_1[i >> {lo}].to_u64()\n"
    else:
        out += f"    let a: u64 = {up}_1[i >> {lo + hi}].to_u64()\n"
        out += f"    let b: u64 = {up}_2[(a << {hi}) | ((i >> {lo}) & {(1 << hi) - 1})].to_u64()\n"
    out += f"    {up}_V[(b << {lo}) | (i & {(1 << lo) - 1})]\n}}\n\n"
    return out


def header(ns, what):
    return (f"/// {what}\n/// Unicode {VERSION}, generated by tools/gen_unicode.py: don't edit.\n"
            f"/// Data © Unicode, Inc., under the Unicode License V3.\nnamespace {ns}\n\n")


def names(prefix, vs, doc):
    out = f"// {doc}\n"
    for i, v in enumerate(vs):
        out += f"priv const {prefix}_{v.upper()}: u8 = {i}\n"
    return out + "\n"


# ---------------------------------------------------------------- pkg/fonts

BIDI = ["L", "R", "AL", "EN", "ES", "ET", "AN", "CS", "NSM", "BN", "B", "S", "WS", "ON",
        "LRE", "LRO", "RLE", "RLO", "PDF", "LRI", "RLI", "FSI", "PDI"]

# The classes of UAX 14, split where a rule looks at more than the class. AI, SG and XX are AL (LB1).
LB = ["AL", "HL", "NU", "SP", "BK", "CR", "LF", "NL", "CM", "ZWJ", "WJ", "ZW", "GL",
      "B2", "BA", "BB", "HY", "HH", "CB", "CL", "CP", "EX", "IN", "NS", "CJ", "OP",
      "QU", "QU_PI", "QU_PF", "IS", "PO", "PR", "SY",
      "ID", "ID_CN", "EB", "EM", "H2", "H3", "JL", "JV", "JT", "RI",
      "AK", "AP", "AS", "VF", "VI", "DC", "SA", "SA_CM", "AL_CN"]

GCB = ["Other", "CR", "LF", "Control", "Extend", "ZWJ", "Regional_Indicator", "Prepend",
       "SpacingMark", "L", "V", "T", "LV", "LVT"]
INCB = ["None", "Consonant", "Extend", "Linker"]
WB = ["Other", "CR", "LF", "Newline", "Extend", "ZWJ", "Format", "Regional_Indicator", "Katakana",
      "Hebrew_Letter", "ALetter", "Single_Quote", "Double_Quote", "MidNumLet", "MidLetter",
      "MidNum", "Numeric", "ExtendNumLet", "WSegSpace"]
SB = ["Other", "CR", "LF", "Sep", "Extend", "Format", "Sp", "Lower", "Upper", "OLetter", "Numeric",
      "ATerm", "STerm", "Close", "SContinue"]

OT_TAGS = {"Zyyy": "DFLT", "Zinh": "DFLT", "Zzzz": "DFLT", "Hira": "kana", "Kana": "kana",
           "Hrkt": "kana", "Laoo": "lao ", "Yiii": "yi  ", "Nkoo": "nko ", "Vaii": "vai "}
OT_NEW = {"Beng": "bng2", "Deva": "dev2", "Gujr": "gjr2", "Guru": "gur2", "Knda": "knd2",
          "Mlym": "mlm2", "Orya": "ory2", "Taml": "tml2", "Telu": "tel2", "Mymr": "mym2"}


def tag(s):
    return int.from_bytes(s.encode("ascii"), "big")


def fonts_tables(data, ud):
    out = header("fonts", "Tables for bidi, line breaking, scripts, segmentation and emoji.")
    gc = prop(data, "DerivedGeneralCategory.txt", "Cn")
    eaw = prop(data, "EastAsianWidth.txt", "N")
    pict = prop(data, "emoji-data.txt", False, want="Extended_Pictographic")

    # Bidi: class, then two bits for brackets and one for mirrored.
    names_long = {"Left_To_Right": "L", "Right_To_Left": "R", "Arabic_Letter": "AL",
                  "European_Terminator": "ET", "Boundary_Neutral": "BN"}
    bc = [names_long.get(v, v) for v in prop(data, "DerivedBidiClass.txt", "L")]
    mirror = {a: int(f[0], 16) for a, _, f in rows(data, "BidiMirroring.txt")}
    bracket = {a: (int(f[0], 16), f[1]) for a, _, f in rows(data, "BidiBrackets.txt")}
    v = [BIDI.index(x) for x in bc]
    for c, (other, kind) in bracket.items():
        assert mirror[c] == other and bc[c] == "ON"
        v[c] |= 0x20 if kind == "o" else 0x40
    for c in mirror:
        v[c] |= 0x80
    out += names("BC", BIDI, "Bidi classes: the low five bits of `bidi_of`.")
    out += trie("bidi", v, "Bidi class, 0x20 opening bracket, 0x40 closing bracket, 0x80 has a mirror.")
    ms = sorted(mirror.items())
    out += ints("MIRROR_FROM", [a for a, _ in ms], 16, "Characters with a mirror image, sorted.")
    out += ints("MIRROR_TO", [b for _, b in ms], 16, "Their mirror images.")

    # Line breaking.
    lb = prop(data, "LineBreak.txt", "XX")
    v = []
    for c in range(N):
        k = lb[c]
        if k in ("AI", "SG", "XX"):
            k = "AL"
        if k == "QU" and gc[c] in ("Pi", "Pf"):
            k = "QU_" + gc[c].upper()
        if k == "SA" and gc[c] in ("Mn", "Mc"):
            k = "SA_CM"
        if pict[c] and gc[c] == "Cn":
            k = {"ID": "ID_CN", "AL": "AL_CN"}[k]
        if c == 0x25CC:
            k = "DC"
        v.append(LB.index(k) | (0x40 if eaw[c] in "FWH" else 0))
    out += "\n" + names("LB", LB, "Line break classes: the low six bits of `lb_of`.")
    out += f"priv const LB_COUNT: u64 = {len(LB)}\n"
    out += trie("lb", v, "Line break class, and 0x40 for East Asian width F, W or H.")

    # Chrome 151 printable ASCII rows (tools/linebreak_chrome.mjs "" pairs).
    # Each bit is a Cartesian product of left and right characters. The sign
    # exception for a hyphen before a digit needs left context, so stays in Blood.
    after = [128 if c <= 32 else 0 for c in range(128)]
    before = [0] * 128
    for bit, left, right in (
        (1, '!"#%&)*+,.:;=>\\]|}~', '(<[{'),
        (2, '-', '"#%&\'(*+-0123456789<=>@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\^_`abcdefghijklmnopqrstuvwxyz{|~'),
        (4, '?', '#$%&(*+-0123456789<=>@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\^_`abcdefghijklmnopqrstuvwxyz{|~'),
    ):
        for ch in left:
            after[ord(ch)] |= bit
        for ch in right:
            before[ord(ch)] |= bit
    out += ints("ASCII_AFTER", after, 8, "Line break rows; 128 for controls and space.")
    out += ints("ASCII_BEFORE", before, 8, "Allowed rows: 1 before openers, 2 after hyphens, 4 after question marks.")

    # Scripts. An entry of `SCRIPT_SETS` is the script, how many extensions follow, and those.
    short = {}
    for line in open(os.path.join(data, "PropertyValueAliases.txt"), encoding="utf8"):
        f = [x.strip() for x in line.split("#")[0].split(";")]
        if f[0] == "sc":
            short[f[2]] = f[1]
    sc = [short.get(x, x) for x in prop(data, "Scripts.txt", "Zzzz")]
    ext = {}
    for a, b, f in rows(data, "ScriptExtensions.txt"):
        for c in range(a, b + 1):
            ext[c] = f[0].split()
    codes = ["Zyyy", "Zinh", "Zzzz"] + sorted(set(short.values()) - {"Zyyy", "Zinh", "Zzzz"})
    ix = {s: i for i, s in enumerate(codes)}
    sets, pool, ids = {}, [], []
    # Plain scripts first, so that an index below the number of scripts is the script itself.
    for s in codes:
        sets[(ix[s],)] = ix[s]
    for c in range(N):
        e = ext.get(c)
        k = (ix[sc[c]],) if e is None or e == [sc[c]] else (ix[sc[c]],) + tuple(sorted(ix[x] for x in e))
        ids.append(sets.setdefault(k, len(sets)))
    offs = []
    for k in list(sets)[len(codes):]:
        offs.append(len(pool))
        pool += [k[0], len(k) - 1] + list(k[1:])
    long_of = {v: k for k, v in short.items()}
    out += "\n"
    for s in codes:
        out += f"/// {long_of[s].replace('_', ' ')}\npub const SCRIPT_CODE_{s.upper()}: Script = Script {{ ix: {ix[s]} }}\n"
    out += f"\npriv const SCRIPT_COUNT: u32 = {len(codes)}\n"
    out += trie("script", ids, "The script, or `SCRIPT_COUNT` plus an index into `SCX_OFF` when there are extensions.")
    out += ints("SCX_OFF", offs, 16, "Where each extension set starts in `SCX`.")
    out += ints("SCX", pool, 8, "Script, number of extensions, extensions.")
    out += ints("SCRIPT_ISO", [tag(s) for s in codes], 32, "ISO 15924 codes, big-endian.")
    ot = [tag(OT_TAGS.get(s, s.lower())) for s in codes]
    out += ints("SCRIPT_OT", ot, 32, "OpenType script tags.")
    out += ints("SCRIPT_OT2", [tag(OT_NEW.get(s, "\0\0\0\0")) for s in codes], 32,
                "The newer OpenType tag to try first, or 0.")

    # Segmentation: a combination index, then the classes.
    gcb = prop(data, "GraphemeBreakProperty.txt", "Other")
    wb = prop(data, "WordBreakProperty.txt", "Other")
    sb = prop(data, "SentenceBreakProperty.txt", "Other")
    incb = ["None"] * N
    for a, b, f in rows(data, "DerivedCoreProperties.txt"):
        if f[0] == "InCB":
            incb[a:b + 1] = [f[1]] * (b - a + 1)
    combos, ids = {}, []
    for c in range(N):
        k = (GCB.index(gcb[c]) | INCB.index(incb[c]) << 4 | int(pict[c]) << 6 | WB.index(wb[c]) << 7
             | SB.index(sb[c]) << 12)
        ids.append(combos.setdefault(k, len(combos)))
    out += "\n" + names("GCB", GCB, "Grapheme cluster break, bits 0 to 3 of a record.")
    out += names("INCB", INCB, "Indic conjunct break, bits 4 and 5.")
    out += names("WB", WB, "Word break, bits 7 to 11. Bit 6 is Extended_Pictographic.")
    out += names("SB", SB, "Sentence break, bits 12 to 15.")
    out += trie("seg", ids, "Index into `SEG_REC`.")
    out += ints("SEG_REC", list(combos), 16, "The break properties of each combination that occurs.")

    # Emoji.
    v = [0] * N
    bits = {"Emoji": 1, "Emoji_Presentation": 2, "Emoji_Modifier": 4, "Emoji_Modifier_Base": 8,
            "Extended_Pictographic": 16}
    for a, b, f in rows(data, "emoji-data.txt"):
        if f[0] in bits:
            for c in range(a, b + 1):
                v[c] |= bits[f[0]]
    for c in range(N):
        if gc[c][0] in "LN":
            v[c] |= 32
        if gc[c] in ("Mn", "Me", "Mc"):
            v[c] |= 64
        if eaw[c] in "AFW" and lb[c] in ("PO", "PR"):
            v[c] |= 128
    out += "\n" + trie("emoji", v, "1 Emoji, 2 Emoji_Presentation, 4 modifier, 8 modifier base, 16 pictographic, "
                       "32 letter or number, 64 mark, 128 East Asian prefix or suffix.")
    return out


# ---------------------------------------------------------------- pkg/unorm

def utf16(cs):
    out = []
    for c in cs:
        if c >= 0x10000:
            out += [0xD800 + ((c - 0x10000) >> 10), 0xDC00 + ((c - 0x10000) & 0x3FF)]
        else:
            out.append(c)
    return out


def unorm_tables(data, ud):
    out = header("unorm", "Tables for normalization, case and identifiers.")
    ccc = {c: int(f[3]) for c, f in ud.items()}
    canon, compat = {}, {}
    for c, f in ud.items():
        if f[5] and not (0xAC00 <= c <= 0xD7A3):
            if f[5][0] == "<":
                compat[c] = [int(x, 16) for x in f[5].split("> ")[1].split()]
            else:
                canon[c] = [int(x, 16) for x in f[5].split()]

    def full(c, k):
        m = canon.get(c) or (compat.get(c) if k else None)
        if m is None:
            return [c]
        return [y for x in m for y in full(x, k)]

    def order(cs):
        cs = list(cs)
        i = 0
        while i < len(cs):
            if ccc.get(cs[i], 0) == 0:
                i += 1
                continue
            j = i
            while j < len(cs) and ccc.get(cs[j], 0) != 0:
                j += 1
            cs[i:j] = sorted(cs[i:j], key=lambda x: ccc[x])
            i = j
        return cs

    qc = {k: {} for k in ("NFC_QC", "NFD_QC", "NFKC_QC", "NFKD_QC")}
    excl = set()
    for a, b, f in rows(data, "DerivedNormalizationProps.txt"):
        for c in range(a, b + 1):
            if f[0] in qc:
                qc[f[0]][c] = f[1]
            elif f[0] == "Full_Composition_Exclusion":
                excl.add(c)

    # Records: combining class in the high byte, then what a quick check needs to know.
    combos, ids = {}, []
    for c in range(N):
        flags = 0
        if c in qc["NFC_QC"]: flags |= 1
        if c in qc["NFD_QC"]: flags |= 2
        if c in qc["NFKC_QC"]: flags |= 4
        if c in qc["NFKD_QC"]: flags |= 8
        # Never the second half of a composition and class 0: composing can stop and start here.
        if qc["NFC_QC"].get(c) == "M": flags |= 16
        ids.append(combos.setdefault(ccc.get(c, 0) << 8 | flags, len(combos)))
    out += trie("norm", ids, "Index into `NORM_REC`.")
    out += ints("NORM_REC", list(combos), 16,
                "Combining class << 8, then bits for not surely stable under 1 NFC, 2 NFD, 4 NFKC, 8 NFKD, "
                "and 16 may compose with what is before it.")

    # Decompositions, complete and in canonical order, as UTF-16. The first unit holds both lengths.
    pool, where, ids = [0], {}, [0] * N
    for c in sorted(set(canon) | set(compat)):
        d = utf16(order(full(c, False))) if c in canon else []
        k = utf16(order(full(c, True)))
        if k == d:
            k = []
        key = (len(d) << 8 | len(k),) + tuple(d) + tuple(k)
        if key not in where:
            where[key] = len(pool)
            pool += key
        ids[c] = where[key]
    out += trie("decomp", ids, "Where the decomposition is in `DECOMP`, or 0.")
    out += ints("DECOMP", pool, 16, "Canonical length << 8 | compatibility length (0: the same), then the units.")

    pairs = sorted((m[0], m[1], c) for c, m in canon.items() if len(m) == 2 and c not in excl)
    low = [p for p in pairs if max(p) < 0x10000]
    high = [p for p in pairs if max(p) >= 0x10000]
    out += ints("COMP_KEY", [a << 16 | b for a, b, _ in low], 32, "Pairs that compose, sorted.")
    out += ints("COMP_VAL", [c for _, _, c in low], 16, "What they compose to.")
    out += ints("COMP_HIGH", [x for p in high for x in p], 32, "The same outside the BMP: first, second, composed.")

    # Case.
    fold_s, fold_f, fold_t = {}, {}, {}
    for a, _, f in rows(data, "CaseFolding.txt"):
        m = [int(x, 16) for x in f[1].split()]
        if f[0] in "CS":
            fold_s[a] = m[0]
        if f[0] == "F":
            fold_f[a] = m
        if f[0] == "T":
            fold_t[a] = m
    assert fold_t == {0x49: [0x131], 0x130: [0x69]}
    special = {}
    for line in open(os.path.join(data, "SpecialCasing.txt"), encoding="utf8"):
        f = [x.strip() for x in line.split("#")[0].split(";")]
        if len(f) < 4:
            continue
        if len(f) > 5 or (len(f) == 5 and f[4]):
            continue  # conditional: written out by hand in case.blood
        special[int(f[0], 16)] = [[int(x, 16) for x in g.split()] for g in f[1:4]]  # lower title upper
    combos, ids = {}, []
    for c in range(N):
        f = ud.get(c)
        k = (0, 0, 0, 0, 0)
        if f:
            lo, up, ti = (int(f[i], 16) if f[i] else None for i in (13, 12, 14))
            up = c if up is None else up
            ti = up if ti is None else ti
            lo = c if lo is None else lo
            k = (lo - c, up - c, ti - c, fold_s.get(c, c) - c, int(c in special or c in fold_f))
        ids.append(combos.setdefault(k, len(combos)))
    out += "\n" + trie("case", ids, "Index into `CASE_REC`; 0 has no case mappings.")
    recs = [x & 0xFFFFFFFF for k in combos for x in k]
    out += ints("CASE_REC", recs, 32, "Deltas to lower, upper, title and simple folding, then whether `SPECIAL_AT` has it.")
    keys, offs, pool = [], [], []
    for c in sorted(set(special) | set(fold_f)):
        lo, ti, up = special.get(c, [None] * 3)
        i = ids[c]
        d = list(combos)[i]
        maps = [lo or [c + d[0]], up or [c + d[1]], ti or [c + d[2]], fold_f.get(c, [c + d[3]])]
        keys.append(c)
        offs.append(len(pool))
        for m in maps:
            u = utf16(m)
            assert len(u) == len(m) <= 3
            pool += [len(u)] + u
    out += ints("SPECIAL_KEY", keys, 16, "Characters whose full case mapping can be longer than one.")
    out += ints("SPECIAL_AT", offs, 16, "Where each starts in `SPECIAL`.")
    out += ints("SPECIAL", pool, 16, "Lower, upper, title, folded: a length and that many characters each.")

    # Flags.
    v = [0] * N
    bits = {"ID_Start": 1, "ID_Continue": 2, "Cased": 4, "Case_Ignorable": 8}
    for a, b, f in rows(data, "DerivedCoreProperties.txt"):
        if f[0] in bits:
            for c in range(a, b + 1):
                v[c] |= bits[f[0]]
    for a, b, f in rows(data, "PropList.txt"):
        if f[0] == "Soft_Dotted":
            for c in range(a, b + 1):
                v[c] |= 16
    gc = prop(data, "DerivedGeneralCategory.txt", "Cn")
    for c in range(N):
        if gc[c][0] in "LN":
            v[c] |= 32
    out += "\n" + trie("flags", v, "1 ID_Start, 2 ID_Continue, 4 Cased, 8 Case_Ignorable, 16 Soft_Dotted, 32 letter or number.")
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--data", default=os.path.expanduser(f"~/.cache/blood-browser/ucd-{VERSION}"))
    ap.add_argument("--fetch-only", action="store_true")
    a = ap.parse_args()
    fetch(a.data)
    if a.fetch_only:
        return
    ud = unicode_data(a.data)
    for path, make in (("pkg/fonts/unidata.blood", fonts_tables), ("pkg/unorm/unidata.blood", unorm_tables)):
        SIZES.clear()
        text = make(a.data, ud).rstrip("\n") + "\n"
        dst = os.path.join(ROOT, path)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        with open(dst, "w", encoding="utf8") as f:
            f.write(text)
        print(f"{path}: {sum(n for _, n in SIZES)} bytes of tables, {len(text)} of source")
        for name, n in SIZES:
            print(f"    {n:6} {name}")


if __name__ == "__main__":
    main()
