// P3.A5: many polynomial fits to resampled training sets, with bias², variance and noise measured at one x and averaged over x.
// Setup (all made up): the true curve is f(x) = sin(2.4 π x + 0.5) on [0, 1]; the n training inputs are fixed at x_i = (i + 0.5)/n;
// every training set has fresh noise y_i = f(x_i) + σ z_i with z_i standard normal. The model is a polynomial of degree d fitted by
// least squares (basis: Chebyshev polynomials of 2x − 1, which spans the same polynomials as 1, x, …, x^d and is numerically tame).
// Because the inputs are fixed, the fit at any x is a fixed linear combination of the targets: f̂(x) = Σ_i H_i(x) y_i, so the exact
// bias and variance are  f(x) − Σ H_i f(x_i)  and  σ² Σ H_i². The widget also estimates them from the N simulated sets.
import { mulberry32 } from '../probability/dice';

export const DEGREES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
export const N_CHOICES = [10, 15, 30, 60];
export const N_MAX = 50;       // most training sets
export const NOISE_COLS = 60;  // most points per set
export const G = 101;          // x grid: 0, 0.01, …, 1
export const XG: number[] = Array.from({ length: G }, (_, i) => i / (G - 1));

export const f = (x: number) => Math.sin(2.4 * Math.PI * x + 0.5);
export const designX = (n: number) => Array.from({ length: n }, (_, i) => (i + 0.5) / n);

/** NOISE_COLS × N_MAX standard-normal numbers (Box–Muller on mulberry32), entry k·NOISE_COLS + i for set k, point i. */
export function noiseTable(seed: number): Float64Array {
  const rnd = mulberry32(seed);
  const out = new Float64Array(N_MAX * NOISE_COLS);
  for (let j = 0; j < out.length; j += 2) {
    const u1 = 1 - rnd(), u2 = rnd();
    const r = Math.sqrt(-2 * Math.log(u1));
    out[j] = r * Math.cos(2 * Math.PI * u2);
    out[j + 1] = r * Math.sin(2 * Math.PI * u2);
  }
  return out;
}

/** Chebyshev basis T_0..T_d at the points xs (mapped to [−1, 1]); row per point. */
function basis(xs: number[], d: number): number[][] {
  return xs.map((x) => {
    const t = 2 * x - 1;
    const row = [1];
    if (d >= 1) row.push(t);
    for (let k = 2; k <= d; k++) row.push(2 * t * row[k - 1] - row[k - 2]);
    return row;
  });
}

