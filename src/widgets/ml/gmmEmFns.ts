// P3.C2: expectation-maximization for a Gaussian mixture in two dimensions with full covariance matrices.
// Kept apart from the Svelte file so tests can check it against a NumPy reference. A covariance matrix is [sxx, sxy, syy].
import { ROUND, ELONGATED, STRIPES, type Pt } from './gmmEmData.ts';

export type Cov = [number, number, number];
export type Params = { pi: number[]; mu: Pt[]; cov: Cov[] };
export type Preset = { id: string; name: string; k: number; note: string; pts: Pt[] };

export const SIDE = 10;
/** Added to the diagonal of every covariance matrix in the M-step (the "variance floor"; scikit-learn calls it reg_covar). */
export const REG = 1e-3;
export const MAX_ITER = 300;
export const TOL = 1e-7;
export const MAX_K = 5;

export const PRESETS: Preset[] = [
  { id: 'round', name: 'Three round clusters', k: 3, pts: ROUND, note: 'Three round groups of 30 points. The easy case: k-means and a mixture agree.' },
  { id: 'elongated', name: 'Elongated, overlapping', k: 2, pts: ELONGATED, note: 'Two long, tilted groups of 45 points that cross in the middle. Round clusters cannot describe them.' },
  { id: 'stripes', name: 'k-means fails here', k: 2, pts: STRIPES, note: 'Two long, thin stripes of 45 points. Hard assignment to the nearest centre cuts them left and right; full covariances can follow the stripes.' },
];

/** A small seeded pseudo-random generator (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Starting parameters: means at k data points chosen by squared-distance sampling (k-means++ style), equal weights, covariance 1.5 times the identity. */
export function initParams(pts: Pt[], k: number, seed: number): Params {
  const r = rng(seed * 7919 + 13);
  const chosen: number[] = [Math.min(pts.length - 1, Math.floor(r() * pts.length))];
  while (chosen.length < k) {
    const d2 = pts.map((p) => Math.min(...chosen.map((c) => (p[0] - pts[c][0]) ** 2 + (p[1] - pts[c][1]) ** 2)));
    const total = d2.reduce((a, b) => a + b, 0);
    let u = r() * total;
    let pick = pts.length - 1;
    for (let i = 0; i < pts.length; i++) {
      u -= d2[i];
      if (u <= 0) { pick = i; break; }
    }
    chosen.push(pick);
  }
  return { pi: Array(k).fill(1 / k), mu: chosen.map((i) => [pts[i][0], pts[i][1]] as Pt), cov: Array.from({ length: k }, () => [1.5, 0, 1.5] as Cov) };
}

/** log of the weighted density, ln(pi_k N(x | mu_k, Sigma_k)), for one point and one component. */
export function logWeighted(p: Pt, pi: number, mu: Pt, c: Cov): number {
  const det = c[0] * c[2] - c[1] * c[1];
  const dx = p[0] - mu[0], dy = p[1] - mu[1];
  const m2 = (c[2] * dx * dx - 2 * c[1] * dx * dy + c[0] * dy * dy) / det;
  return Math.log(pi) - Math.log(2 * Math.PI) - 0.5 * Math.log(det) - 0.5 * m2;
}

/** E-step: responsibilities (row-major, n by k) and the log-likelihood of the current parameters. */
export function eStep(pts: Pt[], th: Params): { resp: Float64Array; ll: number } {
  const k = th.pi.length, n = pts.length;
  const resp = new Float64Array(n * k);
  let ll = 0;
  const lw = new Array<number>(k);
  for (let i = 0; i < n; i++) {
    let mx = -Infinity;
    for (let j = 0; j < k; j++) { lw[j] = logWeighted(pts[i], th.pi[j], th.mu[j], th.cov[j]); if (lw[j] > mx) mx = lw[j]; }
    let s = 0;
    for (let j = 0; j < k; j++) s += Math.exp(lw[j] - mx);
    const lse = mx + Math.log(s);
    ll += lse;
    for (let j = 0; j < k; j++) resp[i * k + j] = Math.exp(lw[j] - lse);
  }
  return { resp, ll };
}

/** M-step: weights, means and covariances from the responsibilities. The variance floor REG is added to each diagonal. */
export function mStep(pts: Pt[], resp: Float64Array, k: number, prev: Params): Params {
  const n = pts.length;
  const pi: number[] = [], mu: Pt[] = [], cov: Cov[] = [];
  for (let j = 0; j < k; j++) {
    let nk = 0, sx = 0, sy = 0;
    for (let i = 0; i < n; i++) { const r = resp[i * k + j]; nk += r; sx += r * pts[i][0]; sy += r * pts[i][1]; }
    if (nk < 1e-9) { pi.push(1e-9); mu.push(prev.mu[j]); cov.push(prev.cov[j]); continue; }
    const mx = sx / nk, my = sy / nk;
    let a = 0, b = 0, c = 0;
    for (let i = 0; i < n; i++) {
      const r = resp[i * k + j], dx = pts[i][0] - mx, dy = pts[i][1] - my;
      a += r * dx * dx; b += r * dx * dy; c += r * dy * dy;
    }
    pi.push(nk / n); mu.push([mx, my]); cov.push([a / nk + REG, b / nk, c / nk + REG]);
  }
  return { pi, mu, cov };
}

/** Log-likelihood of the data under the parameters. */
export const logLik = (pts: Pt[], th: Params) => eStep(pts, th).ll;

/** Run to convergence: stops when the log-likelihood gain is below TOL or after MAX_ITER iterations. Returns the log-likelihood and parameters after every iteration, starting with the initial parameters. */
export function fit(pts: Pt[], th0: Params) {
  let th = th0;
  let ll = logLik(pts, th);
  const history = [ll];
  const params = [th];
  for (let t = 0; t < MAX_ITER; t++) {
    th = mStep(pts, eStep(pts, th).resp, th.pi.length, th);
    const nl = logLik(pts, th);
    history.push(nl);
    params.push(th);
    const done = nl - ll < TOL;
    ll = nl;
    if (done) break;
  }
  return { th, history, params };
}

/** Axes of the ellipse {x : (x - mu)^T Sigma^-1 (x - mu) = r^2}: half-lengths r*sqrt(lambda) and the angle of the long axis in radians. */
export function ellipse(c: Cov, r: number) {
  const m = (c[0] + c[2]) / 2, d = Math.sqrt(((c[0] - c[2]) / 2) ** 2 + c[1] ** 2);
  const l1 = m + d, l2 = Math.max(m - d, 1e-12);
  return { a: r * Math.sqrt(l1), b: r * Math.sqrt(l2), angle: 0.5 * Math.atan2(2 * c[1], c[0] - c[2]), l1, l2 };
}
