// Writes cases and what Node answers: node gen.js <group> <count> <cases file> <expected file> [seed]
'use strict';
const fs = require('fs');
const [group, countArg, casesFile, expectedFile, seedArg] = process.argv.slice(2);
const count = Number(countArg);
let seed = BigInt(seedArg || 88172645463325252);
const M64 = (1n << 64n) - 1n;
function r64() { seed ^= (seed << 13n) & M64; seed ^= seed >> 7n; seed ^= (seed << 17n) & M64; return seed; }
const f64 = new Float64Array(1), u64 = new BigUint64Array(f64.buffer);
const fromBits = b => { u64[0] = b; return f64[0]; };
const rnd = () => Number(r64() >> 11n) / 2 ** 53;
const int = n => Math.floor(rnd() * n);
const pick = a => a[int(a.length)];
const hex = x => { if (x !== x) return '7ff8000000000000'; f64[0] = x; return u64[0].toString(16).padStart(16, '0'); };
const text = s => Buffer.from(s, 'latin1').toString('hex');
const EDGE = [0, -0, 1, -1, 0.5, -0.5, 1.5, 2.5, NaN, Infinity, -Infinity, 5e-324, 2.2250738585072014e-308, 1.7976931348623157e308,
  2 ** 31, -(2 ** 31), 2 ** 32, 2 ** 53, 2 ** 63, 2 ** 64, 1e21, 1e-6, 1e-7, 1e-5, 0.1, 0.000001, 123456789012345680000, 4503599627370495.5,
  999999999999999900000, 1.005, 1.255, 0.000035, 25, 0.045, 1e16, 1e15, 0.001, 0.0001, Math.PI, Math.E, 709.78, -745.13, 710, 2 ** -1074, 2 ** 1023];
function num() {
  switch (int(12)) {
    case 0: return pick(EDGE);
    case 1: return fromBits(r64());
    case 2: return int(2 ** 20) - 2 ** 19;
    case 3: return (rnd() - 0.5) * 2 ** 40;
    case 4: return int(1e9) / 10 ** int(12);
    case 5: return (int(2000) - 1000) / 2 ** int(12);
    case 6: return rnd();
    case 7: return (rnd() - 0.5) * 200;
    case 8: return Math.round(rnd() * 1e6) / 100;
    case 9: return 2 ** (int(2098) - 1074);
    case 10: return Number((rnd() * 10 ** (int(60) - 30)).toPrecision(1 + int(17)));
    default: return fromBits((r64() & 0x800fffffffffffffn) | (BigInt(1023 - 40 + int(110)) << 52n));
  }
}
function numText() {
  const d = n => { let s = ''; for (let i = 0; i < n; i++) s += int(10); return s; };
  let s;
  switch (int(12)) {
    case 0: s = String(num()); break;
    case 1: s = pick(['0x', '0X', '0b', '0B', '0o', '0O']) + Array.from({ length: int(30) }, () => pick('01')).join('') + (int(5) ? '' : pick('28g')); break;
    case 2: s = '0x' + Array.from({ length: 1 + int(20) }, () => pick('0123456789abcdefABCDEF')).join('').replace(/.{3}$/, m => int(2) ? '000' : m); break;
    case 3: s = d(int(25)) + '.' + d(int(25)); break;
    case 4: s = d(1 + int(20)) + pick(['e', 'E']) + pick(['', '+', '-']) + d(int(4)); break;
    case 5: s = pick(['Infinity', '-Infinity', '+Infinity', 'infinity', 'NaN', 'Infinit', 'Infinityx', 'inf', '.', '-', '+', '.e1', 'e5', '1_0', '1n', '0x', '-0x10', '+0b1', '00012', '-0', '1e1000', '-1e-1000', '1e', '1e+', '..1', '1..', '+-1', '08', '010']); break;
    case 6: s = d(int(400)); break;
    case 7: s = num().toFixed(int(40)); break;
    case 8: s = d(17) + pick(['5', '50000000000000000000000000000000001', '4999999999999999999999999']) + 'e' + (int(600) - 340); break;
    case 9: s = Array.from({ length: int(12) }, () => pick(' +-.0123456789eExXabInfty\t\n')).join(''); break;
    case 10: { const v = fromBits(r64() & 0x7fefffffffffffffn); s = v.toExponential(int(30)); break; }
    default: s = d(1 + int(12));
  }
  if (!int(4)) s = pick(['-', '+', '']) + s;
  if (!int(4)) s = pick([' ', '\t', '\n', '\xa0', '\v\f\r ', '\x85', '\0']) + s;
  if (!int(4)) s += pick([' ', '\t\r\n', '\xa0', 'px', '%', '\x1f', ',5']);
  return s;
}
const cases = [], expected = [];
const add = (c, e) => { cases.push(c); expected.push(e); };
const groups = {
  num() {
    const x = num(), h = hex(x);
    switch (int(9)) {
      case 0: return add('text ' + h, String(x));
      case 1: { const f = int(3) ? int(12) : int(101); return add(`fixed ${h} ${f}`, x.toFixed(f)); }
      case 2: { const f = int(3) ? int(20) : int(101); return add(`expo ${h} ${f}`, x.toExponential(f)); }
      case 3: return add(`expo ${h} -1`, x.toExponential());
      case 4: { const p = 1 + (int(3) ? int(21) : int(100)); return add(`prec ${h} ${p}`, x.toPrecision(p)); }
      case 5: { const r = 2 + int(35); return add(`radix ${h} ${r}`, x.toString(r)); }
      case 6: return add('int32 ' + h, String(x | 0));
      case 7: return int(2) ? add('uint32 ' + h, String(x >>> 0)) : add('clamp ' + h, String(new Uint8ClampedArray([x])[0]));
      default: { const y = num(); return add(`mod ${h} ${hex(y)}`, hex(x % y)); }
    }
  },
  parse() {
    const s = numText(), h = text(s);
    switch (int(3)) {
      case 0: return add('number ' + h, hex(Number(s)));
      case 1: return add('pfloat ' + h, hex(parseFloat(s)));
      default: {
        const r = int(2) ? pick([0, 10, 16, 2, 8]) : int(40) - 1;
        const t = int(2) ? s : pick(['', '-', '+', '0x', ' ']) + Array.from({ length: int(60) }, () => int(1296).toString(36).slice(-1)).join('');
        return add(`pint ${r} ${text(t)}`, hex(parseInt(t, r)));
      }
    }
  },
};
module.exports = { groups, add, num, int, pick, rnd, r64, hex, text, fromBits };
for (const f of fs.readdirSync(__dirname)) if (/^gen_.*\.js$/.test(f)) require('./' + f)(module.exports);
while (cases.length < count) groups[group]();
fs.writeFileSync(casesFile, cases.join('\n') + '\n');
fs.writeFileSync(expectedFile, expected.join('\n') + '\n');
