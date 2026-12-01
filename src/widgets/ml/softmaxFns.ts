// P3.A8: softmax helpers and the trained toy model, kept apart from the Svelte files so tests can check them.

/** Stable softmax of z / T: subtract the largest scaled logit first (P1.G2). */
export function softmaxT(z: number[], T = 1): number[] {
  const s = z.map((v) => v / T);
  const m = Math.max(...s);
  const e = s.map((v) => Math.exp(v - m));
  const sum = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / sum);
}

/** Log-sum-exp of z / T, stable. */
export function lseT(z: number[], T = 1): number {
  const s = z.map((v) => v / T);
  const m = Math.max(...s);
  return m + Math.log(s.reduce((a, v) => a + Math.exp(v - m), 0));
}

/** Cross-entropy of the true class c, computed from the logits: LSE - z_c (all scaled by T). */
export function lossFromLogits(z: number[], c: number, T = 1): number {
  return lseT(z, T) - z[c] / T;
}

/** A probability for display: no NaN, no endless digits. */
export function showP(p: number): string {
  if (!Number.isFinite(p)) return '?';
  if (p === 0) return '0';
  if (p < 1e-4) return p.toExponential(1).replace('e-', 'e−');
  return p.toFixed(4);
}

export function showNum(v: number, digits = 2): string {
  if (!Number.isFinite(v)) return '?';
  const s = v.toFixed(digits);
  return s.startsWith('-') && Number(s) !== 0 ? '−' + s.slice(1) : s.replace(/^-/, '');
}

export const CLASS_NAMES = ['A', 'B', 'C', 'D'];

/** The made-up 2-D data of the lesson: 8 points per class (rounded to one decimal; the same numbers as the code cells). */
export const DATA_X: number[][] = [
  [0.7, -3.8], [-1.0, -1.6], [-2.0, -1.2], [-3.7, -1.3], [-2.5, 2.7], [-1.3, -1.4], [-1.8, -1.7], [-2.7, -1.4],
  [2.0, -1.3], [2.6, -1.2], [1.5, 0.7], [2.1, -1.6], [1.3, -0.4], [3.6, -1.3], [1.2, 0.1], [0.5, -1.3],
  [1.0, 2.2], [0.1, 2.3], [-3.1, 2.7], [-1.1, -0.2], [0.3, 2.4], [-0.5, 0.4], [0.0, 1.5], [1.5, 2.4],
];
export const DATA_Y: number[] = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2];

/** Weights and biases after 200 full-batch gradient-descent steps (learning rate 0.5, started at zero). */
export const TRAINED_W: number[][] = [
  [-2.144904897554696, -0.9814555591156368],
  [2.205651267763135, -0.07285083723419197],
  [-0.06074637020843878, 1.0543063963498287],
];
export const TRAINED_B: number[] = [-0.6236005723057239, -0.419048142522870, 1.042648714828595];

export function logits(x: number[], W = TRAINED_W, b = TRAINED_B): number[] {
  return W.map((w, k) => w[0] * x[0] + w[1] * x[1] + b[k]);
}
