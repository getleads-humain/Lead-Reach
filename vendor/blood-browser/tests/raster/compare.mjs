// Draws random scenes with Chrome's software canvas 2D and with pkg/raster, and reports how far
// apart the pixels are, by kind of scene.
//
//   blood build raster.probe.main -o /tmp/probe
//   node tests/raster/compare.mjs /tmp/probe [--n 40] [--seed 1] [--only fill,stroke] [--save DIR]
import { execFile, execFileSync } from 'node:child_process'
import { promisify } from 'node:util'
import { writeFileSync, readFileSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePng } from './png.mjs'

const args = process.argv.slice(2)
const probe = args[0]
const opt = (name, d) => { const i = args.indexOf('--' + name); return i < 0 ? d : args[i + 1] }
const N = +opt('n', 40), SEED = +opt('seed', 1), ONLY = opt('only', '').split(',').filter(Boolean), SAVE = opt('save', '')

let state = SEED >>> 0
const rnd = () => { state = (state + 0x6D2B79F5) >>> 0; let t = state; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const f = Math.fround
const R = (a, b) => f(+(a + rnd() * (b - a)).toFixed(3))
const I = (a, b) => Math.floor(a + rnd() * (b - a + 1))
const pick = xs => xs[I(0, xs.length - 1)]
const W = 160, H = 160

const color = (opaque = rnd() < 0.5) => [I(0, 255), I(0, 255), I(0, 255), opaque ? 255 : I(1, 254)]
const pt = () => [R(-10, W + 10), R(-10, H + 10)]
function shape(kind = pick(['poly', 'poly', 'quad', 'cubic', 'mixed', 'star'])) {
  const p = [['M', ...pt()]]
  if (kind === 'star') {
    const cx = W / 2, cy = H / 2, r = R(30, 75), n = pick([5, 7, 9]), a0 = R(0, 6)
    p.length = 0
    for (let i = 0; i < n; i++) { const a = a0 + i * 2 * Math.PI * 2 / n; p.push([i ? 'L' : 'M', f(cx + r * Math.cos(a)), f(cy + r * Math.sin(a))]) }
    return [...p, ['Z']]
  }
  const n = I(2, 6)
  for (let i = 0; i < n; i++) {
    const k = kind === 'mixed' ? pick(['L', 'Q', 'C']) : { poly: 'L', quad: 'Q', cubic: 'C' }[kind]
    if (k === 'L') p.push(['L', ...pt()])
    if (k === 'Q') p.push(['Q', ...pt(), ...pt()])
    if (k === 'C') p.push(['C', ...pt(), ...pt(), ...pt()])
  }
  if (rnd() < 0.7) p.push(['Z'])
  return p
}
const rectPath = (x, y, w, h) => [['M', x, y], ['L', f(x + w), y], ['L', f(x + w), f(y + h)], ['L', x, f(y + h)], ['Z']]
const all = rectPath(0, 0, W, H)
const stops = (n = I(2, 5), opaque) => {
  const at = Array.from({ length: n }, () => R(0, 1)).sort((a, b) => a - b)
  if (rnd() < 0.6) { at[0] = 0; at[n - 1] = 1 }
  return at.map(t => [t, color(opaque)])
}
const solid = c => ({ k: 'solid', c: c ?? color() })
const bg = () => ({ op: 'rect', r: [0, 0, W, H], c: rnd() < 0.7 ? [255, 255, 255, 255] : color(true) })
const affine = () => { const a = R(-3, 3), s = R(0.4, 2.2), t = R(0.4, 2.2), k = R(-0.4, 0.4); const m = [Math.cos(a) * s, Math.sin(a) * s, -Math.sin(a) * t + k, Math.cos(a) * t]; const c = [W / 2, H / 2]; return [...m.map(f), f(c[0] - m[0] * c[0] - m[2] * c[1]), f(c[1] - m[1] * c[0] - m[3] * c[1])] }
const pen = (w = R(0.3, 24)) => ({ w, cap: pick(['butt', 'round', 'square']), join: pick(['miter', 'round', 'bevel']), miter: pick([1, 4, 10]), dash: [], off: 0 })
const MODES = ['source-over', 'source-atop', 'destination-over', 'destination-out', 'xor', 'lighter', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity']

// Each answers a list of operations; `toText` and `run` below give them to the two sides.
const KINDS = {
  'rect-solid': () => [bg(), ...Array.from({ length: 6 }, () => ({ op: 'rect', r: [I(-10, 150), I(-10, 150), I(1, 90), I(1, 90)], c: color() }))],
  'rect-part': () => [bg(), ...Array.from({ length: 6 }, () => ({ op: 'rect', r: [R(-10, 150), R(-10, 150), R(0.2, 90), R(0.2, 90)], c: color() }))],
  'fill': () => [bg(), { op: 'path', p: shape() }, { op: 'fill', rule: pick(['nonzero', 'evenodd']), blend: 'source-over', s: solid(color(rnd() < 0.7)) }],
  'fill-small': () => [bg(), ...Array.from({ length: 12 }, () => { const x = R(0, 145), y = R(0, 145); const q = () => [f(x + R(0, 14)), f(y + R(0, 14))]; return [{ op: 'path', p: [['M', ...q()], ['Q', ...q(), ...q()], ['L', ...q()], ['C', ...q(), ...q(), ...q()], ['Z']] }, { op: 'fill', rule: 'nonzero', blend: 'source-over', s: solid([0, 0, 0, 255]) }] }).flat()],
  'stroke': () => [bg(), { op: 'path', p: shape(pick(['poly', 'quad', 'cubic', 'mixed'])) }, { op: 'stroke', pen: pen(), blend: 'source-over', s: solid(color(rnd() < 0.7)) }],
  'stroke-thin': () => [bg(), { op: 'path', p: shape(pick(['poly', 'cubic'])) }, { op: 'stroke', pen: pen(pick([0.25, 0.5, 1, 1, 1.5, 2])), blend: 'source-over', s: solid([0, 0, 0, 255]) }],
  'dash': () => [bg(), { op: 'path', p: shape(pick(['poly', 'cubic'])) }, { op: 'stroke', pen: { ...pen(R(1, 8)), dash: Array.from({ length: I(1, 4) }, () => R(1, 20)), off: R(-20, 20) }, blend: 'source-over', s: solid([0, 0, 0, 255]) }],
  'linear': () => [bg(), { op: 'path', p: rnd() < 0.5 ? all : shape() }, { op: 'fill', rule: 'nonzero', blend: 'source-over', s: { k: 'linear', g: [...pt(), ...pt()], stops: stops() } }],
  'radial': () => [bg(), { op: 'path', p: all }, { op: 'fill', rule: 'nonzero', blend: 'source-over', s: { k: 'radial', g: (() => { const c = pt(); return rnd() < 0.5 ? [...c, 0, ...c, R(10, 120)] : [...pt(), R(0, 50), ...pt(), R(0, 90)] })(), stops: stops() } }],
  'conic': () => [bg(), { op: 'path', p: all }, { op: 'fill', rule: 'nonzero', blend: 'source-over', s: { k: 'conic', g: [R(-3, 3), ...pt()], stops: stops() } }],
  'transform': () => [bg(), { op: 'save' }, { op: 'concat', m: affine() }, { op: 'path', p: shape() }, { op: 'fill', rule: 'nonzero', blend: 'source-over', s: solid(color(true)) }, { op: 'stroke', pen: pen(R(1, 9)), blend: 'source-over', s: solid(color(true)) }, { op: 'restore' }],
  'clip': () => [bg(), { op: 'save' }, { op: 'path', p: shape() }, { op: 'clip', rule: 'nonzero' }, ...(rnd() < 0.5 ? [{ op: 'path', p: shape() }, { op: 'clip', rule: 'evenodd' }] : []), { op: 'path', p: rnd() < 0.5 ? all : shape() }, { op: 'fill', rule: 'nonzero', blend: 'source-over', s: solid(color(true)) }, { op: 'restore' }],
  'clip-rect': () => [bg(), { op: 'save' }, { op: 'path', p: rectPath(R(0, 60), R(0, 60), R(5, 90), R(5, 90)) }, { op: 'clip', rule: 'nonzero' }, { op: 'path', p: shape() }, { op: 'fill', rule: 'nonzero', blend: 'source-over', s: solid(color(true)) }, { op: 'restore' }],
  'blend': () => [bg(), { op: 'path', p: all }, { op: 'fill', rule: 'nonzero', blend: 'source-over', s: { k: 'linear', g: [0, 0, W, 40], stops: stops(4, true) } }, { op: 'path', p: rnd() < 0.5 ? all : shape() }, { op: 'fill', rule: 'nonzero', blend: pick(MODES), s: rnd() < 0.5 ? solid() : { k: 'linear', g: [0, 0, 30, H], stops: stops(4) } }],
  'image-1to1': () => [bg(), { op: 'picture', kind: I(0, 2), w: 50, h: 40 }, { op: 'image', s: [0, 0, 50, 40], d: [I(-10, 120), I(-10, 120), 50, 40], q: 'low', a: 1 }],
  'image-up': () => [bg(), { op: 'picture', kind: I(0, 2), w: 24, h: 20 }, { op: 'image', s: [0, 0, 24, 20], d: [I(0, 20), I(0, 20), I(40, 140), I(40, 140)], q: pick(['low', 'medium']), a: 1 }],
  'image-cubic': () => [bg(), { op: 'picture', kind: I(0, 2), w: 24, h: 20 }, { op: 'image', s: [0, 0, 24, 20], d: [I(0, 20), I(0, 20), I(40, 140), I(40, 140)], q: 'high', a: 1 }],
  'image-nearest': () => [bg(), { op: 'picture', kind: I(0, 2), w: 24, h: 20 }, { op: 'image', s: [0, 0, 24, 20], d: [I(0, 20), I(0, 20), I(10, 140), I(10, 140)], q: 'nearest', a: 1 }],
  'image-down': () => [bg(), { op: 'picture', kind: I(0, 1), w: 300, h: 260 }, { op: 'image', s: [0, 0, 300, 260], d: [I(0, 20), I(0, 20), I(20, 140), I(20, 140)], q: 'medium', a: 1 }],
  'image-turned': () => [bg(), { op: 'picture', kind: I(0, 2), w: 60, h: 50 }, { op: 'save' }, { op: 'concat', m: affine() }, { op: 'image', s: [0, 0, 60, 50], d: [50, 55, 60, 50], q: 'low', a: R(0.3, 1) }, { op: 'restore' }],
  'layer-blur': () => [bg(), { op: 'push', a: 1, blend: 'source-over', filters: [['blur', R(0.5, 12)]] }, { op: 'path', p: shape() }, { op: 'fill', rule: 'nonzero', blend: 'source-over', s: solid(color(true)) }, { op: 'pop' }],
}

function toText(o) {
  const src = s => s.k === 'solid' ? ['solid', ...s.c] : ['c-' + s.k, ...s.g, s.stops.length, ...s.stops.flatMap(([t, c]) => [t, ...c])]
  switch (o.op) {
    case 'rect': return ['rect', ...o.r, ...o.c]
    case 'path': return ['path', o.p.length, ...o.p.flat()]
    case 'fill': return ['fill', o.rule, o.blend, ...src(o.s)]
    case 'stroke': return ['stroke', o.pen.w, o.pen.cap, o.pen.join, o.pen.miter, o.pen.dash.length, ...o.pen.dash, o.pen.off, o.blend, ...src(o.s)]
    case 'clip': return ['clip', o.rule]
    case 'concat': return ['concat', ...o.m]
    case 'picture': return ['picture', o.kind, o.w, o.h]
    case 'image': return ['image', ...o.s, ...o.d, o.q, o.a, 'source-over']
    case 'push': return ['push', o.a, o.blend, o.filters.length, ...o.filters.flat()]
    default: return [o.op]
  }
}

// Runs inside the page.
function page(scenes) {
  const css = c => `rgba(${c[0]},${c[1]},${c[2]},${c[3] / 255})`
  const parts = []
  for (const s of scenes) {
    const cv = document.createElement('canvas'); cv.width = s.w; cv.height = s.h
    const g = cv.getContext('2d', { willReadFrequently: true })
    let pic
    const src = (g, s) => {
      if (s.k === 'solid') return css(s.c)
      const q = s.g, r = s.k === 'linear' ? g.createLinearGradient(...q) : s.k === 'radial' ? g.createRadialGradient(...q) : g.createConicGradient(...q)
      for (const [t, c] of s.stops) r.addColorStop(t, css(c))
      return r
    }
    let c = g
    for (const o of s.ops) {
      if (o.op === 'rect') { c.fillStyle = css(o.c); c.fillRect(...o.r) }
      if (o.op === 'path') { c.beginPath(); for (const [k, ...a] of o.p) k === 'M' ? c.moveTo(...a) : k === 'L' ? c.lineTo(...a) : k === 'Q' ? c.quadraticCurveTo(...a) : k === 'C' ? c.bezierCurveTo(...a) : c.closePath() }
      if (o.op === 'fill') { c.globalCompositeOperation = o.blend; c.fillStyle = src(c, o.s); c.fill(o.rule); c.globalCompositeOperation = 'source-over' }
      if (o.op === 'stroke') { c.lineWidth = o.pen.w; c.lineCap = o.pen.cap; c.lineJoin = o.pen.join; c.miterLimit = o.pen.miter; c.setLineDash(o.pen.dash); c.lineDashOffset = o.pen.off; c.strokeStyle = src(c, o.s); c.stroke() }
      if (o.op === 'save') c.save()
      if (o.op === 'restore') c.restore()
      if (o.op === 'concat') c.transform(...o.m)
      if (o.op === 'clip') c.clip(o.rule)
      if (o.op === 'picture') {
        pic = document.createElement('canvas'); pic.width = o.w; pic.height = o.h
        const p = pic.getContext('2d', { willReadFrequently: true }), d = p.createImageData(o.w, o.h)
        for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) {
          const i = (y * o.w + x) * 4, on = ((x >> 2) + (y >> 2)) % 2 === 0
          let q = [(x * 7 + y * 3) % 256, (x * y) % 256, on ? 220 : 30, 255]
          if (o.kind === 1) q = on ? [255, 255, 255, 255] : [0, 0, 0, 255]
          if (o.kind === 2 && !on) q = [0, 0, 0, 0]
          d.data.set(q, i)
        }
        p.putImageData(d, 0, 0)
      }
      if (o.op === 'image') { c.imageSmoothingEnabled = o.q !== 'nearest'; if (o.q !== 'nearest') c.imageSmoothingQuality = o.q; c.globalAlpha = o.a; c.drawImage(pic, ...o.s, ...o.d); c.globalAlpha = 1 }
      if (o.op === 'push') c.filter = o.filters.map(([k, v]) => `${k}(${v}px)`).join(' ')
      if (o.op === 'pop') c.filter = 'none'
    }
    const d = g.getImageData(0, 0, s.w, s.h).data
    // getImageData is straight RGBA. The probe exports premultiplied RGBA.
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 255) continue
      for (let k = 0; k < 3; k++) d[i + k] = Math.round(d[i + k] * d[i + 3] / 255)
    }
    let b = ''; for (let i = 0; i < d.length; i += 8192) b += String.fromCharCode(...d.subarray(i, i + 8192))
    parts.push(btoa(b))
  }
  document.body.textContent = 'PIXELS' + parts.join(' ') + 'END'
}

