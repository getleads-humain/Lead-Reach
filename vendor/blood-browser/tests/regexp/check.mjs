import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'

const out = 'out/regexp/'
const stressFixtures = JSON.parse(readFileSync(new URL('./stress.json', import.meta.url), 'utf8'))
const cases = []
const fixedExpected = new Set()
const add = (p, f, x = '', start = 0, reps = 0) => cases.push({ p, f, x, start, reps })
const addFixedExpected = (c) => {
  assert.equal(typeof c.expected, 'string', 'fixed expectation missing')
  const test = { p: c.pattern, f: c.flags, x: c.input.repeat(c.repeat) + c.suffix, start: 0, reps: 0, expected: c.expected }
  fixedExpected.add(test)
  cases.push(test)
}
const addEngineOnly = ({ pattern, flags, input, repeat }) => {
  const x = input.repeat(repeat) + '!'
  assert.equal(x, 'a'.repeat(5000) + '!')
  cases.push({ p: pattern, f: flags, x, start: 0, reps: 0 })
}
function execute() {
  const buffers = cases.map(({ p, f, x, start, reps }) => {
    const b = Buffer.alloc(20 + 2 * (p.length + x.length + f.length))
    let i = b.writeUInt32LE(start)
    i = b.writeUInt32LE(reps, i)
    for (const s of [p, f, x]) {
      i = b.writeUInt32LE(s.length, i)
      i += b.write(s, i, 'utf16le')
    }
    return b
  })
  writeFileSync(out + 'cases', Buffer.concat(buffers))
  execFileSync(out + 'check', [out + 'cases', out + 'actual'], { timeout: 120000 })
  const results = readFileSync(out + 'actual', 'utf8').trimEnd().split('\n')
  assert.equal(results.length, cases.length)
  return results
}

function reference({ p, f, x, start }) {
  // Validate the actual flags before requesting indices and an explicit starting offset.
  let r
  try { r = new RegExp(p, f) } catch (e) {
    if (e instanceof SyntaxError) return 'E'
    throw e
  }
  r = new RegExp(p, f + (r.hasIndices ? '' : 'd') + (r.global || r.sticky ? '' : 'g'))
  r.lastIndex = start
  const m = r.exec(x)
  return m ? 'M ' + m.indices.flatMap(pair => pair ?? [-1, -1]).join(' ') : 'N'
}

