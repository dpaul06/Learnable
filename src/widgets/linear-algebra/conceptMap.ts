// P1.B15: the data behind the concept map of a tiny transformer-style block.
// Shapes are written with symbols (B, T, d, h, dk, V, m) and turned into numbers from the stepper values.

export type Dim = 'B' | 'T' | 'd' | 'h' | 'dk' | 'V' | 'm' | '1';
export type Settings = { B: number; T: number; d: number; h: number };
export type ShapeRow = { name: string; dims: Dim[]; note?: string };
export type MapNode = {
  key: string;
  name: string;
  op: string;
  rows: ShapeRow[];
  params: (v: Record<Dim, number>) => { text: string; count: number } | null;
  extra?: (v: Record<Dim, number>) => string | null;
  la: string[];
  later: string[];
  note: string;
};

/** Illustrative vocabulary size (a made-up number, only used to give the embedding table a shape). */
export const VOCAB = 1000;
export const B_OPTIONS = [1, 2, 3, 4, 8];
export const T_OPTIONS = [1, 2, 3, 4, 5, 8, 16];
export const D_OPTIONS = [2, 4, 8, 16, 32, 64];
export const H_OPTIONS = [1, 2, 4];
export const EXAMPLE: Settings = { B: 1, T: 3, d: 2, h: 1 };
export const DEFAULTS: Settings = { B: 2, T: 3, d: 4, h: 2 };

export function dimValues(s: Settings): Record<Dim, number> {
  const h = Math.min(s.h, s.d);
  return { B: s.B, T: s.T, d: s.d, h, dk: s.d / h, V: VOCAB, m: 4 * s.d, '1': 1 };
}
export const shapeText = (dims: string[]) => `(${dims.join(', ')}${dims.length === 1 ? ',' : ''})`;
export const shapeValues = (dims: Dim[], v: Record<Dim, number>) => shapeText(dims.map((x) => String(v[x])));
export const fmtInt = (n: number) => n.toLocaleString('en-US');

