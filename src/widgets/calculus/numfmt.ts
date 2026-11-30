// Number formatting for the calculus widgets: plain numbers when they are readable, powers of ten when they are tiny or huge.
const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };
const sup = (n: number) => String(n).split('').map((c) => SUP[c] ?? c).join('');

/** 3.97×10⁻⁹ (mantissa with `sig` significant digits, no trailing zeros). */
export function sci(v: number, sig = 3): string {
  if (!Number.isFinite(v)) return v > 0 ? '∞' : v < 0 ? '−∞' : '—';
  if (v === 0) return '0';
  const [m, e] = v.toExponential(Math.max(0, sig - 1)).split('e');
  const mant = String(Number(m)).replace('-', '−');
  return `${mant}×10${sup(parseInt(e, 10))}`;
}

/** Student-friendly number: `sig` significant digits, plain between 0.001 and 1,000,000, otherwise a power of ten. */
export function g(v: number, sig = 6): string {
  if (!Number.isFinite(v)) return v > 0 ? '∞' : v < 0 ? '−∞' : '—';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e-3 && a < 1e6) return String(Number(v.toPrecision(sig))).replace('-', '−');
  return sci(v, Math.min(sig, 6));
}

/** Fixed number of decimals, trailing zeros removed, real minus sign. */
export function fixed(v: number, decimals: number): string {
  const s = v.toFixed(Math.min(20, Math.max(0, decimals)));
  const t = s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s;
  return (t === '-0' ? '0' : t).replace('-', '−');
}

/** 10^e as the exact double nearest to the decimal 1e<e> for whole e (Math.pow can be off in the last digit). */
export const pow10 = (e: number): number => (Number.isInteger(e) ? Number(`1e${e}`) : 10 ** e);
