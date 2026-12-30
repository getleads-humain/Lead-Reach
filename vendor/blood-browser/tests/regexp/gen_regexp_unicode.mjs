#!/usr/bin/env node
// Writes pkg/engine/js/regexp_data.blood: the Unicode 17 tables of JavaScript regular expressions.
// Sets come from Node's own \p{..} (Node must have Unicode 17), names, case folding and emoji
// sequences from the UCD files in the directory given as the first argument:
//   PropertyValueAliases.txt CaseFolding.txt emoji-sequences.txt emoji-zwj-sequences.txt
// The formats are described beside each table in the output and decoded by regexp_unicode.blood.
import fs from 'node:fs'
import path from 'node:path'
const dir = process.argv[2]
if (!dir || process.versions.unicode !== '17.0') { console.error('usage: gen_regexp_unicode.mjs UCD_DIR  (Node with Unicode 17)'); process.exit(2) }
const read = f => fs.readFileSync(path.join(dir, f), 'utf8').split('\n').map(l => l.replace(/#.*/, '').trim()).filter(Boolean)

const varint = (out, n) => { while (n > 127) { out.push(n & 127 | 128); n = Math.floor(n / 128) } out.push(n) }
const zig = n => n < 0 ? -n * 2 - 1 : n * 2

// Inversion lists: sorted boundaries where membership flips.
let all = ''
for (let c = 0; c < 0x110000; c++) if (c < 0xD800 || c > 0xDFFF) all += String.fromCodePoint(c)
const cpAt = i => all.codePointAt(i)
function setOf(prop) {
  const re = new RegExp(`\\p{${prop}}+`, 'gu')
  const inv = []
  const add = (a, b) => { if (inv.length && inv[inv.length - 1] === a) inv.pop(); else inv.push(a); inv.push(b) }
  const one = new RegExp(`^\\p{${prop}}$`, 'u')
  let surr = false
  const surrogates = () => { if (!surr) { surr = true; for (let c = 0xD800; c < 0xE000; c++) if (one.test(String.fromCharCode(c))) add(c, c + 1) } }
  for (const m of all.matchAll(re)) {
    // A run may cross the surrogate gap, where the string is contiguous but code points are not.
    const a = cpAt(m.index), end = m.index + m[0].length
    const last = end - (all.charCodeAt(end - 1) >= 0xDC00 && all.charCodeAt(end - 1) < 0xE000 ? 2 : 1), b = cpAt(last) + 1
    if (a >= 0xE000) surrogates()
    if (a < 0xD800 && b > 0xD800) { add(a, 0xD800); surrogates(); if (b > 0xE000) add(0xE000, b) } else add(a, b)
  }
  surrogates()
  return inv
}
const xor = (a, b) => {
  const s = new Set(a)
  for (const x of b) if (s.has(x)) s.delete(x); else s.add(x)
  return [...s].sort((x, y) => x - y)
}
const encInv = inv => { const out = []; let p = 0; for (const x of inv) { varint(out, x - p); p = x } return out }
const count = inv => { let n = 0; for (let i = 0; i < inv.length; i += 2) n += (inv[i + 1] ?? 0x110000) - inv[i]; return n }
const and = (a, b) => (count(a) + count(b) - count(xor(a, b))) / 2

const pva = read('PropertyValueAliases.txt').map(l => l.split(';').map(s => s.trim()))
const valid = p => { try { new RegExp(`\\p{${p}}`, 'u'); return true } catch { return false } }

// General categories: one partition of the code points.
const GCS = ['Lu', 'Ll', 'Lt', 'Lm', 'Lo', 'Mn', 'Mc', 'Me', 'Nd', 'Nl', 'No', 'Pc', 'Pd', 'Ps', 'Pe', 'Pi', 'Pf', 'Po', 'Sm', 'Sc', 'Sk', 'So', 'Zs', 'Zl', 'Zp', 'Cc', 'Cf', 'Cs', 'Co', 'Cn']
const gcSets = GCS.map(g => setOf(g))
const partition = sets => {
  const at = []
  sets.forEach((s, k) => { for (let i = 0; i < s.length; i += 2) at.push([s[i], s[i + 1], k]) })
  at.sort((x, y) => x[0] - y[0])
  let p = 0
  for (const [a, b] of at) { if (a !== p) throw new Error('hole at ' + p.toString(16)); p = b }
  if (p !== 0x110000) throw new Error('short partition')
  return at
}
const gcData = []
for (const [a, b, k] of partition(gcSets)) { const n = b - a; if (n < 8) gcData.push(k | n << 5); else { gcData.push(k); varint(gcData, n - 8) } }
const gcNames = []
for (const f of pva.filter(f => f[0] === 'gc')) {
  const code = f[1]
  const members = code === 'LC' ? ['Lu', 'Ll', 'Lt'] : code.length === 1 ? GCS.filter(g => g[0] === code) : [code]
  let mask = 0
  for (const m of members) mask += 2 ** GCS.indexOf(m)
  for (const n of new Set(f.slice(1))) if (valid(n)) gcNames.push([n, mask])
}

// Scripts: another partition, then per script the difference that makes Script_Extensions.
const scripts = pva.filter(f => f[0] === 'sc' && valid('sc=' + f[1]))
const scSets = scripts.map(f => setOf('sc=' + f[1]))
const covered = scSets.reduce((n, s) => n + count(s), 0)
let hole = -1
if (covered !== 0x110000) { let u = []; for (const s of scSets) u = xor(u, s); hole = scSets.length; const inv = xor(u, [0]); if (inv[inv.length - 1] !== 0x110000) inv.push(0x110000); scSets.push(inv[inv.length - 1] === 0x110000 && inv.length % 2 ? inv.slice(0, -1) : inv) }
const scData = []
for (const [a, b, k] of partition(scSets)) { scData.push(k); varint(scData, b - a) }
const scxData = [], scNames = []
scripts.forEach((f, k) => {
  const d = encInv(xor(setOf('scx=' + f[1]), scSets[k]))
  varint(scxData, d.length); scxData.push(...d)
  scNames.push([...new Set(f.slice(1))].join('|'))
})

// Binary properties: a union of categories, xor an earlier property, xor an inversion list.
const BIN = `ASCII|ASCII_Hex_Digit,AHex|Alphabetic,Alpha|Any|Assigned|Bidi_Control,Bidi_C|Bidi_Mirrored,Bidi_M|Case_Ignorable,CI|Cased|Changes_When_Casefolded,CWCF|Changes_When_Casemapped,CWCM|Changes_When_Lowercased,CWL|Changes_When_NFKC_Casefolded,CWKCF|Changes_When_Titlecased,CWT|Changes_When_Uppercased,CWU|Dash|Default_Ignorable_Code_Point,DI|Deprecated,Dep|Diacritic,Dia|Emoji|Emoji_Component,EComp|Emoji_Modifier,EMod|Emoji_Modifier_Base,EBase|Emoji_Presentation,EPres|Extended_Pictographic,ExtPict|Extender,Ext|Grapheme_Base,Gr_Base|Grapheme_Extend,Gr_Ext|Hex_Digit,Hex|IDS_Binary_Operator,IDSB|IDS_Trinary_Operator,IDST|ID_Continue,IDC|ID_Start,IDS|Ideographic,Ideo|Join_Control,Join_C|Logical_Order_Exception,LOE|Lowercase,Lower|Math|Noncharacter_Code_Point,NChar|Pattern_Syntax,Pat_Syn|Pattern_White_Space,Pat_WS|Quotation_Mark,QMark|Radical|Regional_Indicator,RI|Sentence_Terminal,STerm|Soft_Dotted,SD|Terminal_Punctuation,Term|Unified_Ideograph,UIdeo|Uppercase,Upper|Variation_Selector,VS|White_Space,space|XID_Continue,XIDC|XID_Start,XIDS`.split('|').map(s => s.split(','))
const order = BIN.slice().sort((a, b) => 0)
const binSets = [], binData = [], binNames = []
order.forEach((names, k) => {
  const set = setOf(names[0])
  if (!valid(names[names.length - 1])) throw new Error(names.join())
  let best = null
  for (let base = -1; base < k; base++) {
    const rest = base < 0 ? set : xor(set, binSets[base])
    let mask = 0, u = []
    GCS.forEach((g, i) => { if (and(gcSets[i], rest) * 2 > count(gcSets[i])) { mask += 2 ** i; u = xor(u, gcSets[i]) } })
    for (const [m, un] of [[mask, u], [0, []]]) {
      const d = encInv(xor(rest, un))
      if (!best || d.length + (m ? 4 : 0) < best.cost) best = { base, m, d, cost: d.length + (m ? 4 : 0) }
    }
  }
  binSets.push(set)
  binData.push(best.base + 1); varint(binData, best.m); varint(binData, best.d.length); binData.push(...best.d)
  binNames.push(names.join('|'))
})

// Case mappings as runs: start delta from the last run's start, count * 2 + (stride is 2), zigzag delta.
function runs(map) {
  const cps = [...map.keys()].sort((a, b) => a - b), out = []
  let p = 0, n = 0
  for (let i = 0; i < cps.length;) {
    const a = cps[i], d = map.get(a) - a
    let stride = cps[i + 1] === a + 2 ? 2 : 1, j = i + 1
    while (j < cps.length && cps[j] === cps[j - 1] + stride && map.get(cps[j]) - cps[j] === d) j++
    if (j === i + 1) stride = 1
    varint(out, a - p); varint(out, (j - i) * 2 + (stride - 1)); varint(out, zig(d))
    p = a; i = j; n++
  }
  return out
}
const fold = new Map(), upper = new Map()
for (const l of read('CaseFolding.txt')) { const [a, s, b] = l.split(';').map(s => s.trim()); if (s === 'C' || s === 'S') fold.set(parseInt(a, 16), parseInt(b, 16)) }
for (let c = 0; c < 0x10000; c++) {
  const s = String.fromCharCode(c), u = s.toUpperCase()
  if (u.length !== 1 || u === s) continue
  const d = u.charCodeAt(0)
  if (c >= 128 && d < 128) continue
  upper.set(c, d)
}

// Emoji sequences.
const seqs = [...read('emoji-sequences.txt'), ...read('emoji-zwj-sequences.txt')].map(l => l.split(';').map(s => s.trim()))
const by = new Map()
for (const [cps, type] of seqs) {
  if (!by.has(type)) by.set(type, [])
  if (cps.includes('..')) { const [a, b] = cps.split('..').map(x => parseInt(x, 16)); for (let c = a; c <= b; c++) by.get(type).push([c]) }
  else by.get(type).push(cps.split(' ').map(x => parseInt(x, 16)))
}
const inv = cps => { const o = []; for (const c of [...cps].sort((a, b) => a - b)) { if (o[o.length - 1] === c) o.pop(); else o.push(c); o.push(c + 1) } return o }
const check = (ok, what) => { if (!ok) throw new Error(what) }
const basic = by.get('Basic_Emoji')
const basicOne = inv(basic.filter(s => s.length === 1).map(s => s[0]))
const basicVs = basic.filter(s => s.length > 1); check(basicVs.every(s => s.length === 2 && s[1] === 0xFE0F), 'basic')
const basicTwo = inv(basicVs.map(s => s[0]))
const mods = by.get('RGI_Emoji_Modifier_Sequence')
const modBase = inv(new Set(mods.map(s => s[0])))
check(mods.every(s => s.length === 2 && s[1] >= 0x1F3FB && s[1] <= 0x1F3FF) && mods.length === count(modBase) * 5, 'modifiers')
const keycaps = by.get('Emoji_Keycap_Sequence'); check(keycaps.length === 12 && keycaps.every(s => s[1] === 0xFE0F && s[2] === 0x20E3), 'keycap')
const flags = by.get('RGI_Emoji_Flag_Sequence').flatMap(s => { check(s.length === 2, 'flag'); return s.map(c => c - 0x1F1E6 + 65) })
const tags = by.get('RGI_Emoji_Tag_Sequence').map(s => { check(s[0] === 0x1F3F4 && s.length === 7 && s[6] === 0xE007F, 'tag'); return s.slice(1, 6).map(c => c - 0xE0000) }).flat()
const zwj = by.get('RGI_Emoji_ZWJ_Sequence')
const alphabet = [...new Set(zwj.flat())].sort((a, b) => a - b); check(alphabet.length < 256, 'alphabet')
const codes = zwj.map(s => s.map(c => alphabet.indexOf(c))).sort((a, b) => { for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i]; return a.length - b.length })
const zwjData = []
let prev = []
for (const s of codes) { let k = 0; while (k < s.length && k < prev.length && s[k] === prev[k]) k++; check(k < 16 && s.length - k < 16, 'zwj'); zwjData.push(k << 4 | s.length - k, ...s.slice(k)); prev = s }

const bytes = (name, doc, data) => {
  let s = `/// ${doc}\npub const ${name}: [u8; ${data.length}] = b"`
  for (const b of data) s += b >= 32 && b < 127 && b !== 34 && b !== 92 ? String.fromCharCode(b) : '\\x' + b.toString(16).padStart(2, '0')
  total += data.length
  return s + '"\n'
}
let total = 0
let o = `/// Unicode 17 tables for regular expressions. Generated by tests/regexp/gen_regexp_unicode.mjs; don't edit.
///
/// A varint is little-endian base 128. An inversion list is the sorted code points where membership
/// flips, as varint differences.
namespace js.regexp.data

`
o += `pub const SCRIPTS: u64 = ${scripts.length}\n`
o += bytes('GC', 'A partition of all code points: category | length << 5, or length 0 and a varint of length - 8.', gcData)
o += `/// Every General_Category name with the mask of the categories it stands for: \`name=mask;\`.\npub const GC_NAMES: str = "${gcNames.map(([n, m]) => `${n}=${m};`).join('')}"\n`
o += bytes('SCRIPT', 'A partition of all code points: script index, varint length. An index past the names is no script.', scData)
o += bytes('SCRIPT_EXT', 'Per script: byte length, then the inversion list that turns Script into Script_Extensions by xor.', scxData)
o += `/// Script names by index: \`short|long;\`.\npub const SCRIPT_NAMES: str = "${scNames.join(';')};"\n`
o += bytes('BINARY', 'Per property: 1 + the property to start from (0: none), varint category mask to xor in, byte length, inversion list to xor in.', binData)
o += `/// Binary property names by index.\npub const BINARY_NAMES: str = "${binNames.join(';')};"\n`
o += bytes('FOLD', 'Simple case folding, as runs: varint start difference, varint count * 2 + (every other one), zigzag varint of target - source.', runs(fold))
o += bytes('UPPER', 'What Canonicalize does without the u or v flag, as runs like FOLD.', runs(upper))
o += bytes('BASIC_EMOJI', 'Basic_Emoji of one code point: an inversion list.', encInv(basicOne))
o += bytes('BASIC_EMOJI_VS', 'Basic_Emoji of a code point and U+FE0F: an inversion list of the first.', encInv(basicTwo))
o += bytes('MODIFIER_BASE', 'First code points of RGI_Emoji_Modifier_Sequence, before U+1F3FB..U+1F3FF: an inversion list.', encInv(modBase))
o += bytes('FLAGS', 'RGI_Emoji_Flag_Sequence as pairs of letters.', flags)
o += bytes('TAGS', 'RGI_Emoji_Tag_Sequence: five tag letters each, after U+1F3F4 and before U+E007F.', tags)
o += bytes('ZWJ_ALPHABET', 'The code points of RGI_Emoji_ZWJ_Sequence, as varint differences.', (() => { const r = []; let p = 0; for (const c of alphabet) { varint(r, c - p); p = c } return r })())
o += bytes('ZWJ', 'RGI_Emoji_ZWJ_Sequence, sorted: (length shared with the one before) << 4 | (new length), then alphabet indexes.', zwjData)
fs.writeFileSync(new URL('../../pkg/engine/js/regexp_data.blood', import.meta.url), o)
console.log(`${total} bytes of tables, ${gcNames.length} category names, ${scripts.length} scripts, hole ${hole}, ${zwj.length} zwj, fold ${fold.size}, upper ${upper.size}`)