function difficult() {
  // Fixed-oracle cases are declarative and never reach the Node reference engine.
  for (const c of stressFixtures.fixedExpectationCases) {
    addFixedExpected(c)
  }
  for (const [p, f, x, start] of [
    ['(?<=([ab]+)([bc]+))$', '', 'abc'],
    ['(?<=\\1(\\w+))r', '', 'hodor'],
    ['(?=(a+))a*b\\1', '', 'baabac'],
    ['(.*?)a(?!(a+)b\\2c)\\2(.*)', '', 'baaabaac'],
    ['(z)((a+)?(b+)?(c))*', '', 'zaacbbbcac'],
    ['(a*)*', '', 'aaa'], ['(a*){2,3}', '', 'aaa'], ['((a)?b){2,4}?', '', 'abb'],
    ['(?:|a){2,}a$', '', 'aa'], ['(a|ab)+?b\\1', '', 'aaba'],
    ['(?:(?<x>a)|(?<x>b))+\\k<x>', '', 'abb'], ['(?<x>a)|(?<x>b)', '', 'b'],
    ['(?<a>x)(?<a>y)', ''], ['(?:(?<a>a)|b)(?<a>c)', ''],
    ['(?<\\u{10400}>x)\\k<𐐀>', '', 'xx'], ['(?<é>.)\\k<é>', 'iu', 'σς'],
    ['\\2(a)(b)', 'u', 'ab'], ['[\\k](?<x>.)', '', 'kk'], ['\\k', '', 'k'],
    ['(?i-s:k.(?-i:a))', 'su', 'KxAKya'], ['(?i-:a)', '', 'A'], ['(?i-i:a)', ''],
    ['(?m:^.$)', 'u', 'a1\r\n😃\n'], ['\\b\\w+\\b', 'iu', ' Kſ_ß'],
    ['\\p{RGI_Emoji}+', 'v', '😃🇩🇪👩🏿‍🚀1️⃣👍🏼'], ['(?<=\\p{RGI_Emoji})a', 'v', '🇹🇼a'],
    ['[\\q{a|abc|ab|}]c', 'v', 'abc'], ['[\\q{abc|ab}&&\\q{AB|a}]', 'iv', 'abc'],
    ['[^\\q{a|}]', 'v'], ['[\\q{a|}]+', 'v', 'aaa'], ['[\\q{aa}--\\q{aa}]', 'v', 'aa'],
    ['[[\\p{L}&&\\p{ASCII}]--[AEIOU]]+', 'iv', 'aXyz'],
    ['\\p{scx=Hira}+', 'u', 'アーあ'], ['\\P{RGI_Emoji}', 'v'], ['\\p{Script=Greek}', 'u', 'ξ'],
    ['(𐐀)\\1', 'iu', '𐐨𐐀'], ['.', 'yu', '😀', 1], ['.', 'y', '😀', 1],
    ['\\uD83D\\uDE00+', 'u', '😀😀'], ['[\\uD800-\\uDFFF]+', 'u', '😀\ud800'],
    ['(a)?', 'g', 'a', 2], ['(?=a)+', '', 'a'], ['(?=a)+', 'u', 'a'],
    ['\\c0', '', '\\c0'], ['[\\c0]', '', '\x10'], ['\\400', '', ' 0'],
    ['[a-\\d]', '', '-'], ['[a-\\d]', 'u'], ['a{99999999999999999}', '', 'a'],
    ['a', 'dgimsuy', 'A'], ['a', 'dgimsvy', 'A'], ['a', 'vv'], ['a', 'uv'], ['', 'x'],
    ['.*?ab|x', '', 'y'.repeat(100) + 'x'], ['a*?ab|x', '', 'a'.repeat(90) + 'x'],
  ]) add(p, f, x, start)
  for (const f of ['iu', 'iv']) for (const x of ['a', 'A', '1', 'Å', '🄰']) {
    for (const p of ['\\P{Lowercase_Letter}', '[^\\p{Ll}]', '\\p{Uppercase}', '\\p{gc=LC}']) add(p, f, x)
  }
  for (const p of ['needle', '[a-z]+', '[^x]+', '\\s+', '.*x', '.*?x', 'x$']) {
    for (const c of [' ', 'a', 'ñ', 'ÿ', '\u2028', '😃']) add(p, '', c.repeat(105) + 'needlex')
  }
}

const seed = Number(process.argv[3] ?? 123456)
let rng = seed
function int(n) {
  rng ^= rng << 13
  rng ^= rng >>> 17
  rng ^= rng << 5
  return Math.floor((rng >>> 0) * n / 4294967296)
}
const pick = a => a[int(a.length)]
const repeat = (n, fn) => Array.from({ length: n }, fn).join('')
const atoms = ['a', 'b', 'A', 'ab', '.', '.', '\\s', '\\w', '\\d', '\\D', '[^b]', '[a-c]', '[ab]', '[]', '[^]', '\\1', '\\2', '\\0', 'ß', '😃', '\\uD800', '\\u{61}', '\\b', '\\B', '^', '$']
const groups = ['(', '(', '(?:', '(?=', '(?!', '(?<=', '(?<!', '(?i:', '(?-s:', '(?<n>']
const quant = ['', '', '', '', '*', '+', '?', '??', '*?', '+?', '{1,3}', '{2}', '{0,2}?', '{2,}']
function expr(depth) {
  return repeat(1 + int(3), () => {
    let a = depth && !int(4) ? pick(groups) + expr(depth - 1) + ')' : pick(atoms)
    if (!int(9)) a = pick(['\\k<n>', '[\\q{ab|a|}]', '[[a-c]--b]', '[a&&b]', '\\p{L}', '\\p{sc=Latn}', '\\c1', 'K'])
    return a + (/^(\^|\$|\\[bB])$/.test(a) ? '' : pick(quant)) + (!int(7) ? '|' : '')
  })
}
function random(n) {
  const alphabet = ['a', 'a', 'b', 'b', 'A', 'c', '0', ' ', '\n', 'é', '😃', '\ud800', '\udc00', 'K', 'ſ', '\0']
  const garbage = [...'aabc[]()^$.?+!|{}*,:=<>\\0123ui-dpmv&', ...alphabet]
  for (let i = 0; i < n; i++) {
    const f = pick(['','i','u','v','iu','iv','v','im','su','my','y','g','ms','iuy'])
    const x = repeat(int(10), () => pick(alphabet.slice(0, i % 2 ? 6 : alphabet.length)))
    const p = i % 5 ? expr(2) : repeat(int(35), () => pick(garbage))
    add(p, f, x, int(4) ? 0 : int(x.length + 2))
  }
}

