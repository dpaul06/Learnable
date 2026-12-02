// P4.21 widget maths: a made-up embedding table (8 tokens x 4 numbers, not trained), the lookup, the equivalent
// one-hot product, the gradient of a lookup and cosine similarity. Checked against NumPy in tests/P4.21.spec.ts.
export const NAMES = ['the', 'cat', 'dog', 'sat', 'ran', 'mat', 'rug', 'on'];
export const V = NAMES.length;
export const D = 4;
export const MAX_T = 6;

export const TABLE: number[][] = [
  [-0.9, -0.7, 0.0, 0.3],
  [1.0, 0.7, 0.6, -0.2],
  [0.8, 1.0, 0.5, 0.1],
  [0.9, -0.8, -0.6, 0.4],
  [1.0, -0.4, -0.7, -0.1],
  [-0.9, 0.8, 0.4, 0.2],
  [-0.6, 1.0, 0.5, -0.3],
  [-0.6, -1.0, 0.1, -0.4],
];

// the gradient that arrives at the output of the lookup for each position t (from the layers above, made up)
export const UPSTREAM: number[][] = [
  [0.2, -0.4, 0.1, 0.3],
  [-0.5, 0.6, 0.2, -0.1],
  [0.4, 0.1, -0.3, 0.5],
  [-0.2, 0.3, 0.4, -0.6],
  [0.3, -0.2, 0.2, 0.1],
  [0.1, 0.5, -0.4, 0.2],
];

export const lookup = (ids: number[]): number[][] => ids.map((i) => TABLE[i].slice());

export const oneHot = (ids: number[]): number[][] => ids.map((i) => NAMES.map((_, k) => (k === i ? 1 : 0)));

export function matmul(a: number[][], b: number[][]): number[][] {
  return a.map((row) => b[0].map((_, j) => row.reduce((s, v, k) => s + v * b[k][j], 0)));
}

// gradient of the table: S^T G, built by adding each position's gradient to the row it used
export function gradTable(ids: number[]): number[][] {
  const g = TABLE.map((r) => r.map(() => 0));
  ids.forEach((id, t) => UPSTREAM[t].forEach((v, j) => { g[id][j] += v; }));
  return g;
}

export const counts = (ids: number[]): number[] => NAMES.map((_, k) => ids.filter((i) => i === k).length);

export function cosine(a: number[], b: number[]): number {
  const dot = a.reduce((s, v, i) => s + v * b[i], 0);
  const na = Math.sqrt(a.reduce((s, v) => s + v * v, 0));
  const nb = Math.sqrt(b.reduce((s, v) => s + v * v, 0));
  return dot / (na * nb);
}

export const fmt = (v: number, k = 1): string => {
  const s = (Math.abs(v) < 0.5 * 10 ** -k ? 0 : v).toFixed(k);
  return s.replace('-', '−');
};
