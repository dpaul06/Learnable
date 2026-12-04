// P7.7: the toy transformer block of the lesson. Everything here is invented for teaching (nothing is trained):
// X and the attention matrices are the ones of P7.5 (two heads, d_k = 2), the feed-forward matrices are new (d_ff = 8),
// gamma = 1, beta = 0, epsilon = 1e-5. Rows are tokens, vectors are rows (x W).
export type Mat = number[][];
export type Variant = 'post' | 'pre';

export const X: Mat = [[1, 0, 1, 0], [0, 1, 0, 1], [1, 1, 0, 0]];
export const W_Q: Mat = [[-1, 1, 1, -1], [1, 1, 1, 0], [1, 1, 0, -1], [1, 1, 1, -1]];
export const W_K: Mat = [[1, 0, 1, 0], [1, 1, -1, -1], [-1, 0, 1, 1], [-1, 1, -1, 1]];
export const W_V: Mat = [[1, 0, 1, 0], [0, 1, 0, 0], [1, 0, 0, 0], [0, 1, 0, 1]];
export const W_O: Mat = [[1, 0, 1, 0], [0, 1, 0, 1], [1, 0, -1, 0], [0, 1, 0, -1]];
/** The feed-forward matrices W1 (4, 8) and W2 (8, 4) are these integer matrices times one half. */
export const N1: Mat = [[1, 0, -1, 1, 0, 1, -1, 0], [0, 1, 1, -1, 0, 0, 1, -1], [1, -1, 0, 0, 1, -1, 0, 1], [-1, 0, 1, 0, -1, 1, 0, 0]];
export const N2: Mat = [[1, 0, 0, 1], [0, 1, 0, -1], [0, 0, 1, 0], [1, 0, -1, 0], [0, 1, 0, 0], [0, 0, 1, 1], [-1, 0, 0, 0], [0, -1, 1, 0]];
export const M1: Mat = N1.map((r) => r.map((v) => v / 2));
export const M2: Mat = N2.map((r) => r.map((v) => v / 2));
export const EPS = 1e-5;

export const matmul = (A: Mat, B: Mat): Mat => A.map((row) => B[0].map((_, j) => row.reduce((s, a, k) => s + a * B[k][j], 0)));
export const add = (A: Mat, B: Mat): Mat => A.map((r, i) => r.map((v, j) => v + B[i][j]));
export const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
export const variance = (v: number[]) => { const m = mean(v); return v.reduce((s, x) => s + (x - m) * (x - m), 0) / v.length; };

export function softmaxRows(U: Mat): Mat {
  return U.map((r) => { const m = Math.max(...r); const e = r.map((v) => Math.exp(v - m)); const s = e.reduce((a, b) => a + b, 0); return e.map((v) => v / s); });
}
const cols = (M: Mat, a: number, b: number): Mat => M.map((r) => r.slice(a, b));
const tr = (M: Mat): Mat => M[0].map((_, j) => M.map((r) => r[j]));

/** Two-head attention of P7.5: (T, 4) -> (T, 4). */
export function mha(Xin: Mat, heads = 2, dk = 2): Mat {
  const Z: Mat[] = [];
  for (let i = 0; i < heads; i++) {
    const Q = matmul(Xin, cols(W_Q, i * dk, (i + 1) * dk));
    const K = matmul(Xin, cols(W_K, i * dk, (i + 1) * dk));
    const V = matmul(Xin, cols(W_V, i * dk, (i + 1) * dk));
    const S = matmul(Q, tr(K)).map((r) => r.map((v) => v / Math.sqrt(dk)));
    Z.push(matmul(softmaxRows(S), V));
  }
  return matmul(Xin.map((_, t) => Z.flatMap((z) => z[t])), W_O);
}

export function layerNormRow(v: number[], eps = EPS): number[] {
  const m = mean(v), s = Math.sqrt(variance(v) + eps);
  return v.map((x) => (x - m) / s);
}
export const layerNorm = (M: Mat, eps = EPS): Mat => M.map((r) => layerNormRow(r, eps));

/** FFN(x) = max(0, x W1 + b1) W2 + b2 with b1 = b2 = 0; returns the hidden layer (after ReLU) and the output. */
export function ffnParts(M: Mat): { hidden: Mat; out: Mat } {
  const hidden = matmul(M, M1).map((r) => r.map((v) => Math.max(0, v)));
  return { hidden, out: matmul(hidden, M2) };
}
export const ffn = (M: Mat): Mat => ffnParts(M).out;

/** One whole block for all tokens. Post-LN: LN(x + Attn(x)), then LN(y + FFN(y)). Pre-LN: x + Attn(LN(x)), then r + FFN(LN(r)). */
export function blockForward(Xin: Mat, variant: Variant): { out: Mat; mid: Mat } {
  if (variant === 'post') {
    const mid = layerNorm(add(Xin, mha(Xin)));
    return { mid, out: layerNorm(add(mid, ffn(mid))) };
  }
  const mid = add(Xin, mha(layerNorm(Xin)));
  return { mid, out: add(mid, ffn(layerNorm(mid))) };
}

export interface FlowStep {
  id: string;
  label: string;      // short name for the step chip
  title: string;      // title in the trail
  kind: 'input' | 'attn' | 'add' | 'norm' | 'ffn';
  shape: string;      // shape of the whole matrix, the page shows one row of it
  vec: number[];      // this token's row after the step
  hidden?: number[];  // FFN only: the 8 numbers after ReLU
  skip?: boolean;     // the vector on this row was carried by the skip path (the add steps)
  note: string;
}

