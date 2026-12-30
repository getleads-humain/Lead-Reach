// Run the same scripts through jsprobe (the test262 driver) and Node. No
// injected harness: exercise the interpreter's actual constructors and methods.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

function exercise(pattern, flags, text, start) {
  // The host Node process shares a realm between cases; jsprobe starts fresh.
  /(?:)/.exec('')
  let re = new RegExp(pattern, flags)
  re.lastIndex = start
  let m = re.exec(text)
  let result = [re.source, re.flags, re.lastIndex, m, m && m.index, m && m.groups, m && m.indices, m && m.indices && m.indices.groups]
  let statics = [RegExp.lastMatch, RegExp.lastParen, RegExp.$1, RegExp.leftContext, RegExp.rightContext]
  re.lastIndex = start
  let ok = re.test(text)
  let search = text.search(re)
  let after = re.lastIndex
  let match = text.match(re)
  let split = text.split(re)
  let limited = text.split(re, 3)
  let sub = text.replace(re, "<$&;$$;$1;$01;$10;$0;$2;$99;$<name>;$';$" + "\x60>")
  let callback = text.replace(re, (s) => "[" + s + "]")
  let all = null
  let iter = null
  if (re.global) {
    all = text.replaceAll(re, "#")
    re.lastIndex = start
    let it = text.matchAll(re)
    iter = [it.next(), it.next(), it.next()]
  }
  return JSON.stringify([result, statics, ok, search, after, match, split, limited, sub, callback, all, iter, RegExp.escape(text)])
}

const cases = []
for (const pattern of ['.', 'a+', '(b)?(a*)', '(?<name>a)|(?<name>b)', '(^|a)b', '(?<=a)b', 'a(?=b)', '(?=a)', '\\s+', '[0-9]+', 'a/b', '(a)\\1', '()', '[^b]*?', '[$\\/]', '(?:a|ab)+', 'a\\n']) {
  for (const flags of ['', 'g', 'gd', 'gui', 'y', 'gy', 'dvy', 'gms']) {
    for (const text of ['', 'ab', 'aaab12ab', 'a\n/ $', 'BAba', '😀a😀', '42 12', 'aba', ' a/ba', 'x-y!']) {
      for (const start of [0, 2]) cases.push([pattern, flags, text, start])
    }
  }
}
const dir = mkdtempSync(join(tmpdir(), 'rx-probe-'))
try {
  const manifest = join(dir, 'manifest')
  let bad = 0
  for (let k = 0; k < cases.length; k += 100) {
    const batch = cases.slice(k, k + 100)
    const paths = batch.map((args, i) => {
      const file = join(dir, String(i) + '.js')
      writeFileSync(file, exercise.toString() + '\nexercise(' + args.map(x => JSON.stringify(x)).join(',') + ');')
      return file + '\teval\t\t\tsync\n'
    })
    writeFileSync(manifest, paths.join(''))
    const lines = execFileSync('out/jsprobe', [manifest], { encoding: 'utf8', timeout: 10000 }).trimEnd().split('\n')
    assert.equal(lines.length, batch.length)
    for (let i = 0; i < batch.length; i++) {
      const want = 'result: ' + exercise(...batch[i])
      const got = JSON.parse(lines[i].split('\t')[1])
      if (want !== got && ++bad <= 5) console.log(batch[i], '\nexpected', want, '\ngot     ', got)
    }
  }
  console.log(process.version, { total: cases.length, bad })
  if (bad) process.exitCode = 1
} finally {
  rmSync(dir, { recursive: true, force: true })
}
