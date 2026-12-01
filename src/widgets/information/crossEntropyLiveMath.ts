// P1.E3: helpers for the cross-entropy widget. Cross-entropy H(p, q) = sum of p * (-log q) over the classes with p > 0.
// A class with p = 0 adds 0 (0 * log q = 0, even when q = 0). A class with p > 0 and q = 0 makes the whole sum infinite.

import { EPS, termBits } from './entropyMath';

export const KMIN = 2;
export const KMAX = 6;
export const LETTERS = 'ABCDEF';
export const LOGIT_MIN = -8;
export const LOGIT_MAX = 8;

/** One class's contribution to the cross-entropy in bits: -p log2 q. Zero if p = 0, infinite if p > 0 and q = 0. */
export function ceTermBits(p: number, q: number): number {
  if (p <= EPS) return 0;
  if (q <= EPS) return Infinity;
  if (q >= 1 - EPS) return 0;
  return -p * Math.log2(q);
}
export const crossEntropyBits = (p: number[], q: number[]) => p.reduce((s, pi, i) => s + ceTermBits(pi, q[i]), 0);
export const entropyOf = (p: number[]) => p.reduce((s, x) => s + termBits(x), 0);
/** The extra over the entropy, H(p, q) - H(p). Infinite when the cross-entropy is. */
export const extraBits = (p: number[], q: number[]) => {
  const c = crossEntropyBits(p, q);
  return Number.isFinite(c) ? Math.max(0, c - entropyOf(p)) : Infinity;
};

export function softmax(z: number[]): number[] {
  const m = Math.max(...z);
  const e = z.map((v) => Math.exp(v - m));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / s);
}
/** Logits that give back q (up to adding one number to all of them). Probabilities below 0.0001 are floored. */
export function logitsOf(q: number[]): number[] {
  const l = q.map((v) => Math.log(Math.max(v, 1e-4)));
  const m = Math.max(...l);
  return l.map((v) => Math.max(LOGIT_MIN, Math.min(LOGIT_MAX, +(v - m + 3).toFixed(1))));
}

export const sameP = (a: number[], b: number[]) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < 1e-6);
export const argmax = (p: number[]) => p.reduce((b, x, i) => (x > p[b] ? i : b), 0);

export type TargetKey = 'onehot' | 'smooth' | 'soft';
const SOFT: Record<number, number[]> = {
  2: [0.7, 0.3],
  3: [0.7, 0.2, 0.1],
  4: [0.5, 0.25, 0.15, 0.1],
  5: [0.5, 0.25, 0.15, 0.07, 0.03],
  6: [0.4, 0.25, 0.15, 0.1, 0.06, 0.04],
};
/** The three true distributions for K classes. Smoothed: (1 - 0.1) times one-hot plus 0.1 / K on every class. */
export function target(key: TargetKey, k: number): number[] {
  if (key === 'onehot') return Array.from({ length: k }, (_, i) => (i === 0 ? 1 : 0));
  if (key === 'smooth') return Array.from({ length: k }, (_, i) => (i === 0 ? 0.9 : 0) + 0.1 / k);
  return [...SOFT[k]];
}
export const TARGETS: { key: TargetKey; name: string }[] = [
  { key: 'onehot', name: 'One-hot' },
  { key: 'smooth', name: 'Smoothed' },
  { key: 'soft', name: 'Soft' },
];

export type ModelKey = 'match' | 'uniform' | 'wrong' | 'zero' | 'lesson';
/** Model presets, given the current true distribution p. "wrong" puts 0.001 on the most likely true class and about 0.9 on a different one. */
export function model(key: ModelKey, p: number[]): number[] {
  const k = p.length;
  const a = argmax(p);
  if (key === 'match') return [...p];
  if (key === 'uniform') return Array(k).fill(1 / k);
  if (key === 'zero') return Array.from({ length: k }, (_, i) => (i === a ? 0 : 1 / (k - 1)));
  if (key === 'wrong') {
    const b = (a + 1) % k;
    if (k === 2) return p.map((_, i) => (i === a ? 0.001 : 0.999));
    const rest = (1 - 0.001 - 0.9) / (k - 2);
    return p.map((_, i) => (i === a ? 0.001 : i === b ? 0.9 : rest));
  }
  return [0.5, 0.25, 0.25];
}
export const MODELS: { key: ModelKey; name: string }[] = [
  { key: 'match', name: 'Matches p' },
  { key: 'uniform', name: 'Uniform guess' },
  { key: 'wrong', name: 'Confident and wrong' },
  { key: 'zero', name: 'Zero on a true class' },
];