/** Inverse of a small symmetric positive-definite matrix by Gauss–Jordan elimination with partial pivoting. */
function invert(a: number[][]): number[][] {
  const p = a.length;
  const m = a.map((r, i) => [...r, ...Array.from({ length: p }, (_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < p; c++) {
    let piv = c;
    for (let r = c + 1; r < p; r++) if (Math.abs(m[r][c]) > Math.abs(m[piv][c])) piv = r;
    [m[c], m[piv]] = [m[piv], m[c]];
    const d = m[c][c];
    for (let j = 0; j < 2 * p; j++) m[c][j] /= d;
    for (let r = 0; r < p; r++) {
      if (r === c) continue;
      const k = m[r][c];
      if (k !== 0) for (let j = 0; j < 2 * p; j++) m[r][j] -= k * m[c][j];
    }
  }
  return m.map((r) => r.slice(p));
}

const hCache = new Map<string, Float64Array>();
/** The "smoother" matrix: G rows (grid points), n columns. f̂(grid) = H · y. Cached per (n, d). */
export function smoother(n: number, d: number): Float64Array {
  const key = `${n}:${d}`;
  const hit = hCache.get(key);
  if (hit) return hit;
  const P = basis(designX(n), d);
  const Pg = basis(XG, d);
  const p = d + 1;
  const A = Array.from({ length: p }, (_, a) => Array.from({ length: p }, (_, b) => P.reduce((s, r) => s + r[a] * r[b], 0)));
  const Ai = invert(A);
  // M = A⁻¹ Pᵀ  (p × n)
  const M = Ai.map((row) => Array.from({ length: n }, (_, i) => row.reduce((s, v, a) => s + v * P[i][a], 0)));
  const H = new Float64Array(G * n);
  for (let g = 0; g < G; g++) for (let i = 0; i < n; i++) {
    let s = 0;
    for (let a = 0; a < p; a++) s += Pg[g][a] * M[a][i];
    H[g * n + i] = s;
  }
  hCache.set(key, H);
  return H;
}

export type Setup = { n: number; N: number; sigma: number; seed: number };
export type DegreeStats = {
  /** exact bias² and variance on the grid (limit of very many sets) */
  biasEx: Float64Array; varEx: Float64Array;
  /** estimated from the N simulated sets: bias² of the mean fit, variance of the fits (divide by N) */
  biasEst: Float64Array; varEst: Float64Array;
  meanFit: Float64Array;
  avg: { biasEx: number; varEx: number; biasEst: number; varEst: number };
};

const mean = (a: ArrayLike<number>) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s / a.length; };

/** All the fits for one degree: fits[k·G + g] is set k's curve at grid point g. */
export function fitsFor(setup: Setup, d: number, Z: Float64Array): Float64Array {
  const { n, N, sigma } = setup;
  const H = smoother(n, d);
  const fv = designX(n).map(f);
  const out = new Float64Array(N * G);
  const y = new Float64Array(n);
  for (let k = 0; k < N; k++) {
    for (let i = 0; i < n; i++) y[i] = fv[i] + sigma * Z[k * NOISE_COLS + i];
    for (let g = 0; g < G; g++) {
      let s = 0;
      const row = g * n;
      for (let i = 0; i < n; i++) s += H[row + i] * y[i];
      out[k * G + g] = s;
    }
  }
  return out;
}

/** The training set k (points x_i, targets y_i). */
export function trainingSet(setup: Setup, k: number, Z: Float64Array): { x: number[]; y: number[] } {
  const x = designX(setup.n);
  return { x, y: x.map((xi, i) => f(xi) + setup.sigma * Z[k * NOISE_COLS + i]) };
}

export function statsFor(setup: Setup, d: number, Z: Float64Array, fits = fitsFor(setup, d, Z)): DegreeStats {
  const { n, N, sigma } = setup;
  const H = smoother(n, d);
  const fv = designX(n).map(f);
  const biasEx = new Float64Array(G), varEx = new Float64Array(G), biasEst = new Float64Array(G), varEst = new Float64Array(G), meanFit = new Float64Array(G);
  for (let g = 0; g < G; g++) {
    let hf = 0, hh = 0;
    for (let i = 0; i < n; i++) { hf += H[g * n + i] * fv[i]; hh += H[g * n + i] ** 2; }
    biasEx[g] = (f(XG[g]) - hf) ** 2;
    varEx[g] = sigma * sigma * hh;
    let m = 0;
    for (let k = 0; k < N; k++) m += fits[k * G + g];
    m /= N;
    let v = 0;
    for (let k = 0; k < N; k++) v += (fits[k * G + g] - m) ** 2;
    meanFit[g] = m;
    biasEst[g] = (m - f(XG[g])) ** 2;
    varEst[g] = v / N;
  }
  return { biasEx, varEx, biasEst, varEst, meanFit, avg: { biasEx: mean(biasEx), varEx: mean(varEx), biasEst: mean(biasEst), varEst: mean(varEst) } };
}

/** Exact average bias² and variance (over the grid) for every degree: used by the chart. */
export function exactByDegree(n: number, sigma: number): { bias: number[]; variance: number[] } {
  const fv = designX(n).map(f);
  const bias: number[] = [], variance: number[] = [];
  for (const d of DEGREES) {
    const H = smoother(n, d);
    let b = 0, v = 0;
    for (let g = 0; g < G; g++) {
      let hf = 0, hh = 0;
      for (let i = 0; i < n; i++) { hf += H[g * n + i] * fv[i]; hh += H[g * n + i] ** 2; }
      b += (f(XG[g]) - hf) ** 2;
      v += sigma * sigma * hh;
    }
    bias.push(b / G);
    variance.push(v / G);
  }
  return { bias, variance };
}