export const NODES: MapNode[] = [
  {
    key: 'ids', name: 'Token ids',
    op: 'The text has been cut into tokens, and each token is a whole number: its place in the vocabulary. A batch is a grid of such numbers.',
    rows: [{ name: 'token ids', dims: ['B', 'T'] }],
    params: () => null,
    la: ['P1.B14'], later: ['P6.1'],
    note: 'These are not yet vectors. The next step turns every number into a vector.',
  },
  {
    key: 'embed', name: 'Embedding lookup',
    op: 'Token number i becomes row i of the embedding table E. This is the same as multiplying the one-hot vector of the token by E.',
    rows: [
      { name: 'ids', dims: ['B', 'T'] },
      { name: 'table E', dims: ['V', 'd'], note: 'V = 1000 is a made-up vocabulary size' },
      { name: 'X = rows of E', dims: ['B', 'T', 'd'] },
    ],
    params: (v) => ({ text: 'V · d', count: v.V * v.d }),
    la: ['P1.B5', 'P1.B6', 'P1.B3'], later: ['P4.21', 'P6.3'],
    note: 'Real code indexes the table instead of multiplying by a one-hot matrix: the result is the same and no zeros are multiplied. Similar tokens can end up with a high dot product or cosine.',
  },
  {
    key: 'qkv', name: 'Q, K, V projections',
    op: 'Three learned matrices turn every token vector into a query, a key and a value: Q = X WQ, K = X WK, V = X WV. The d numbers are then cut into h heads of dk = d / h numbers each.',
    rows: [
      { name: 'X', dims: ['B', 'T', 'd'] },
      { name: 'each of WQ, WK, WV', dims: ['d', 'd'] },
      { name: 'each of Q, K, V', dims: ['B', 'T', 'd'] },
      { name: 'Q, K or V split into heads', dims: ['B', 'h', 'T', 'dk'], note: 'a reshape, then a swap of two axes' },
    ],
    params: (v) => ({ text: '3 · d · d (no biases)', count: 3 * v.d * v.d }),
    la: ['P1.B6', 'P1.B5', 'P1.B14'], later: ['P7.3', 'P7.5'],
    note: 'One big (d, d) matrix cut into heads is the same as h smaller matrices of shape (d, dk) side by side. Some models also add biases here.',
  },
  {
    key: 'scores', name: 'Scores Q Kᵀ / √dk',
    op: 'For every pair of tokens, the dot product of the query of one with the key of the other, divided by the square root of dk.',
    rows: [
      { name: 'Q', dims: ['B', 'h', 'T', 'dk'] },
      { name: 'Kᵀ (last two axes swapped)', dims: ['B', 'h', 'dk', 'T'] },
      { name: 'scores', dims: ['B', 'h', 'T', 'T'] },
    ],
    params: () => null,
    extra: (v) => `Score entries: B · h · T · T = ${fmtInt(v.B * v.h * v.T * v.T)}. Doubling T makes this four times bigger.`,
    la: ['P1.B3', 'P1.B10', 'P1.B14'], later: ['P7.3', 'P7.4'],
    note: 'Entry (i, j) of a score matrix is how much token i’s query matches token j’s key. No weights are learned in this step.',
  },
  {
    key: 'softmax', name: 'Softmax over each row',
    op: 'Each row of scores becomes a set of positive weights that add up to 1: softmax over the last axis.',
    rows: [
      { name: 'scores', dims: ['B', 'h', 'T', 'T'] },
      { name: 'row sums of the weights (all equal 1)', dims: ['B', 'h', 'T', '1'], note: 'a check: a sum over the last axis with keepdims' },
      { name: 'weights (the output of this step)', dims: ['B', 'h', 'T', 'T'] },
    ],
    params: () => null,
    la: ['P1.B14'], later: ['P3.A8', 'P7.3', 'P7.4'],
    note: 'Softmax is not linear algebra. It only changes the numbers; it does not change any shape.',
  },
  {
    key: 'wsum', name: 'Weighted sum of values',
    op: 'The weights times V: each token’s output is a mix of the value vectors, with that token’s weights as the mix. The heads are put side by side again and one more matrix WO mixes them.',
    rows: [
      { name: 'weights', dims: ['B', 'h', 'T', 'T'] },
      { name: 'V', dims: ['B', 'h', 'T', 'dk'] },
      { name: 'weights · V', dims: ['B', 'h', 'T', 'dk'] },
      { name: 'heads side by side', dims: ['B', 'T', 'd'] },
      { name: 'WO', dims: ['d', 'd'] },
      { name: 'attention output', dims: ['B', 'T', 'd'] },
    ],
    params: (v) => ({ text: 'd · d (no bias)', count: v.d * v.d }),
    la: ['P1.B2', 'P1.B6', 'P1.B14'], later: ['P7.3', 'P7.5'],
    note: 'Each output row is a linear combination of the rows of V. The output has the same shape as the input X, which is what makes the next step possible.',
  },
  {
    key: 'resid', name: 'Residual add',
    op: 'Add the input back onto the output: x + f(x). The two arrays must have the same shape, and they do.',
    rows: [
      { name: 'X (the skip path)', dims: ['B', 'T', 'd'] },
      { name: 'attention output', dims: ['B', 'T', 'd'] },
      { name: 'sum', dims: ['B', 'T', 'd'] },
    ],
    params: () => null,
    la: ['P1.B2'], later: ['P4.20', 'P7.7'],
    note: 'In a full block another residual add goes around the dense layer as well.',
  },
  {
    key: 'norm', name: 'Normalise',
    op: 'For each token separately, subtract the mean of its d numbers and divide by their spread (layer normalisation). The statistics are taken over the last axis.',
    rows: [
      { name: 'input', dims: ['B', 'T', 'd'] },
      { name: 'mean of each token', dims: ['B', 'T', '1'], note: 'keepdims, so it can be subtracted' },
      { name: 'output', dims: ['B', 'T', 'd'] },
    ],
    params: (v) => ({ text: '2 · d (a scale and a shift per feature)', count: 2 * v.d }),
    la: ['P1.B4', 'P1.B14'], later: ['P4.19', 'P7.7'],
    note: 'Where normalisation sits (before or after the other steps) differs between designs. Variants such as RMS normalisation have fewer learned numbers.',
  },
  {
    key: 'dense', name: 'Dense layer',
    op: 'A layer y = x W + b on every token (written with rows, as in the Transformer paper; PyTorch stores W as (out, in) and computes x Wᵀ + b), then a nonlinearity, then a second layer back to width d. The hidden width m = 4d is the choice of the original transformer; other models use other ratios.',
    rows: [
      { name: 'input', dims: ['B', 'T', 'd'] },
      { name: 'W1', dims: ['d', 'm'] },
      { name: 'hidden', dims: ['B', 'T', 'm'], note: 'the bias b1 has shape (m,) and is broadcast' },
      { name: 'W2', dims: ['m', 'd'] },
      { name: 'output', dims: ['B', 'T', 'd'] },
    ],
    params: (v) => ({ text: 'd · m + m + m · d + d, with m = 4d', count: v.d * v.m + v.m + v.m * v.d + v.d }),
    la: ['P1.B5', 'P1.B6', 'P1.B14'], later: ['P4.5', 'P4.4', 'P7.7'],
    note: 'Without the nonlinearity in the middle the two layers would collapse into one matrix (P1.B6). The same weights are used for every token.',
  },
  {
    key: 'out', name: 'Output layer',
    op: 'One more dense layer turns each token’s vector into one score (a logit) for every entry of the vocabulary.',
    rows: [
      { name: 'input', dims: ['B', 'T', 'd'] },
      { name: 'Wout', dims: ['d', 'V'] },
      { name: 'logits', dims: ['B', 'T', 'V'] },
    ],
    params: (v) => ({ text: 'd · V (no bias)', count: v.d * v.V }),
    la: ['P1.B6', 'P1.B10'], later: ['P4.5', 'P7.11'],
    note: 'Some models reuse the embedding table, transposed, as this matrix (weight tying, mentioned in P1.B10).',
  },
];