// Orthogonal to grammar fuzzing: densely exercise quantifiers and captures on
// matching and near-miss inputs, including long Latin-1 SIMD scans.
function matrix() {
  const inputs = ['', 'a', 'Ab', 'ababa', 'bbb', 'babc', 'aaabbbc', 'caaaaab', 'ababba', '\na\n', 'éÀÿ', 'aa'.repeat(50) + 'b']
  for (const f of ['', 'i', 'u', 'g', 'v', 'smy']) {
    for (const atom of ['(a)', '(a(b)?)', '(?:a|b)', '(?:(a)|(b))', '(?=(.))a', '(?<x>[ab])', '([a-b])', '(.)', '(?:ab)', '(a?)']) {
      for (const q of ['', '?', '??', '*', '+', '*?', '+?', '{0,2}', '{2,3}?', '{2,}', '{5,2}']) {
        for (const tail of ['b', '$', '\\1', '(?<=a)b', '.*?c']) {
          for (const x of inputs) add(atom + q + tail, f, x)
        }
      }
    }
  }
  for (let c = 0; c < 256; c++) {
    const char = String.fromCharCode(c)
    const input = char.repeat(105) + '!'
    for (const p of ['[a-z]+', '[^a-z]+', '\\s+', '[\\x80-\\xff]*!', '.*!', '.*?!', '([\\w.]+)']) add(p, '', input)
  }
  // Ask the reference about every alias in the packed name tables.
  const source = readFileSync('pkg/engine/js/regexp_data.blood', 'utf8')
  const names = key => source.match(new RegExp(key + '_NAMES: str = "([^"]+)"'))[1].slice(0, -1).split(/[;|]/)
  const props = [...names('BINARY'), ...names('GC').map(s => s.split('=')[0])]
  for (const name of names('SCRIPT')) props.push('sc=' + name, 'scx=' + name)
  for (const name of props) {
    for (const x of ['\0aB0$@ \u0300ð😃', '\ud800亜アーवβKЁſ', '𐐀𒀀𓀀١\uFFFF']) add('\\p{' + name + '}+', 'u', x)
  }
}
function bench() {
  const reps = 100000
  const rows = [
    ['trim', /^\s+|\s+$/g, ' '.repeat(64) + 'the middle of a string' + '\t'.repeat(64)],
    ['comma split', /,/g, 'red,green,blue,'.repeat(10)],
    ['URL', /^(https?):\/\/([^/:]+)(?::(\d+))?(\/.*)?$/, 'https://example.com:8080/a/path?q=t'],
    ['email', /^[\w.+-]+@[\w-]+(?:\.[\w-]+)+$/, 'some.one+letters@example.co.uk'],
    ['HTML tag', /<([a-z]+)([^>]*)>/gi, '<section id="main"><h>Title</h><a href="/">home</a></section>'],
    ['template', /\{\{\s*([\w.]+)\s*\}\}/g, 'Hello {{ user.name }}, you have {{count}} messages.'],
    ['date', /^(\d{4})-(\d{2})-(\d{2})$/, '2026-03-16'],
    ['letters', /[a-z]+/, 'a'.repeat(2048)], ['dot', /.*x/, 'a'.repeat(2048) + 'x'],
    ['spaces', /\s+/, ' '.repeat(2048)],
  ]
  for (const [, r, x] of rows) add(r.source, r.flags, x, 0, reps)
  const times = execute()
  console.log('ns/input, 100000 iterations, Blood / Node', process.version)
  rows.forEach(([label, r, x], i) => {
    const run = n => {
      let sum = 0
      for (let j = 0; j < n; j++) {
        r.lastIndex = 0
        for (let m; (m = r.exec(x));) {
          sum += m.index + m[0].length
          if (!r.global) break
        }
      }
      return sum
    }
    run(5000)
    const t = process.hrtime.bigint()
    const sum = run(reps)
    const ns = Number(process.hrtime.bigint() - t)
    const [blood, check] = times[i].split(' ').map(Number)
    assert.equal(check, sum)
    console.log(label, Math.round(blood / reps), Math.round(ns / reps))
  })
}
if (process.argv[2] === 'bench') bench()
else if (process.argv[2] === 'fuzz') fuzz(Number(process.argv[4] ?? 50000))
else {
  difficult()
  const hand = cases.length
  if (process.argv[2] === 'matrix') matrix()
  else random(Number(process.argv[2] ?? 20000))
  const actual = execute()
  let bad = 0, errors = 0, matched = 0
  cases.forEach((c, i) => {
    const want = fixedExpected.has(c) ? c.expected : reference(c)
    if (want === 'E') errors++
    if (want.startsWith('M')) matched++
    if (want !== actual[i] && ++bad <= 25) console.log(i, JSON.stringify(c), 'expected', want, 'got', actual[i])
  })
  console.log(process.version, { seed, hand, total: cases.length, errors, matched, bad })
  if (bad) process.exitCode = 1
}

