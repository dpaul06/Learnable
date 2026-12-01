// P3.A10: pure helpers for the reliability-diagram widget. No Svelte here so tests and scripts can import them.
// Data: a made-up set. Every case has a hidden true logit z ~ Normal(MU, SD) and an outcome y ~ Bernoulli(sigmoid(z)).
// A model that is "honest" reports sigmoid(z). A model with sharpness k reports sigmoid(k z): k > 1 is
// over-confident, k < 1 under-confident. A "base rate only" model reports one constant for every case.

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

export const N_SET = 1000; // cases in the calibration set and in the test set
export const MU = -0.5;
export const SD = 1.8;
export const EPS = 1e-12;

export type Row = { z: number; y: number };
export type Sets = { seed: number; cal: Row[]; test: Row[] };

export const sigmoid = (s: number) => (s >= 0 ? 1 / (1 + Math.exp(-s)) : Math.exp(s) / (1 + Math.exp(s)));
export const logit = (p: number) => Math.log(p / (1 - p));

export function makeSets(seed: number): Sets {
  const rnd = mulberry32(seed);
  const gauss = () => {
    const u = 1 - rnd();
    const v = rnd();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const draw = (): Row => {
    const z = MU + SD * gauss();
    const y = rnd() < sigmoid(z) ? 1 : 0;
    return { z, y };
  };
  const cal = Array.from({ length: N_SET }, draw);
  const test = Array.from({ length: N_SET }, draw);
  return { seed, cal, test };
}

export type Bins = { B: number; count: number[]; meanP: number[]; obs: number[] };

/** Equal-width bins on [0, 1]: bin b holds p with b/B <= p < (b+1)/B, and p = 1 goes in the last bin. */
export function binIndex(p: number, B: number): number {
  return Math.min(Math.floor(p * B), B - 1);
}

export function reliability(p: number[], y: number[], B: number): Bins {
  const count = new Array(B).fill(0);
  const sp = new Array(B).fill(0);
  const sy = new Array(B).fill(0);
  p.forEach((pi, i) => {
    const b = binIndex(pi, B);
    count[b] += 1;
    sp[b] += pi;
    sy[b] += y[i];
  });
  return {
    B,
    count,
    meanP: count.map((c, b) => (c ? sp[b] / c : NaN)),
    obs: count.map((c, b) => (c ? sy[b] / c : NaN)),
  };
}

/** Expected calibration error: sum over bins of (n_b / N) * |observed_b - meanP_b|. */
export function ece(bins: Bins): number {
  const N = bins.count.reduce((a, c) => a + c, 0);
  let s = 0;
  bins.count.forEach((c, b) => {
    if (c) s += (c / N) * Math.abs(bins.obs[b] - bins.meanP[b]);
  });
  return s;
}

/** Signed gap: positive when the predictions are farther from 0.5 than the outcomes (over-confident). */
export function signedGap(bins: Bins): number {
  const N = bins.count.reduce((a, c) => a + c, 0);
  let s = 0;
  bins.count.forEach((c, b) => {
    if (c) s += (c / N) * Math.sign(bins.meanP[b] - 0.5) * (bins.meanP[b] - bins.obs[b]);
  });
  return s;
}

export const brier = (p: number[], y: number[]) => p.reduce((a, pi, i) => a + (pi - y[i]) ** 2, 0) / p.length;

export function logLoss(p: number[], y: number[]): number {
  let s = 0;
  p.forEach((pi, i) => {
    const q = Math.min(1 - EPS, Math.max(EPS, pi));
    s += y[i] === 1 ? -Math.log(q) : -Math.log(1 - q);
  });
  return s / p.length;
}

/** Area under the ROC curve = P(score of a random positive > score of a random negative), ties count one half. */
export function auc(p: number[], y: number[]): number {
  const idx = p.map((_, i) => i).sort((a, b) => p[a] - p[b]);
  const rank = new Array(p.length).fill(0);
  let i = 0;
  while (i < idx.length) {
    let j = i;
    while (j + 1 < idx.length && p[idx[j + 1]] === p[idx[i]]) j++;
    const r = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) rank[idx[k]] = r;
    i = j + 1;
  }
  let np = 0;
  let sr = 0;
  y.forEach((yi, k) => {
    if (yi === 1) {
      np += 1;
      sr += rank[k];
    }
  });
  const nn = y.length - np;
  return np === 0 || nn === 0 ? NaN : (sr - (np * (np + 1)) / 2) / (np * nn);
}

/** Temperature scaling: the T that minimises the log loss of sigmoid(s / T). Newton on beta = 1 / T (convex). */
export function fitTemperature(s: number[], y: number[]): number {
  let beta = 1;
  for (let it = 0; it < 50; it++) {
    let g = 0;
    let h = 0;
    s.forEach((si, i) => {
      const q = sigmoid(beta * si);
      g += (q - y[i]) * si;
      h += q * (1 - q) * si * si;
    });
    if (h < 1e-12) break;
    const step = g / h;
    beta = Math.max(1e-3, beta - step);
    if (Math.abs(step) < 1e-10) break;
  }
  return 1 / beta;
}

/** Platt scaling: the a and b that minimise the log loss of sigmoid(a * s + b) (Newton, tiny ridge for safety). */
export function fitPlatt(s: number[], y: number[]): { a: number; b: number } {
  let a = 0;
  let b = 0;
  for (let it = 0; it < 60; it++) {
    let ga = 1e-9 * a;
    let gb = 0;
    let haa = 1e-9;
    let hab = 0;
    let hbb = 1e-9;
    s.forEach((si, i) => {
      const q = sigmoid(a * si + b);
      const r = q - y[i];
      const w = q * (1 - q);
      ga += r * si;
      gb += r;
      haa += w * si * si;
      hab += w * si;
      hbb += w;
    });
    const det = haa * hbb - hab * hab;
    if (!(det > 1e-14)) break;
    const da = (hbb * ga - hab * gb) / det;
    const db = (haa * gb - hab * ga) / det;
    a -= da;
    b -= db;
    if (Math.abs(da) + Math.abs(db) < 1e-10) break;
  }
  return { a, b };
}

export const meanY = (rows: Row[]) => rows.reduce((a, r) => a + r.y, 0) / rows.length;
