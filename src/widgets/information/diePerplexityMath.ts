// P1.E5: helpers for the "perplexity of a die" widget. For a die with face probabilities p, the entropy is
// H(p) = sum of p * (-log2 p), and the perplexity is 2^H (the same number as e^H when H is measured in nats).
// A model q for the die has cross-entropy H(p, q) = sum of p * (-log2 q), and its perplexity is 2^H(p, q).

export const FACES = 6;
export const EPS = 1e-9;

const term = (p: number) => (p <= EPS ? 0 : -p * Math.log2(p));

export const entropyBits = (p: number[]) => p.reduce((s, v) => s + term(v), 0);
export const perplexity = (p: number[]) => Math.pow(2, entropyBits(p));

/** Cross-entropy of the model q for data from p, in bits; Infinity when q = 0 on a face that p can show. */
export function crossBits(p: number[], q: number[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    if (p[i] <= EPS) continue;
    if (q[i] <= EPS) return Infinity;
    s += -p[i] * Math.log2(q[i]);
  }
  return s;
}

export const uniform = (k = FACES) => Array(k).fill(1 / k);

export const DIE_PRESETS: { key: string; name: string; p: number[] }[] = [
  { key: 'fair', name: 'Fair', p: uniform() },
  { key: 'loaded', name: 'Loaded', p: [0.5, 0.1, 0.1, 0.1, 0.1, 0.1] },
  { key: 'certain', name: 'Nearly certain', p: [0.95, 0.01, 0.01, 0.01, 0.01, 0.01] },
  { key: 'two', name: 'Two faces', p: [0.5, 0.5, 0, 0, 0, 0] },
];

export const MODEL_PRESETS: { key: string; name: string; make: (p: number[]) => number[] }[] = [
  { key: 'same', name: 'Same as the truth', make: (p) => [...p] },
  { key: 'fair', name: 'Fair die', make: () => uniform() },
  { key: 'bold', name: 'Face 1 underrated', make: () => [0.1, 0.18, 0.18, 0.18, 0.18, 0.18] },
  { key: 'rules', name: 'Rules out face 6', make: () => [0.2, 0.2, 0.2, 0.2, 0.2, 0] },
];

export const sameDist = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-6);

/** Set one face to h; the others keep their ratios and share what is left (uniform if they were all 0). */
export function setFace(p: number[], i: number, h: number): number[] {
  const k = p.length;
  const hh = Math.min(1, Math.max(0, h));
  const others = p.reduce((s, v, j) => (j === i ? s : s + v), 0);
  const out = p.map((v, j) => (j === i ? hh : others > EPS ? (v * (1 - hh)) / others : (1 - hh) / (k - 1)));
  return out.map((v) => (v < EPS ? 0 : v));
}

export function fmtN(x: number, d = 3): string {
  if (!Number.isFinite(x)) return '∞';
  return String(+x.toFixed(d));
}
