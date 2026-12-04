// P7.3: queries, keys and values step by step, on the hand-made 2-number vectors of P7.2 (selfattnFns.ts).
// Q = X W_Q, K = X W_K, V = X W_V (rows are tokens); R = Q K^T; S = R / sqrt(d_k); A = softmax of each row of S; Z = A V.
// The three matrices W below are made up for the lesson, not trained.
import { VECS } from './selfattnFns';

export type Mat = number[][];

export const DEFAULT_W: { Q: Mat; K: Mat; V: Mat } = {
  Q: [[1, 0], [0, 2]],
  K: [[0, 2], [1, 1]],
  V: [[1, 0], [0, 1]],
};

export interface QkvPreset { id: string; label: string; words: string[] }
export const QKV_PRESETS: QkvPreset[] = [
  { id: 'river', label: 'the river bank', words: ['the', 'river', 'bank'] },
  { id: 'loan', label: 'the bank loan', words: ['the', 'bank', 'loan'] },
];

export const xOf = (words: string[]): Mat => words.map((w) => [...VECS[w]]);

export const matmul = (a: Mat, b: Mat): Mat =>
  a.map((row) => b[0].map((_, c) => row.reduce((s, v, k) => s + v * b[k][c], 0)));
export const transpose = (a: Mat): Mat => a[0].map((_, c) => a.map((r) => r[c]));

/** softmax of one row, with the maximum subtracted first (same result, no overflow) */
export function softmax(row: number[]): number[] {
  const m = Math.max(...row);
  const e = row.map((v) => Math.exp(v - m));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / s);
}

export interface QkvResult { X: Mat; Q: Mat; K: Mat; V: Mat; R: Mat; S: Mat; A: Mat; Z: Mat; raw: Mat; dk: number }

/** the whole layer for one sentence; `raw` are the weights of the simplest form of P7.2 (scores X X^T), for comparison */
export function qkv(X: Mat, W: { Q: Mat; K: Mat; V: Mat }): QkvResult {
  const Q = matmul(X, W.Q), K = matmul(X, W.K), V = matmul(X, W.V);
  const dk = Q[0].length;
  const R = matmul(Q, transpose(K));
  const S = R.map((row) => row.map((v) => v / Math.sqrt(dk)));
  const A = S.map(softmax);
  const Z = matmul(A, V);
  const raw = matmul(X, transpose(X)).map(softmax);
  return { X, Q, K, V, R, S, A, Z, raw, dk };
}

export const STEPS = [
  { id: 'inputs', label: 'Inputs' },
  { id: 'project', label: 'Project' },
  { id: 'scores', label: 'Scores' },
  { id: 'softmax', label: 'Softmax' },
  { id: 'sum', label: 'Mix' },
];
