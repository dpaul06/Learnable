// P7.6: the sinusoidal positional encoding of Vaswani et al. (2017), Section 3.5, computed on the page.
//   PE(pos, 2i)   = sin(pos / base^(2i / d_model))
//   PE(pos, 2i+1) = cos(pos / base^(2i / d_model))      with base = 10000 in the paper.

export const N_POS = 64;
export const D_OPTIONS = [8, 16, 32];
export const BASE_OPTIONS = [10000, 100];

/** angular frequency of pair i (the pair of dimensions 2i and 2i+1) */
export const omega = (i: number, d: number, base: number) => 1 / Math.pow(base, (2 * i) / d);

/** wavelength of pair i in positions: 2 pi / omega */
export const wavelength = (i: number, d: number, base: number) => (2 * Math.PI) / omega(i, d, base);

/** the (T, d) table: row = position, columns alternate sin, cos */
export function encoding(T: number, d: number, base: number): number[][] {
  const rows: number[][] = [];
  for (let pos = 0; pos < T; pos++) {
    const row: number[] = new Array(d);
    for (let i = 0; i < d / 2; i++) {
      const a = pos * omega(i, d, base);
      row[2 * i] = Math.sin(a);
      row[2 * i + 1] = Math.cos(a);
    }
    rows.push(row);
  }
  return rows;
}

export const dot = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i], 0);

/** p_s . p_t divided by d/2 (its largest value, reached at s = t): between -1 and 1 */
export const similarity = (P: number[][], s: number, t: number) => dot(P[s], P[t]) / (P[s].length / 2);

/** the curve of one start position: offset k = t - s, for every t that exists */
export function curve(P: number[][], s: number): { k: number; y: number }[] {
  return P.map((_, t) => ({ k: t - s, y: similarity(P, s, t) }));
}

/** largest gap between two curves at the offsets both have (null when they share none) */
export function overlapGap(P: number[][], s1: number, s2: number): { lo: number; hi: number; gap: number } | null {
  const lo = Math.max(-s1, -s2) || 0;
  const hi = Math.min(P.length - 1 - s1, P.length - 1 - s2);
  if (lo > hi) return null;
  let gap = 0;
  for (let k = lo; k <= hi; k++) gap = Math.max(gap, Math.abs(similarity(P, s1, s1 + k) - similarity(P, s2, s2 + k)));
  return { lo, hi, gap };
}

const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
export function fmtWave(w: number): string {
  if (!Number.isFinite(w)) return '0';
  return w < 100 ? w.toFixed(2) : nf.format(Math.round(w));
}

/** a number for display: real minus sign, 3 decimals, never "-0.000" */
export function f3(x: number): string {
  if (!Number.isFinite(x)) return '0';
  const r = Math.abs(x) < 0.0005 ? 0 : x;
  return (r < 0 ? '−' : '') + Math.abs(r).toFixed(3);
}
export function f2(x: number): string {
  if (!Number.isFinite(x)) return '0';
  const r = Math.abs(x) < 0.005 ? 0 : x;
  return (r < 0 ? '−' : '') + Math.abs(r).toFixed(2);
}

/** heatmap fill: teal for positive, purple for negative, fading to the page colour at 0 */
export function cellFill(v: number): string {
  const p = Math.min(100, Math.abs(v) * 100).toFixed(1);
  return `color-mix(in srgb, var(${v >= 0 ? '--hm-pos' : '--hm-neg'}) ${p}%, var(--bg-elev))`;
}
