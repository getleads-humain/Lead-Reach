'use strict';
module.exports = ({ groups, add, num, int, pick, r64, hex, text }) => {
  const big = () => { let v = 0n; const n = pick([1, 1, 1, 2, 2, 3, 4, 8, 20, 60]); for (let i = 0; i < n; i++) v = (v << 64n) | r64();
    v >>= BigInt(int(64)); if (!int(6)) v = 1n << BigInt(int(200)); if (!int(8)) v += BigInt(int(3) - 1); if (!int(20)) v = 0n; return int(2) ? v : -v; };
  const none = f => { try { return String(f()); } catch { return 'none'; } };
  const two = { badd: (a, b) => a + b, bsub: (a, b) => a - b, bmul: (a, b) => a * b, bdiv: (a, b) => a / b, brem: (a, b) => a % b, band: (a, b) => a & b, bor: (a, b) => a | b, bxor: (a, b) => a ^ b };
  groups.big = () => {
    const a = big(), k = int(18);
    if (k < 8) { const op = Object.keys(two)[k]; const b = big(); return add(`${op} ${a} ${b}`, none(() => two[op](a, b))); }
    switch (k) {
      case 8: { const b = BigInt(int(50)); return add(`bpow ${a} ${b}`, String(a ** b)); }
      case 9: { const b = BigInt(int(300) - 100); return add(`bshl ${a} ${b}`, String(a << b)); }
      case 10: { const b = BigInt(int(300) - 100); return add(`bshr ${a} ${b}`, String(a >> b)); }
      case 11: return add(`bnot ${a}`, String(~a));
      case 12: { const n = int(int(2) ? 70 : 300); return add(`bint ${a} ${n}`, String(BigInt.asIntN(n, a))); }
      case 13: { const n = int(int(2) ? 70 : 300); return add(`buint ${a} ${n}`, String(BigInt.asUintN(n, a))); }
      case 14: { const r = 2 + int(35); return add(`bradix ${a} ${r}`, a.toString(r)); }
      case 15: return add(`bnum ${a}`, hex(Number(a)));
      case 16: { if (int(2)) { const x = int(2) ? Math.trunc(num()) : num(); return add('bfrom ' + hex(x), none(() => BigInt(x))); }
        const s = pick(['', ' ', '\n', '+', '-', '0x', '0b', '0o', '0X', '-0x']) + pick([String(big()), big().toString(16), big().toString(2), '', '12a', '1.5', '0', '1e3', '1n', '1_0']) + pick(['', '', ' ', '\t', 'n']);
        return add('btext ' + text(s), none(() => BigInt(s))); }
      default: { const x = int(2) ? Number(a) + pick([0, 0, 0.5, -0.5, 1]) : num(); return add(`bcmp ${a} ${hex(x)}`, x !== x ? 'none' : a < x ? '-1' : a > x ? '1' : '0'); }
    }
  };
};
