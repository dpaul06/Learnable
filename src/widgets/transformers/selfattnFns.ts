// P7.2: self-attention in its simplest form, on hand-made 2-number vectors.
// scores = X X^T (dot product of every pair), weights = softmax of each row, output = weights times X.
// The vectors are invented for the lesson: first number "water-ness", second number "money-ness". Nothing is trained.

export type Vec = [number, number];

export const VECS: Record<string, Vec> = {
  the: [0.5, 0.5],
  river: [2, 0],
  bank: [1, 1],
  loan: [0, 2],
  she: [0.2, 0],
  sat: [0.8, -0.2],
  on: [0.4, -0.3],
  repaid: [0.2, 1.5],
};

export interface Preset { id: string; label: string; words: string[] }

export const PRESETS: Preset[] = [
  { id: 'river', label: 'She sat on the river bank', words: ['she', 'sat', 'on', 'the', 'river', 'bank'] },
  { id: 'loan', label: 'She repaid the bank loan', words: ['she', 'repaid', 'the', 'bank', 'loan'] },
];

export const vectorsOf = (words: string[]): Vec[] => words.map((w) => VECS[w]);

export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1];

/** softmax of one row, with the maximum subtracted first (same result, no overflow) */
export function softmax(row: number[]): number[] {
  const m = Math.max(...row);
  const e = row.map((v) => Math.exp(v - m));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / s);
}

/** scores of row i against every token (including itself), their softmax weights, and the weighted average */
export function attendRow(X: Vec[], i: number) {
  const scores = X.map((x) => dot(X[i], x));
  const weights = softmax(scores);
  const out: Vec = [0, 0];
  weights.forEach((w, j) => { out[0] += w * X[j][0]; out[1] += w * X[j][1]; });
  return { scores, weights, out };
}

/** the whole layer: every row at once */
export function attendAll(X: Vec[]) {
  const rows = X.map((_, i) => attendRow(X, i));
  return { S: rows.map((r) => r.scores), A: rows.map((r) => r.weights), Y: rows.map((r) => r.out) };
}

export const permute = <T,>(rows: T[], order: number[]): T[] => order.map((k) => rows[k]);
