// Just enough PNG for the raster tests: 8-bit RGB(A), no interlacing.
import { deflateSync, inflateSync, crc32 } from 'node:zlib'
import { writeFileSync } from 'node:fs'

export function writePng(path, w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h)
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4)
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(crc32(b)); return Buffer.concat([l, b, c]) }
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head.set([8, 6, 0, 0, 0], 8)
  writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]))
}

export function readPng(b) {
  let at = 8, w, h, type; const parts = []
  while (at < b.length) {
    const n = b.readUInt32BE(at), t = b.toString('latin1', at + 4, at + 8), d = b.subarray(at + 8, at + 8 + n)
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); type = d[9] }
    if (t === 'IDAT') parts.push(d)
    at += n + 12
  }
  const ch = type === 6 ? 4 : 3, raw = inflateSync(Buffer.concat(parts)), line = w * ch, px = Buffer.alloc(w * h * 4, 255), prev = Buffer.alloc(line), cur = Buffer.alloc(line)
  for (let y = 0; y < h; y++) {
    const f = raw[y * (line + 1)]
    for (let i = 0; i < line; i++) {
      const a = i >= ch ? cur[i - ch] : 0, u = prev[i], c = i >= ch ? prev[i - ch] : 0
      let p = 0
      if (f === 1) p = a; else if (f === 2) p = u; else if (f === 3) p = (a + u) >> 1
      else if (f === 4) { const q = a + u - c, x = Math.abs(q - a), z = Math.abs(q - u), v = Math.abs(q - c); p = x <= z && x <= v ? a : z <= v ? u : c }
      cur[i] = raw[y * (line + 1) + 1 + i] + p
    }
    for (let x = 0; x < w; x++) for (let k = 0; k < ch; k++) px[(y * w + x) * 4 + k] = cur[x * ch + k]
    cur.copy(prev)
  }
  return { w, h, px }
}
