// P11.5: a toy of collapse in self-supervised learning. 24 items in 2-D (3 groups of 8), two noisy views of each, and an encoder that is
// one 2x2 matrix W (z = W x). Four losses: pull the two views together only; add negatives (InfoNCE on cosine similarity); add a variance
// term (VICReg without the covariance term); add variance and covariance terms (VICReg). Plain gradient descent, full batch, fresh
// augmentation noise at every step. Everything is deterministic: the data, the start of W and the noise of step t come from seeded
// generators, and tests/data/P11.5-reference.py repeats the computation in NumPy.

export type Mode = 'pull' | 'nce' | 'var' | 'vicreg';
export const MODES: Mode[] = ['pull', 'nce', 'var', 'vicreg'];
export const N = 24;
export const MAX_STEP = 300;
export const SIGMA = [0.2, 0.6]; // augmentation noise (standard deviation) in input coordinate 1 and 2
export const CENTRES = [[-1.6, 0.9], [1.6, 0.9], [0, -1.8]];
export const GROUP_STD = 0.45;
export const INIT_STD = 0.7;
export const TAU = 0.5;
export const GAMMA = 1;
export const EPS = 1e-4;
export const LR: Record<Mode, number> = { pull: 0.1, nce: 0.5, var: 0.02, vicreg: 0.02 };
export const WEIGHTS = { lam: 1, mu: 1, nu: 1 };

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
// one standard normal per call (Box-Muller, the sine half is thrown away)
export function normal(rng: () => number): number {
  const u1 = 1 - rng();
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

export type Mat = number[][]; // rows of length 2
export type Setup = { X: Mat; W: Mat; group: number[] };

export function setup(seed: number): Setup {
  const rng = mulberry32(seed);
  const X: Mat = [];
  const group: number[] = [];
  for (let i = 0; i < N; i++) {
    const g = Math.floor(i / 8);
    group.push(g);
    const a = normal(rng);
    const b = normal(rng);
    X.push([CENTRES[g][0] + GROUP_STD * a, CENTRES[g][1] + GROUP_STD * b]);
  }
  const W: Mat = [[0, 0], [0, 0]];
  for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) W[r][c] = INIT_STD * normal(rng);
  return { X, W, group };
}

// the two augmented views of every item at step t (independent noise, std SIGMA per coordinate)
export function views(X: Mat, seed: number, t: number): { xa: Mat; xb: Mat } {
  const rng = mulberry32(seed * 1000003 + 1000 + t);
  const xa: Mat = [];
  const xb: Mat = [];
  for (let i = 0; i < X.length; i++) xa.push([X[i][0] + SIGMA[0] * normal(rng), X[i][1] + SIGMA[1] * normal(rng)]);
  for (let i = 0; i < X.length; i++) xb.push([X[i][0] + SIGMA[0] * normal(rng), X[i][1] + SIGMA[1] * normal(rng)]);
  return { xa, xb };
}

export const encode = (W: Mat, X: Mat): Mat => X.map((x) => [W[0][0] * x[0] + W[0][1] * x[1], W[1][0] * x[0] + W[1][1] * x[1]]);

export type Terms = { total: number; inv: number; v: number; c: number; nce: number };
type Out = { terms: Terms; gA: Mat; gB: Mat };

const zeros = (n: number): Mat => Array.from({ length: n }, () => [0, 0]);

// variance and covariance terms of one branch and their gradients (VICReg, Equations 1 to 4, with d = 2)
function varCov(Z: Mat): { v: number; c: number; gv: Mat; gc: Mat } {
  const n = Z.length;
  const d = 2;
  const mean = [0, 0];
  for (const z of Z) { mean[0] += z[0] / n; mean[1] += z[1] / n; }
  const Zc = Z.map((z) => [z[0] - mean[0], z[1] - mean[1]]);
  const C = [[0, 0], [0, 0]];
  for (const z of Zc) for (let j = 0; j < 2; j++) for (let k = 0; k < 2; k++) C[j][k] += (z[j] * z[k]) / (n - 1);
  const S = [Math.sqrt(C[0][0] + EPS), Math.sqrt(C[1][1] + EPS)];
  let v = 0;
  for (let j = 0; j < 2; j++) v += Math.max(0, GAMMA - S[j]) / d;
  const c = (2 * C[0][1] * C[0][1]) / d;
  const gv = zeros(n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 2; j++) {
      const active = GAMMA - S[j] > 0 ? 1 : 0;
      gv[i][j] = (-(1 / d) * active * Zc[i][j]) / ((n - 1) * S[j]);
    }
  }
  const k = (4 / (d * (n - 1))) * C[0][1];
  const gc = Zc.map((z) => [k * z[1], k * z[0]]);
  const m = [0, 0];
  for (const z of gc) { m[0] += z[0] / n; m[1] += z[1] / n; }
  for (const z of gc) { z[0] -= m[0]; z[1] -= m[1]; }
  return { v, c, gv, gc };
}

