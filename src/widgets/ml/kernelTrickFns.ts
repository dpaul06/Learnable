// P3.B7 widget helpers: made-up concentric rings, the lift z = x1² + x2², and a kernel ridge classifier.
// Data: two rings. Inner ring (label −1): radius ~ Normal(1, 0.15). Outer ring (label +1): radius ~ Normal(2, 0.15).
// Angles are spread out (one per 1/n of the circle, jittered). Random numbers: mulberry32 + Box–Muller.

export type Pt = { x: number; y: number; label: -1 | 1 };

export const R_IN = 1;
export const R_OUT = 2;
export const SPREAD = 0.15;
export const N_TRAIN = 30; // per ring
export const N_TEST = 40; // per ring

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeRings(seed: number): { train: Pt[]; test: Pt[] } {
  const rnd = mulberry32(seed);
  const gauss = () => {
    const u = 1 - rnd();
    const v = rnd();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const ring = (n: number, radius: number, label: -1 | 1): Pt[] =>
    Array.from({ length: n }, (_, i) => {
      const a = (2 * Math.PI * (i + rnd())) / n;
      const r = radius + SPREAD * gauss();
      return { x: r * Math.cos(a), y: r * Math.sin(a), label };
    });
  const train = [...ring(N_TRAIN, R_IN, -1), ...ring(N_TRAIN, R_OUT, 1)];
  const test = [...ring(N_TEST, R_IN, -1), ...ring(N_TEST, R_OUT, 1)];
  return { train, test };
}

/** The feature map's third coordinate: the squared distance from the origin. */
export const lift = (p: { x: number; y: number }) => p.x * p.x + p.y * p.y;

export const rbf = (a: { x: number; y: number }, b: { x: number; y: number }, gamma: number) =>
  Math.exp(-gamma * ((a.x - b.x) ** 2 + (a.y - b.y) ** 2));

/** Solve A x = b by Gaussian elimination with partial pivoting (A is n × n, small). */
export function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = M[i][n];
    for (let k = i + 1; k < n; k++) s -= M[i][k] * x[k];
    x[i] = s / M[i][i];
  }
  return x;
}

/** Kernel ridge regression on labels ±1: alpha = (K + lambda I)^-1 y; f(x) = sum_i alpha_i k(x_i, x). */
export function kernelRidgeFit(train: Pt[], gamma: number, lambda: number): number[] {
  const K = train.map((a, i) => train.map((b, j) => rbf(a, b, gamma) + (i === j ? lambda : 0)));
  return solve(
    K,
    train.map((p) => p.label)
  );
}

export const kernelRidgePredict = (train: Pt[], alpha: number[], gamma: number, q: { x: number; y: number }) =>
  train.reduce((s, p, i) => s + alpha[i] * rbf(p, q, gamma), 0);

/** Fraction of points whose sign(f) equals the label. */
export function accuracy(pts: Pt[], f: (p: Pt) => number): number {
  return pts.filter((p) => (f(p) >= 0 ? 1 : -1) === p.label).length / pts.length;
}
