'use strict';
// Exact sums and half precision are worked out here with BigInt where Node has no built-in.
module.exports = ({ groups, add, num, int, pick, rnd, r64, hex, fromBits }) => {
  const f1 = ['exp', 'expm1', 'log', 'log1p', 'log2', 'log10', 'cbrt', 'sinh', 'cosh', 'tanh', 'asinh', 'acosh', 'atanh', 'asin', 'acos', 'atan', 'sin', 'cos', 'tan', 'round', 'fround'];
  const arg = () => { switch (int(9)) { case 0: return num(); case 1: return rnd() * 2 - 1; case 2: return (rnd() - 0.5) * 20; case 3: return (rnd() - 0.5) * 1500; case 4: return rnd() * 10;
    case 5: return fromBits(r64()); case 6: return (int(4000) - 2000) * Math.PI / 4 + (int(3) - 1) * rnd() * 1e-9; case 7: return 1 + (rnd() - 0.5) * 10 ** -int(16); default: return (rnd() - 0.5) * 10 ** int(30); } };
  const unit = 1074n;
  const big = x => { const d = new DataView(new ArrayBuffer(8)); d.setFloat64(0, x); const b = d.getBigUint64(0); const e = (b >> 52n) & 2047n; let m = b & 0xfffffffffffffn; if (e) m |= 1n << 52n; m <<= (e || 1n) - 1n; return b >> 63n ? -m : m; };
  const back = v => { // nearest double to v * 2^-1074
    if (v === 0n) return 0; const neg = v < 0n; if (neg) v = -v; const len = BigInt(v.toString(2).length); let r;
    if (len <= 53n) r = Number(v) * 2 ** -1074; else { const s = len - 53n; let q = v >> s; const rest = v & ((1n << s) - 1n), half = 1n << (s - 1n); if (rest > half || (rest === half && q & 1n)) q++; const e = Number(s) - 1074; r = e > 971 ? Infinity : e >= -1022 ? Number(q) * 2 ** e : Number(q) * 2 ** (e + 60) * 2 ** -60; }
    return neg ? -r : r; };
  const f16 = x => { if (!isFinite(x) || x === 0) return x; const a = Math.abs(x); let e = Math.max(Math.floor(Math.log2(a)), -14); if (2 ** e > a) e = Math.max(e - 1, -14); if (2 ** (e + 1) <= a) e++; const u = 2 ** (e - 10); const q = a / u, f = Math.floor(q), d = q - f; let r = (d > 0.5 || (d === 0.5 && f % 2)) ? f + 1 : f; r *= u; if (r >= 65536) r = Infinity; return x < 0 ? -r : Object.is(x, -0) ? -0 : r; };
  groups.math = () => {
    const k = int(26);
    if (k < 21) { const x = arg(); return add(`${f1[k]} ${hex(x)}`, hex(Math[f1[k]](x))); }
    if (k === 21) { const y = arg(), x = int(3) ? arg() : num(); return add(`atan2 ${hex(y)} ${hex(x)}`, hex(Math.atan2(y, x))); }
    if (k === 22) { const x = arg(); let r; if (Math.f16round) r = Math.f16round(x); else if (Number.isNaN(x)) r = NaN; else r = f16(x); return add(`f16round ${hex(x)}`, hex(r)); }
    if (k === 23) { const x = int(4) ? Math.abs(arg()) : arg(), y = int(3) ? arg() : int(40) - 20; return add(`pow ${hex(x)} ${hex(y)}`, hex(Math.pow(x, y))); }
    if (k === 24) { const xs = Array.from({ length: int(5) }, () => arg()); return add(['hypot', ...xs.map(hex)].join(' '), hex(Math.hypot(...xs))); }
    const xs = Array.from({ length: 1 + int(12) }, () => { let x; do x = arg(); while (!isFinite(x)); return x; });
    if (int(2)) xs.push(...xs.slice(1).map(x => -x)); if (int(2)) xs.push(xs[0] * 2 ** -53);
    if (Math.sumPrecise) return add(['sum', ...xs.map(hex)].join(' '), hex(Math.sumPrecise(xs)));
    const t = xs.reduce((a, x) => a + big(x), 0n);
    add(['sum', ...xs.map(hex)].join(' '), hex(t === 0n && xs.every(x => Object.is(x, -0)) ? -0 : back(t)));
  };
};
