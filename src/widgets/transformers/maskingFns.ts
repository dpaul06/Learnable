// P7.8: numbers for the masking widget. Eight positions: six real tokens ("the cat sat on the mat") and two pad
// tokens, at the end or at the start. The query and key vectors (two numbers each) are INVENTED for this lesson,
// not taken from a trained model; scores are q . k / sqrt(2), as in P7.3. The same token has the same vectors wherever
// it sits (no position information is modelled), so moving the pads only moves rows and columns.

export const WORDS = ['the', 'cat', 'sat', 'on', 'the', 'mat'];
const SCALE = 1.6;
const WORD_Q: number[][] = [[0.5, 0.5], [1, 0.2], [0.4, 1.2], [0.8, 0.6], [0.5, 0.5], [1.2, 0.4]];
const WORD_K: number[][] = [[0.4, 0.3], [1.5, 0.5], [0.5, 1.5], [0.6, 0.6], [0.4, 0.3], [1.4, 0.8]];
const PAD_Q = [0.6, 0.6];
const PAD_K = [1, 1];
export const N_PAD = 2;
export const T = WORDS.length + N_PAD;

export type Side = 'right' | 'left';

export interface Seq {
  tokens: string[];
  isPad: boolean[];
  Q: number[][];
  K: number[][];
}

const sc = (v: number[]) => v.map((x) => x * SCALE);

export function sequence(side: Side): Seq {
  const pads = Array.from({ length: N_PAD }, () => ({ w: 'pad', q: sc(PAD_Q), k: sc(PAD_K), pad: true }));
  const reals = WORDS.map((w, i) => ({ w, q: sc(WORD_Q[i]), k: sc(WORD_K[i]), pad: false }));
  const all = side === 'right' ? [...reals, ...pads] : [...pads, ...reals];
  return { tokens: all.map((x) => x.w), isPad: all.map((x) => x.pad), Q: all.map((x) => x.q), K: all.map((x) => x.k) };
}

export function scores(seq: Seq): number[][] {
  const d = seq.Q[0].length;
  return seq.Q.map((q) => seq.K.map((k) => q.reduce((s, v, i) => s + v * k[i], 0) / Math.sqrt(d)));
}

/** allowed[i][j]: may query i read key j? Causal: j <= i. Padding mask: key j is not a pad. */
export function allowedMatrix(seq: Seq, causal: boolean, padMask: boolean): boolean[][] {
  const n = seq.tokens.length;
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (!causal || j <= i) && (!padMask || !seq.isPad[j])),
  );
}

/** Softmax of each row over the allowed entries only (equal to adding -infinity to the others). A row with no allowed
 *  entry gives all zeros here and is flagged: a plain softmax of an all -infinity row is NaN. */
export function maskedWeights(U: number[][], allowed: boolean[][]): { A: number[][]; none: boolean[] } {
  const none: boolean[] = [];
  const A = U.map((row, i) => {
    const idx = row.map((_, j) => j).filter((j) => allowed[i][j]);
    none.push(idx.length === 0);
    const out = row.map(() => 0);
    if (idx.length === 0) return out;
    const m = Math.max(...idx.map((j) => row[j]));
    const e = idx.map((j) => Math.exp(row[j] - m));
    const s = e.reduce((a, b) => a + b, 0);
    idx.forEach((j, n) => { out[j] = e[n] / s; });
    return out;
  });
  return { A, none };
}

export function rowSum(a: number[]): number {
  return a.reduce((s, v) => s + v, 0);
}

export function blockedCount(allowed: boolean[][]): number {
  return allowed.reduce((s, r) => s + r.filter((x) => !x).length, 0);
}