// loss and gradients with respect to the two embedding batches Za and Zb
export function lossGrad(mode: Mode, Za: Mat, Zb: Mat): Out {
  const n = Za.length;
  if (mode === 'pull') {
    let inv = 0;
    const gA = zeros(n);
    const gB = zeros(n);
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
      const d = Za[i][j] - Zb[i][j];
      inv += (d * d) / n;
      gA[i][j] = (2 * d) / n;
      gB[i][j] = (-2 * d) / n;
    }
    return { terms: { total: inv, inv, v: 0, c: 0, nce: 0 }, gA, gB };
  }
  if (mode === 'nce') {
    // scores are cosines divided by tau (between -2 and 2), so the exponentials need no max-shift
    const na = new Float64Array(n), nb = new Float64Array(n);
    const ua = new Float64Array(2 * n), ub = new Float64Array(2 * n);
    for (let i = 0; i < n; i++) {
      na[i] = Math.hypot(Za[i][0], Za[i][1]) + 1e-9;
      nb[i] = Math.hypot(Zb[i][0], Zb[i][1]) + 1e-9;
      ua[2 * i] = Za[i][0] / na[i]; ua[2 * i + 1] = Za[i][1] / na[i];
      ub[2 * i] = Zb[i][0] / nb[i]; ub[2 * i + 1] = Zb[i][1] / nb[i];
    }
    const E = new Float64Array(n * n);
    const rs = new Float64Array(n), cs = new Float64Array(n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const e = Math.exp((ua[2 * i] * ub[2 * j] + ua[2 * i + 1] * ub[2 * j + 1]) / TAU);
      E[i * n + j] = e; rs[i] += e; cs[j] += e;
    }
    let l1 = 0, l2 = 0;
    for (let i = 0; i < n; i++) { l1 -= Math.log(E[i * n + i] / rs[i]) / n; l2 -= Math.log(E[i * n + i] / cs[i]) / n; }
    const nce = (l1 + l2) / 2;
    const gA = zeros(n), gB = zeros(n);
    const dua = new Float64Array(2 * n), dub = new Float64Array(2 * n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const e = E[i * n + j];
      const d = (e / rs[i] + e / cs[j] - (i === j ? 2 : 0)) / (2 * n * TAU);
      dua[2 * i] += d * ub[2 * j]; dua[2 * i + 1] += d * ub[2 * j + 1];
      dub[2 * j] += d * ua[2 * i]; dub[2 * j + 1] += d * ua[2 * i + 1];
    }
    for (let i = 0; i < n; i++) {
      const da = dua[2 * i] * ua[2 * i] + dua[2 * i + 1] * ua[2 * i + 1];
      gA[i][0] = (dua[2 * i] - da * ua[2 * i]) / na[i];
      gA[i][1] = (dua[2 * i + 1] - da * ua[2 * i + 1]) / na[i];
      const db = dub[2 * i] * ub[2 * i] + dub[2 * i + 1] * ub[2 * i + 1];
      gB[i][0] = (dub[2 * i] - db * ub[2 * i]) / nb[i];
      gB[i][1] = (dub[2 * i + 1] - db * ub[2 * i + 1]) / nb[i];
    }
    return { terms: { total: nce, inv: 0, v: 0, c: 0, nce }, gA, gB };
  }
  // variance and VICReg: loss = lam * s + mu * (v(Za) + v(Zb)) + nu * (c(Za) + c(Zb)) (the covariance part only for 'vicreg')
  const { lam, mu, nu } = WEIGHTS;
  const useCov = mode === 'vicreg';
  let inv = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) inv += ((Za[i][j] - Zb[i][j]) ** 2) / n;
  const A = varCov(Za);
  const B = varCov(Zb);
  const gA = zeros(n);
  const gB = zeros(n);
  for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
    const d = Za[i][j] - Zb[i][j];
    gA[i][j] = (lam * 2 * d) / n + mu * A.gv[i][j] + (useCov ? nu * A.gc[i][j] : 0);
    gB[i][j] = (-lam * 2 * d) / n + mu * B.gv[i][j] + (useCov ? nu * B.gc[i][j] : 0);
  }
  const v = A.v + B.v;
  const c = useCov ? A.c + B.c : 0;
  return { terms: { total: lam * inv + mu * v + nu * c, inv, v, c, nce: 0 }, gA, gB };
}

