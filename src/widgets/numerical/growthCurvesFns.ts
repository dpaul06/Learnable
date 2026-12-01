// P1.G4: the five growth curves and the number formatting used by GrowthCurves.svelte.
// Pure functions, so tests can compare the page with them under node. Costs are kept as log10 as well as plain
// numbers, because 2^n passes the largest double (about 1.8e308) at n = 1024 and must never show as Infinity or NaN.

export type Curve = { key: string; name: string; cls: string; dash: string; plain: string };

export const CURVES: Curve[] = [
  { key: 'n', name: 'n', cls: 'k-n', dash: '', plain: 'n' },
  { key: 'nlogn', name: 'n log₂ n', cls: 'k-nlogn', dash: '9 3 2 3', plain: 'n log2 n' },
  { key: 'n2', name: 'n²', cls: 'k-n2', dash: '', plain: 'n squared' },
  { key: 'n3', name: 'n³', cls: 'k-n3', dash: '5 3', plain: 'n cubed' },
  { key: '2n', name: '2ⁿ', cls: 'k-2n', dash: '2 3', plain: '2 to the n' },
];

/** log10 of the cost of curve `key` at input size x. Returns -50 when the cost is 0 or not defined. */
export function log10Cost(key: string, x: number): number {
  let v: number;
  switch (key) {
    case 'n': v = Math.log10(x); break;
    case 'nlogn': v = x <= 1 ? -Infinity : Math.log10(x) + Math.log10(Math.log2(x)); break;
    case 'n2': v = 2 * Math.log10(x); break;
    case 'n3': v = 3 * Math.log10(x); break;
    default: v = x * Math.LOG10E * Math.LN2; break; // 2^x
  }
  return Number.isFinite(v) ? v : -50;
}

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };
export const sup = (k: number) => String(k).split('').map((c) => SUP[c] ?? c).join('');

const trim = (s: string) => s.replace(/\.0+$|(\.\d*?)0+$/, '$1');

/** A number for students, from its log10: 33.2, 9,966, 1.99×10⁷, 1.07×10³⁰¹. */
export function showLog10(L: number): string {
  if (L <= -49) return '0';
  if (L < 3 - 1e-9) { const v = 10 ** L; return trim(v < 9.995 ? v.toFixed(2) : v < 99.95 ? v.toFixed(1) : v.toFixed(0)); }
  if (L < 6 - 1e-9) return Math.round(10 ** L).toLocaleString('en-US');
  let e = Math.floor(L + 1e-9);
  let m = 10 ** (L - e);
  if (m >= 9.995) { m = 1; e += 1; }
  return `${trim(m.toFixed(2))}×10${sup(e)}`;
}

/** log10 of cost(m·n) / cost(n). Done on the logs so that 2^n keeps working. */
export function ratioLog10(key: string, n: number, m: number): number {
  return log10Cost(key, m * n) - log10Cost(key, n);
}

/** Slider position p (3 to 60) to input size n: 10^(p/10), whole numbers below 100 and two significant digits above. */
export function nOf(p: number): number {
  const v = 10 ** (p / 10);
  if (v < 100) return Math.max(2, Math.round(v));
  const mag = 10 ** (Math.floor(Math.log10(v)) - 1);
  return Math.round(v / mag) * mag;
}

export const withCommas = (n: number) => n.toLocaleString('en-US');

/** Short tick label for a linear axis. */
export function tickLabel(v: number): string {
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e6) return `${trim((v / 1e6).toFixed(1))}M`;
  if (a >= 1e4) return `${trim((v / 1e3).toFixed(1))}k`;
  return trim(String(+v.toFixed(2)));
}
