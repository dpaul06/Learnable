// P7.4 "Scaled dot-product attention": the numbers behind the signature widget. Pure functions, so tests can import them.
// One query and T_KEYS keys whose entries are independent draws from a standard normal (mean 0, variance 1), the
// assumption of Vaswani et al. (2017), footnote 4. The first d_k entries of a fixed pool of 512 are used, so moving
// the d_k slider keeps the same random numbers (the vectors only get longer).
import { mulberry32 } from '../probability/dice';

export const T_KEYS = 6;
export const POOL = 512;
export const D_VALUES = [2, 4, 8, 16, 32, 64, 128, 256, 512];

/** standard normal numbers from a seeded uniform generator (Box-Muller) */
export function normals(seed: number, n: number): number[] {
  const rnd = mulberry32(seed);
  const out: number[] = [];
  while (out.length < n) {
    const u = Math.max(rnd(), 1e-12);
    const v = rnd();
    const r = Math.sqrt(-2 * Math.log(u));
    out.push(r * Math.cos(2 * Math.PI * v));
    if (out.length < n) out.push(r * Math.sin(2 * Math.PI * v));
  }
  return out;
}

export interface Draw { q: number[]; keys: number[][] }

/** one draw: a query and T_KEYS keys, POOL numbers each */
export function makeDraw(seed: number, t = T_KEYS, pool = POOL): Draw {
  const all = normals(seed * 7919 + 13, (t + 1) * pool);
  return { q: all.slice(0, pool), keys: Array.from({ length: t }, (_, j) => all.slice((j + 1) * pool, (j + 2) * pool)) };
}

/** raw scores q . k_j over the first d entries, optionally divided by sqrt(d) */
export function scores(draw: Draw, d: number, scaled: boolean): number[] {
  const c = scaled ? 1 / Math.sqrt(d) : 1;
  return draw.keys.map((k) => {
    let s = 0;
    for (let i = 0; i < d; i++) s += draw.q[i] * k[i];
    return s * c;
  });
}

/** softmax with the maximum subtracted first: the same weights, no overflow (P1.G2) */
export function softmax(u: number[]): number[] {
  const m = Math.max(...u);
  const e = u.map((v) => Math.exp(v - m));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / s);
}

/** the softmax Jacobian J = diag(a) - a a^T (P1.C7): J[i][j] = d a_i / d u_j */
export function jacobian(a: number[]): number[][] {
  return a.map((ai, i) => a.map((aj, j) => (i === j ? ai : 0) - ai * aj));
}

/** sum of |J[i][j]| over all entries; equals 2 (1 - sum a_i^2) because every row of the off-diagonal part has the sign of -a_i a_j */
export function jacobianSize(a: number[]): number {
  return 2 * (1 - a.reduce((s, v) => s + v * v, 0));
}

/** the largest possible jacobianSize for t weights (all equal) */
export const jacobianMax = (t: number) => 2 * (1 - 1 / t);

export const largest = (a: number[]) => Math.max(...a);

/** average largest weight and average Jacobian size over n draws, for every d in ds (fixed seed) */
export function averages(ds: number[], scaled: boolean, n = 300, t = T_KEYS) {
  const draws = Array.from({ length: n }, (_, i) => makeDraw(1000 + i, t));
  return ds.map((d) => {
    let mw = 0;
    let js = 0;
    for (const dr of draws) {
      const a = softmax(scores(dr, d, scaled));
      mw += largest(a);
      js += jacobianSize(a);
    }
    return { d, maxWeight: mw / n, jac: js / n };
  });
}