// No reference engine in this mode: try hostile cases that may be impractical to
// run without a budget, as well as arbitrary UTF-16, malformed syntax and deep trees.
function fuzz(n) {
  random(n)
  const unit = () => String.fromCharCode(int(65536))
  for (let i = 0; i < n; i++) {
    const f = pick(['', 'u', 'v', 'iv', 'iu', 'i', 'smy'])
    const x = repeat(int(90), () => int(2) ? unit() : pick('ab0\n'))
    const pieces = ['[', ']', '&&', '--', '^', '\\', '\\q{', '|', '}', '(', ')', '\\1', '*', '{2,}', '+?', '(?=', '\\u', '[a-z]', '\\c', '\\x', 'a', 'b', '.', '(?<', '(?<=', '(?i:']
    const p = repeat(int(55), () => int(2) ? unit() : pick(pieces))
    add(p, f, x, int(x.length + 1))
  }
  for (const n of [32, 500, 999, 1000, 1001, 20000]) {
    for (const [open, close] of [['(', ')'], ['(?=', ')'], ['[', ']'], ['(', ')?'], ['(?:', ')+']]) {
      add(open.repeat(n) + 'a' + close.repeat(n), 'v', 'a')
    }
  }
  // Deliberately costly vectors are declarative engine-only data. Do not pass
  // them to the Node reference engine: this mode verifies Blood's bounded path.
  for (const stress of stressFixtures.engineOnlyFuzzCases) addEngineOnly(stress)
  add('a'.repeat(1048577), '', 'a')
  add('()'.repeat(65536), 'u', '')
  const results = execute()
  assert(!results.some(x => x.startsWith('utf16=')), 'input widths differ')
  console.log('fuzz', { seed, total: cases.length, refused: results.filter(x => x === 'E').length, budget: results.filter(x => x === 'B').length })
}
