// P4.24: minimum-norm (and ridge) regression on cosine features, for the "Test-error curve vs. model size" widget.
// Task: y = sin(2*pi*x) + sigma*eps on n = 10 training points (the task of P3.A3). Feature 0 is 1; feature j >= 1 is
// cos(pi*j*x)/sqrt(j). A model with p features uses features 0..p-1. The solution is computed with a one-sided Jacobi
// SVD, like numpy.linalg.lstsq: weights w = V diag(1/s) U^T y, dropping singular values below eps*max(n,p)*s_max;
// with a ridge penalty lam, 1/s is replaced by s/(s^2+lam).

export const N = 10;
export const P_MAX = 50;
// One draw (numpy default_rng(18)): sorted x rounded to 3 decimals, standard normal noise rounded to 2 decimals.
export const X = [0.083, 0.122, 0.281, 0.399, 0.475, 0.564, 0.577, 0.644, 0.717, 0.97];
export const EPS = [-0.92, 1.07, 0.52, -0.28, 1.09, 0.51, 1.08, -0.53, -0.0, 0.39];
export const N_TEST = 201;
export const XT = Array.from({ length: N_TEST }, (_, i) => i / (N_TEST - 1));
export const TRUTH = XT.map((x) => Math.sin(2 * Math.PI * x));
export const NOISE_LEVELS = [0, 0.15, 0.3] as const;
export const RIDGE = 0.01;
export const EPS_MACH = 2.220446049250313e-16;

export const feature = (x: number, j: number) => (j === 0 ? 1 : Math.cos(Math.PI * j * x) / Math.sqrt(j));
export const design = (xs: number[], p: number) => xs.map((x) => Array.from({ length: p }, (_, j) => feature(x, j)));

type Svd = { U: number[][]; s: number[]; V: number[][] }; // M = U diag(s) V^T, M is m x k with k <= m

/** One-sided Jacobi SVD of an m x k matrix with k <= m. */
function jacobi(M: number[][], k: number): Svd {
  const m = M.length;
  const U = M.map((r) => r.slice());
  const V = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 40; sweep++) {
    let rotated = false;
    for (let a = 0; a < k - 1; a++) {
      for (let b = a + 1; b < k; b++) {
        let alpha = 0, beta = 0, gamma = 0;
        for (let i = 0; i < m; i++) { alpha += U[i][a] * U[i][a]; beta += U[i][b] * U[i][b]; gamma += U[i][a] * U[i][b]; }
        if (gamma === 0 || Math.abs(gamma) <= 1e-15 * Math.sqrt(alpha * beta)) continue;
        rotated = true;
        const zeta = (beta - alpha) / (2 * gamma);
        const t = Math.sign(zeta || 1) / (Math.abs(zeta) + Math.sqrt(1 + zeta * zeta));
        const c = 1 / Math.sqrt(1 + t * t), s = c * t;
        for (let i = 0; i < m; i++) { const u = U[i][a], v = U[i][b]; U[i][a] = c * u - s * v; U[i][b] = s * u + c * v; }
        for (let i = 0; i < k; i++) { const u = V[i][a], v = V[i][b]; V[i][a] = c * u - s * v; V[i][b] = s * u + c * v; }
      }
    }
    if (!rotated) break;
  }
  const s = Array.from({ length: k }, (_, j) => Math.sqrt(U.reduce((t, r) => t + r[j] * r[j], 0)));
  for (let j = 0; j < k; j++) if (s[j] > 0) for (let i = 0; i < m; i++) U[i][j] /= s[j];
  return { U, s, V };
}

export type Factor = { p: number; wide: boolean; svd: Svd };

/** SVD of the n x p design matrix for each p = 1..P_MAX (does not depend on the noise or the ridge). */
export function factorAll(): Factor[] {
  const out: Factor[] = [];
  for (let p = 1; p <= P_MAX; p++) {
    const Phi = design(X, p);
    const wide = p > N;
    const M = wide ? Array.from({ length: p }, (_, j) => Phi.map((r) => r[j])) : Phi; // wide: use the transpose
    out.push({ p, wide, svd: jacobi(M, wide ? N : p) });
  }
  return out;
}

export const targets = (sigma: number) => X.map((x, i) => Math.sin(2 * Math.PI * x) + sigma * EPS[i]);

/** Weights for one factorised p. lam = 0 gives the minimum-norm least-squares solution. */
export function weights(f: Factor, y: number[], lam: number): number[] {
  const { U, s, V } = f.svd;
  const tol = EPS_MACH * Math.max(N, f.p) * Math.max(...s);
  const g = s.map((v) => (lam > 0 ? v / (v * v + lam) : v > tol ? 1 / v : 0));
  const k = s.length;
  // tall (p <= n): Phi = U S V^T, w = V g U^T y.   wide (p > n): Phi = V S U^T, w = U g V^T y.
  const left = f.wide ? V : U; // the factor that multiplies y
  const right = f.wide ? U : V; // the factor that produces w
  const c = Array.from({ length: k }, (_, j) => g[j] * left.reduce((t, r, i) => t + r[j] * y[i], 0));
  return Array.from({ length: f.p }, (_, i) => c.reduce((t, cj, j) => t + right[i][j] * cj, 0));
}

export type Fit = { p: number; train: number; test: number; norm: number; w: number[] };

export function fitAt(f: Factor, sigma: number, lam: number): Fit {
  const y = targets(sigma);
  const w = weights(f, y, lam);
  const pred = (x: number) => w.reduce((t, wj, j) => t + wj * feature(x, j), 0);
  const train = X.reduce((t, x, i) => t + (pred(x) - y[i]) ** 2, 0) / N;
  const test = XT.reduce((t, x, i) => t + (pred(x) - TRUTH[i]) ** 2, 0) / N_TEST + sigma * sigma;
  return { p: f.p, train, test, norm: Math.sqrt(w.reduce((t, v) => t + v * v, 0)), w };
}

export const sweep = (fs: Factor[], sigma: number, lam: number) => fs.map((f) => fitAt(f, sigma, lam));
export const curveOf = (w: number[], xs: number[]) => xs.map((x) => w.reduce((t, wj, j) => t + wj * feature(x, j), 0));