export async function chrome(html, extra = []) {
  const dir = mkdtempSync(join(tmpdir(), 'raster-'))
  try {
    writeFileSync(join(dir, 'p.html'), html)
    const { stdout } = await promisify(execFile)('google-chrome', ['--headless', '--no-sandbox', '--disable-gpu', '--disable-lcd-text', '--font-render-hinting=slight', `--user-data-dir=${dir}/u`, ...extra, '--dump-dom', `file://${dir}/p.html`], { maxBuffer: 1 << 30 })
    return stdout
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 5 }) }
}

const scenes = []
for (const [kind, make] of Object.entries(KINDS)) {
  if (ONLY.length && !ONLY.includes(kind)) continue
  for (let i = 0; i < N; i++) { state = (SEED * 7919 + i * 104729 + [...kind].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) >>> 0; scenes.push({ kind, w: W, h: H, ops: make() }) }
}
const dir = mkdtempSync(join(tmpdir(), 'raster-'))
writeFileSync(join(dir, 'in'), scenes.map(s => ['size', s.w, s.h].join(' ') + '\n' + s.ops.map(o => toText(o).join(' ')).join('\n')).join('\n') + '\n')
execFileSync(probe, [join(dir, 'in'), join(dir, 'out')], { stdio: 'inherit' })
const mine = readFileSync(join(dir, 'out'))
// Four Chromes at a time, each with every fourth batch.
const theirs = [], SIZE = 60
const batch = async i => {
  const dom = await chrome(`<!doctype html><body><script>(${page})(${JSON.stringify(scenes.slice(i, i + SIZE))})</script>`)
  dom.slice(dom.indexOf('PIXELS', dom.indexOf('</script>')) + 6, dom.lastIndexOf('END')).split(' ').forEach((t, k) => { theirs[i + k] = Buffer.from(t, 'base64') })
}
await Promise.all([0, 1, 2, 3].map(async k => { for (let i = k * SIZE; i < scenes.length; i += 4 * SIZE) await batch(i) }))
if (SAVE) mkdirSync(SAVE, { recursive: true })
const table = {}
let at = 0, total = 0, max = 0
scenes.forEach((s, i) => {
  const n = s.w * s.h * 4, a = mine.subarray(at, at + n), b = theirs[i]
  at += n
  if (a.length !== n || b?.length !== n) throw Error(`Invalid output for scene ${i}`)
  let sum = 0, worst = 0, off = 0, bad = 0
  for (let p = 0; p < n; p += 4) {
    let d = 0
    for (let k = 0; k < 4; k++) d = Math.max(d, Math.abs(a[p + k] - b[p + k]))
    sum += d; worst = Math.max(worst, d); if (d > 1) off++; if (d > 16) bad++
  }
  total += sum; max = Math.max(max, worst)
  const t = table[s.kind] ??= { scenes: 0, mean: 0, worst: 0, 'over 1 (%)': 0, 'over 16 (%)': 0, at: -1 }
  t.scenes++; t.mean += sum / (n / 4); t['over 1 (%)'] += off / (n / 4) * 100; t['over 16 (%)'] += bad / (n / 4) * 100
  if (worst > t.worst) { t.worst = worst; t.at = i % N }
  if (SAVE) {
    const diff = Buffer.alloc(n)
    for (let p = 0; p < n; p += 4) { for (let k = 0; k < 3; k++) diff[p + k] = Math.min(255, Math.abs(a[p + k] - b[p + k]) * 8); diff[p + 3] = 255 }
    const wide = Buffer.alloc(n * 3)
    for (let y = 0; y < s.h; y++) [a, b, diff].forEach((im, k) => im.copy(wide, (y * s.w * 3 + k * s.w) * 4, y * s.w * 4, (y + 1) * s.w * 4))
    writePng(join(SAVE, `${s.kind}-${i % N}.png`), s.w * 3, s.h, wide)
  }
})
for (const t of Object.values(table)) for (const k of ['mean', 'over 1 (%)', 'over 16 (%)']) t[k] = +(t[k] / t.scenes).toFixed(3)
console.table(table)
if (!at || at !== mine.length) throw Error('Invalid scene count or probe output')
console.log(`${scenes.length} scenes; max-channel absolute error per pixel: mean ${(4 * total / at).toFixed(4)}, worst ${max}`)
rmSync(dir, { recursive: true, force: true })
