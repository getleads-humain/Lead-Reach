// PNG in and out, with nothing but zlib. Pixels are 8-bit RGBA in one Buffer.
import zlib from 'node:zlib';

const SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const CH = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

export function decode(buf) {
  if (buf.length < 8 || !buf.subarray(0, 8).equals(SIG)) throw new Error('not a PNG');
  let p = 8, w = 0, h = 0, depth = 0, type = 0, inter = 0, plte = null, trns = null;
  const idat = [];
  while (p + 8 <= buf.length) {
    const len = buf.readUInt32BE(p), kind = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len);
    if (kind === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); depth = d[8]; type = d[9]; inter = d[12]; }
    else if (kind === 'PLTE') plte = d;
    else if (kind === 'tRNS') trns = d;
    else if (kind === 'IDAT') idat.push(d);
    else if (kind === 'IEND') break;
    p += 12 + len;
  }
  if (inter) throw new Error('interlaced PNG');
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const ch = CH[type], bpp = Math.max(1, (ch * depth) >> 3), stride = Math.ceil((w * ch * depth) / 8);
  if (raw.length < (stride + 1) * h) throw new Error('PNG data too short');
  // Grayscale and truecolor tRNS store one exact color key in 16-bit fields.
  const key = trns && (type === 0 || type === 2)
    ? Array.from({ length: ch }, (_, k) => trns.readUInt16BE(k * 2)) : null;
  const out = Buffer.alloc(w * h * 4);
  let prev = Buffer.alloc(stride);
  for (let y = 0, q = 0; y < h; y++) {
    const f = raw[q++], cur = raw.subarray(q, q + stride);
    q += stride;
    if (f === 1) for (let i = bpp; i < stride; i++) cur[i] = cur[i] + cur[i - bpp];
    else if (f === 2) for (let i = 0; i < stride; i++) cur[i] = cur[i] + prev[i];
    else if (f === 3) for (let i = 0; i < stride; i++) cur[i] = cur[i] + (((i >= bpp ? cur[i - bpp] : 0) + prev[i]) >> 1);
    else if (f === 4) for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
      cur[i] = cur[i] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
    }
    let o = y * w * 4;
    if (depth === 8 && type === 6) { cur.copy(out, o); }
    else if (depth === 8 && type === 2 && !key) for (let i = 0; i < stride; i += 3, o += 4) { out[o] = cur[i]; out[o + 1] = cur[i + 1]; out[o + 2] = cur[i + 2]; out[o + 3] = 255; }
    else for (let x = 0; x < w; x++, o += 4) {
      const sample = (k) => depth === 16 ? cur.readUInt16BE((x * ch + k) * 2) : depth === 8 ? cur[x * ch + k]
        : (cur[(x * depth) >> 3] >> (8 - depth - ((x * depth) & 7))) & ((1 << depth) - 1);
      const s = (k) => depth === 16 ? sample(k) >> 8 : sample(k);
      if (type === 3) { const i = s(0); out[o] = plte[i * 3]; out[o + 1] = plte[i * 3 + 1]; out[o + 2] = plte[i * 3 + 2]; out[o + 3] = trns && i < trns.length ? trns[i] : 255; }
      else if (type === 0 || type === 4) { const g = depth < 8 ? Math.round(s(0) * 255 / ((1 << depth) - 1)) : s(0); out[o] = out[o + 1] = out[o + 2] = g; out[o + 3] = type === 4 ? s(1) : 255; }
      else { out[o] = s(0); out[o + 1] = s(1); out[o + 2] = s(2); out[o + 3] = type === 6 ? s(3) : 255; }
      if (key && key.every((value, k) => sample(k) === value)) out[o + 3] = 0;
    }
    prev = cur;
  }
  return { w, h, data: out };
}

function chunk(kind, d) {
  const b = Buffer.alloc(12 + d.length);
  b.writeUInt32BE(d.length, 0); b.write(kind, 4, 'latin1'); d.copy(b, 8);
  b.writeUInt32BE(zlib.crc32(b.subarray(4, 8 + d.length)) >>> 0, 8 + d.length);
  return b;
}

export function encode({ w, h, data }) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { data.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); }
  const ih = Buffer.alloc(13);
  ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([SIG, chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 3 })), chunk('IEND', Buffer.alloc(0))]);
}
