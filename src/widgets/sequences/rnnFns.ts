// P6.5: the Elman RNN forward pass used by the unrolling widget, and its two tasks.
//   h_t = tanh(W_xh x_t + W_hh h_{t-1} + b_h),  y_t = W_hy h_t + b_y,  h_0 = 0.
// Task "words": hand-set weights (3 hidden units, 2 input features); task "parity": weights trained with PyTorch.
import parityWeights from './rnnParityWeights.json';

export interface RnnWeights {
  Wxh: number[][]; // (d_h, d)
  Whh: number[][]; // (d_h, d_h)
  bh: number[]; // (d_h,)
  Why: number[][]; // (d_y, d_h)
  by: number[]; // (d_y,)
}

export interface RnnRun {
  a: number[][]; // pre-activations, index t-1 for step t
  h: number[][]; // h[0] = h_0 = zeros, h[t] = state after t tokens
  y: number[][]; // y[t-1] for step t
  wx: number[][]; // W_xh x_t per step
  wh: number[][]; // W_hh h_{t-1} per step
}

const dot = (row: number[], v: number[]) => row.reduce((s, w, i) => s + w * v[i], 0);

/** One step: returns pre-activation parts, new state and output. */
export function cellStep(w: RnnWeights, x: number[], hPrev: number[]) {
  const wx = w.Wxh.map((r) => dot(r, x));
  const wh = w.Whh.map((r) => dot(r, hPrev));
  const a = wx.map((v, i) => v + wh[i] + w.bh[i]);
  const h = a.map(Math.tanh);
  const y = w.Why.map((r, i) => dot(r, h) + w.by[i]);
  return { wx, wh, a, h, y };
}

export function forward(w: RnnWeights, X: number[][]): RnnRun {
  const dh = w.bh.length;
  const out: RnnRun = { a: [], h: [new Array(dh).fill(0)], y: [], wx: [], wh: [] };
  for (const x of X) {
    const s = cellStep(w, x, out.h[out.h.length - 1]);
    out.a.push(s.a);
    out.h.push(s.h);
    out.y.push(s.y);
    out.wx.push(s.wx);
    out.wh.push(s.wh);
  }
  return out;
}

// ---------- Task 1: words (hand-set weights) ----------
export const NEG = new Set(['not', 'never', 'no']);
export const ART = new Set(['the', 'a', 'an']);
/** Hand-made 2-number code of a word: (is a negation word, is an article). */
export const wordVec = (t: string): number[] => [NEG.has(t) ? 1 : 0, ART.has(t) ? 1 : 0];

export const SENTENCES: string[][] = [
  'the cat did not sit on the mat .'.split(' '),
  'the dog sat on the rug .'.split(' '),
  'a cat saw the dog and did not run .'.split(' '),
];
export const WORD_DEFAULT_LOOP = 3;
export const wordWeights = (loop = WORD_DEFAULT_LOOP): RnnWeights => ({
  Wxh: [[3, 0], [0, 3], [0, 0]],
  Whh: [[loop, 0, 0], [0, 0, 0], [0, 3, 0]],
  bh: [0, 0, 0],
  Why: [[4, 0, 0], [0, 0, 4]],
  by: [-2, -2],
});
export const WORD_UNITS = ['negation seen', 'word is an article', 'previous word was an article'];
export const WORD_OUTS = ['negation seen so far?', 'directly after an article?'];
export const WORD_X = ['is a negation word', 'is an article'];

// ---------- Task 2: parity (trained with PyTorch, weights rounded to 2 decimals) ----------
export const PARITY: RnnWeights = parityWeights as RnnWeights;
export const PARITY_OUTS = ['odd number of 1s so far?'];
export const PARITY_X = ['the bit'];
export const parityVec = (t: string): number[] => [t === '1' ? 1 : 0];
export const PARITY_PRESETS = ['1011', '110101', '11111111'];
export const PARITY_MAX = 10;

export const dh = (w: RnnWeights) => w.bh.length;
export const sgn = (v: number, digits = 2) => {
  const s = Math.abs(v) < 0.5 * 10 ** -digits ? (0).toFixed(digits) : v.toFixed(digits);
  return s.startsWith('-') ? '−' + s.slice(1) : s;
};