const f2 = (v: number) => (Math.abs(v) < 0.005 ? '0.00' : (v < 0 ? '−' : '') + Math.abs(v).toFixed(2));

/** The trail of one token through one block. The last norm of pre-LN is the final LayerNorm of the stack. */
export function flowSteps(variant: Variant, tok: number): FlowStep[] {
  const steps: FlowStep[] = [];
  const x = X[tok];
  steps.push({ id: 'x', label: 'Input', title: 'Input x', kind: 'input', shape: '(3, 4)', vec: x, note: 'The token vector arrives from below: embedding plus position at the first block, the output of the block before it after that.' });
  const normNote = (v: number[], out: number[]) => `LayerNorm: mean ${f2(mean(v))}, variance ${f2(variance(v))}. Subtract the mean, divide by √(variance + ε) = ${f2(Math.sqrt(variance(v) + EPS))} (γ = 1, β = 0). New mean ${f2(mean(out))}, variance ${f2(variance(out))}.`;
  if (variant === 'post') {
    const a = mha(X)[tok];
    const s1 = x.map((v, j) => v + a[j]);
    const y = layerNormRow(s1);
    const { hidden, out } = ffnParts([y]);
    const s2 = y.map((v, j) => v + out[0][j]);
    const z = layerNormRow(s2);
    steps.push({ id: 'attn', label: 'Attention', title: 'Attention output a', kind: 'attn', shape: '(3, 4)', vec: a, note: 'Multi-head attention reads all three tokens (P7.5) and returns one new row per token. This is the only step where tokens exchange information.' });
    steps.push({ id: 'add1', label: 'Add', title: 'Add: x + a', kind: 'add', shape: '(3, 4)', vec: s1, skip: true, note: 'The residual connection: the input x goes round the attention and is added to its output.' });
    steps.push({ id: 'ln1', label: 'Norm', title: 'LayerNorm: y', kind: 'norm', shape: '(3, 4)', vec: y, note: normNote(s1, y) });
    steps.push({ id: 'ffn', label: 'FFN', title: 'Feed-forward: F(y)', kind: 'ffn', shape: '(3, 4)', vec: out[0], hidden: hidden[0], note: `Each token alone: 4 numbers in, ${hidden[0].filter((v) => v > 0).length} of the 8 hidden numbers survive the ReLU, 4 numbers out. The same weights are used for every token.` });
    steps.push({ id: 'add2', label: 'Add', title: 'Add: y + F(y)', kind: 'add', shape: '(3, 4)', vec: s2, skip: true, note: 'The second residual connection: y goes round the feed-forward part and is added to its output.' });
    steps.push({ id: 'ln2', label: 'Norm', title: 'LayerNorm: block output', kind: 'norm', shape: '(3, 4)', vec: z, note: normNote(s2, z) + ' This is the output of the block, shape (3, 4) again.' });
  } else {
    const n1 = layerNormRow(x);
    const a = mha(layerNorm(X))[tok];
    const r1 = x.map((v, j) => v + a[j]);
    const n2 = layerNormRow(r1);
    const { hidden, out } = ffnParts([n2]);
    const r2 = r1.map((v, j) => v + out[0][j]);
    const z = layerNormRow(r2);
    steps.push({ id: 'ln0', label: 'Norm', title: 'LayerNorm: LN(x)', kind: 'norm', shape: '(3, 4)', vec: n1, note: normNote(x, n1) + ' Only the copy that goes into the attention is normalised; x itself is kept for the skip.' });
    steps.push({ id: 'attn', label: 'Attention', title: 'Attention output a', kind: 'attn', shape: '(3, 4)', vec: a, note: 'Multi-head attention reads the three normalised rows and returns one new row per token. Tokens exchange information here and only here.' });
    steps.push({ id: 'add1', label: 'Add', title: 'Add: r = x + a', kind: 'add', shape: '(3, 4)', vec: r1, skip: true, note: 'The residual connection adds a to the raw input x, not to the normalised copy. Nothing normalises r.' });
    steps.push({ id: 'ln1', label: 'Norm', title: 'LayerNorm: LN(r)', kind: 'norm', shape: '(3, 4)', vec: n2, note: normNote(r1, n2) + ' Again only the copy that goes into the feed-forward part is normalised.' });
    steps.push({ id: 'ffn', label: 'FFN', title: 'Feed-forward: F(LN(r))', kind: 'ffn', shape: '(3, 4)', vec: out[0], hidden: hidden[0], note: `Each token alone: 4 numbers in, ${hidden[0].filter((v) => v > 0).length} of the 8 hidden numbers survive the ReLU, 4 numbers out.` });
    steps.push({ id: 'add2', label: 'Add', title: 'Add: block output r + F', kind: 'add', shape: '(3, 4)', vec: r2, skip: true, note: 'The second residual connection. This is the output of the block, shape (3, 4); the next block receives it unnormalised.' });
    steps.push({ id: 'lnf', label: 'Final norm', title: 'Final LayerNorm (after the last block only)', kind: 'norm', shape: '(3, 4)', vec: z, note: normNote(r2, z) + ' A pre-LN stack adds one more LayerNorm after its last block, because the stream itself was never normalised.' });
  }
  return steps;
}
