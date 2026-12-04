// P7.5: the attention weights of a small TRAINED model (one attention layer, 4 heads, d_model 64, d_k 16), written by
// notebooks/P7.5-multi-head-attention.ipynb (seed 3). The model was trained on Alice's Adventures in Wonderland
// (Project Gutenberg ebook 11, public domain) to fill in masked words; the four sentences are written for the lesson.
// Nothing in the file multiheadSentences.json is hand-made: it is the model's output, rounded to 3 decimals.
import data from './multiheadSentences.json';

export interface Sentence { tokens: string[]; weights: number[][][] } // weights[head][query][key]

export const SENTENCES: Sentence[] = data.sentences as Sentence[];
export const N_HEADS = data.model.heads as number;
export const D_MODEL = data.model.d_model as number;
export const D_K = data.model.d_k as number;

/** Measured in the notebook, 2,000 validation windows of 16 words: what each head does on average. */
export const HEAD_FACTS = [
  { name: 'spread out', note: 'spreads its weight over many tokens (average row entropy 2.54, against 2.77 for equal weights on 16 tokens)' },
  { name: 'the token before', note: 'puts on average 0.98 of its weight on the token one place before' },
  { name: 'the token after', note: 'puts on average 0.98 of its weight on the token one place after' },
  { name: 'two tokens before', note: 'puts on average 0.70 of its weight on the token two places before' },
];

export function topKeys(s: Sentence, head: number, query: number, n = 2): { key: number; w: number }[] {
  return s.weights[head][query]
    .map((w, key) => ({ key, w }))
    .sort((a, b) => b.w - a.w || a.key - b.key)
    .slice(0, n);
}

/** weight as a percentage, "< 1" for tiny values, no NaN */
export function pct(w: number): string {
  if (!Number.isFinite(w)) return '0';
  const p = w * 100;
  return p < 0.5 ? '< 1' : String(Math.round(p));
}

/** the fill strength of a heatmap cell: 0 to 1 */
export const cellAlpha = (w: number) => Math.max(0, Math.min(1, w));
