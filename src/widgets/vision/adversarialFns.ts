// Helpers for P5.17: the P4.10 digits network (64-32-10, ReLU), its gradient with respect to the input pixels,
// FGSM and random-sign perturbations. Pixels are floats in 0-1 (ink count 0-16 divided by 16).
import model from '../neural-networks/mlpDigitsModel.json';

export const W1: number[][] = model.W1;
export const b1: number[] = model.b1;
export const W2: number[][] = model.W2;
export const b2: number[] = model.b2;
export const CHARS = '0123456789abcdefg';

export function decode(s: string): number[] {
  return Array.from(s, (c) => CHARS.indexOf(c) / 16);
}

export function logits(x: number[]): number[] {
  const h = new Array(32);
  for (let j = 0; j < 32; j++) {
    let z = b1[j];
    const w = W1[j];
    for (let i = 0; i < 64; i++) z += w[i] * x[i];
    h[j] = z > 0 ? z : 0;
  }
  const out = new Array(10);
  for (let k = 0; k < 10; k++) {
    let z = b2[k];
    const w = W2[k];
    for (let j = 0; j < 32; j++) z += w[j] * h[j];
    out[k] = z;
  }
  return out;
}

export function softmax(z: number[]): number[] {
  const m = Math.max(...z);
  const e = z.map((v) => Math.exp(v - m));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / s);
}

export function argmax(v: number[]): number {
  let b = 0;
  for (let i = 1; i < v.length; i++) if (v[i] > v[b]) b = i;
  return b;
}

/** Gradient of the cross-entropy loss of class `label` with respect to the 64 input pixels (backpropagation). */
export function inputGrad(x: number[], label: number): number[] {
  const z1 = new Array(32);
  for (let j = 0; j < 32; j++) {
    let z = b1[j];
    const w = W1[j];
    for (let i = 0; i < 64; i++) z += w[i] * x[i];
    z1[j] = z;
  }
  const h = z1.map((v) => (v > 0 ? v : 0));
  const out = new Array(10);
  for (let k = 0; k < 10; k++) {
    let z = b2[k];
    for (let j = 0; j < 32; j++) z += W2[k][j] * h[j];
    out[k] = z;
  }
  const g2 = softmax(out);
  g2[label] -= 1;
  const g1 = new Array(32).fill(0);
  for (let j = 0; j < 32; j++) {
    if (z1[j] <= 0) continue;
    let s = 0;
    for (let k = 0; k < 10; k++) s += g2[k] * W2[k][j];
    g1[j] = s;
  }
  const g = new Array(64).fill(0);
  for (let j = 0; j < 32; j++) {
    if (g1[j] === 0) continue;
    for (let i = 0; i < 64; i++) g[i] += g1[j] * W1[j][i];
  }
  return g;
}

export const signOf = (v: number) => (v > 0 ? 1 : v < 0 ? -1 : 0);

export function clip01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function perturb(x: number[], dir: number[], eps: number): number[] {
  return x.map((v, i) => clip01(v + eps * dir[i]));
}

/** A fixed pattern of 64 random signs for one image (seeded, so the picture does not change when the slider moves). */
export function randomSigns(seed: number): number[] {
  let a = (seed * 2654435761 + 12345) >>> 0;
  return Array.from({ length: 64 }, () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296 < 0.5 ? -1 : 1;
  });
}

/** Smallest epsilon on a 0.005 grid (up to 0.6) at which the prediction differs from `label`, or null. */
export function flipEps(x: number[], dir: number[], label: number): number | null {
  for (let n = 1; n <= 120; n++) {
    const e = n / 200;
    if (argmax(logits(perturb(x, dir, e))) !== label) return Math.round(e * 1000) / 1000;
  }
  return null;
}