// the embedding that the loss looks at and the plot shows (unit length for InfoNCE)
export function embed(mode: Mode, W: Mat, X: Mat): Mat {
  const Z = encode(W, X);
  return mode === 'nce' ? Z.map((z) => { const r = Math.hypot(z[0], z[1]) + 1e-9; return [z[0] / r, z[1] / r]; }) : Z;
}

export function gradW(Ga: Mat, Gb: Mat, xa: Mat, xb: Mat): Mat {
  const G: Mat = [[0, 0], [0, 0]];
  for (let i = 0; i < xa.length; i++) for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) G[r][c] += Ga[i][r] * xa[i][c] + Gb[i][r] * xb[i][c];
  return G;
}

// one training step at step number t (0-based); returns the new W
export function stepW(mode: Mode, W: Mat, X: Mat, seed: number, t: number): Mat {
  const { xa, xb } = views(X, seed, t);
  const { gA, gB } = lossGrad(mode, encode(W, xa), encode(W, xb));
  const G = gradW(gA, gB, xa, xb);
  return W.map((row, r) => row.map((w, c) => w - LR[mode] * G[r][c]));
}

// loss terms of the batch that step t would use, for the current W (no update)
export function termsAt(mode: Mode, W: Mat, X: Mat, seed: number, t: number): Terms {
  const { xa, xb } = views(X, seed, t);
  return lossGrad(mode, encode(W, xa), encode(W, xb)).terms;
}

export function trainTo(mode: Mode, seed: number, steps: number): { W: Mat; X: Mat; group: number[] } {
  const s = setup(seed);
  let W = s.W;
  for (let t = 0; t < steps; t++) W = stepW(mode, W, s.X, seed, t);
  return { W, X: s.X, group: s.group };
}

export type Stats = { sd: [number, number]; corr: number; rank: number; maxAbs: number };
export function stats(Z: Mat): Stats {
  const n = Z.length;
  const m = [0, 0];
  for (const z of Z) { m[0] += z[0] / n; m[1] += z[1] / n; }
  let a = 0, b = 0, c = 0;
  for (const z of Z) { const x = z[0] - m[0]; const y = z[1] - m[1]; a += (x * x) / (n - 1); b += (x * y) / (n - 1); c += (y * y) / (n - 1); }
  const mid = (a + c) / 2;
  const rad = Math.sqrt(((a - c) / 2) ** 2 + b * b);
  const e1 = Math.max(mid + rad, 1e-12);
  const e2 = Math.max(mid - rad, 1e-12);
  const p1 = e1 / (e1 + e2);
  const p2 = e2 / (e1 + e2);
  const rank = Math.exp(-(p1 * Math.log(p1) + p2 * Math.log(p2)));
  let maxAbs = 0;
  for (const z of Z) maxAbs = Math.max(maxAbs, Math.abs(z[0]), Math.abs(z[1]));
  return { sd: [Math.sqrt(a), Math.sqrt(c)], corr: b / Math.sqrt(Math.max(a * c, 1e-24)), rank, maxAbs };
}

export type Verdict = 'start' | 'complete' | 'dimensional' | 'spread' | 'partial';
export function verdict(s: Stats, step: number): Verdict {
  if (step === 0) return 'start';
  if (Math.max(s.sd[0], s.sd[1]) < 0.25) return 'complete';
  if (s.rank < 1.1) return 'dimensional';
  if (s.rank > 1.8 && Math.min(s.sd[0], s.sd[1]) > 0.5) return 'spread';
  return 'partial';
}
