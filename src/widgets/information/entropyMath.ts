// P1.E2: helpers for the entropy widget. Entropy H = sum of p * (-log p) over the outcomes with p > 0;
// an outcome with p = 0 contributes 0 (the convention 0 * log 0 = 0, which is the limit as p goes to 0).

export const KMIN = 2;
export const KMAX = 8;
export const LETTERS = 'ABCDEFGH';
export const EPS = 1e-9;

/** One outcome's contribution to the entropy in bits: p * (-log2 p), and 0 when p = 0. */
export const termBits = (p: number) => (p <= EPS ? 0 : p >= 1 - EPS ? 0 : -p * Math.log2(p));
export const surpriseBits = (p: number) => (p <= EPS ? Infinity : p >= 1 - EPS ? 0 : -Math.log2(p));
export const entropyBits = (p: number[]) => p.reduce((s, q) => s + termBits(q), 0);
export const binaryEntropy = (q: number) => termBits(q) + termBits(1 - q);

/** The probability of one bar is set to h; the other bars keep their ratios and share what is left (sum stays 1). */
export function setBar(p: number[], i: number, h: number): number[] {
  const k = p.length;
  const hh = Math.min(1, Math.max(0, h));
  const others = p.reduce((s, q, j) => (j === i ? s : s + q), 0);
  const out = p.map((q, j) => (j === i ? hh : others > EPS ? (q * (1 - hh)) / others : (1 - hh) / (k - 1)));
  return out.map((q) => (q < EPS ? 0 : q));
}

/** More outcomes are added with probability 0; fewer outcomes are cut off and the rest rescaled (uniform if nothing is left). */
export function resizeTo(p: number[], k: number): number[] {
  if (k >= p.length) return [...p, ...Array(k - p.length).fill(0)];
  const cut = p.slice(0, k);
  const s = cut.reduce((a, b) => a + b, 0);
  return s > EPS ? cut.map((q) => q / s) : Array(k).fill(1 / k);
}

export const uniform = (k: number) => Array(k).fill(1 / k);
export const sameDist = (a: number[], b: number[]) => a.length === b.length && a.every((q, i) => Math.abs(q - b[i]) < 1e-6);

export const PRESETS: { key: string; name: string; p: number[] }[] = [
  { key: 'uniform', name: 'Uniform', p: uniform(4) },
  { key: 'certain', name: 'One certain', p: [1, 0, 0, 0] },
  { key: 'coin', name: 'Coin 0.9 / 0.1', p: [0.9, 0.1] },
  { key: 'dyadic', name: 'Halves: ½, ¼, ⅛, ⅛', p: [0.5, 0.25, 0.125, 0.125] },
  { key: 'peaked', name: 'Peaked', p: [0.8, 0.1, 0.05, 0.03, 0.02] },
  { key: 'die', name: 'Fair die', p: uniform(6) },
];

/** A probability for students: up to 3 decimals, "<0.001" when positive but smaller. */
export function fmtProb(p: number): string {
  if (p <= EPS) return '0';
  const s = String(+p.toFixed(3));
  return s === '0' ? '<0.001' : s;
}

/** True when p is 1/2^k for a whole number k (k = 0 to 12). */
export function isPowerOfHalf(p: number): boolean {
  if (p <= EPS) return false;
  const b = -Math.log2(p);
  return Math.abs(b - Math.round(b)) < 1e-9 && b < 13;
}
