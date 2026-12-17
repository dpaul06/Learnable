// P10.G4: helpers for the attention-head explorer. Data: src/widgets/llm/headExplorer.json, made by
// scripts/p10-g4/make_head_explorer_json.py (GPT-2 small, computed offline on a CPU; nothing runs in the browser).
import data from './headExplorer.json';

export const NL = 12;
export const NH = 12;
const ALPHA = data.meta.alpha as string;
const IDX: Record<string, number> = {};
for (let i = 0; i < ALPHA.length; i++) IDX[ALPHA[i]] = i;

export type TextData = { id: string; label: string; tokens: string[]; att: string };
export const texts = data.texts as TextData[];
export const scores = data.scores as Record<string, number[]>;
const COMP_SCALE = data.meta.compScale as number;
const comp = data.comp as Record<string, string>;

export const headName = (h: number) => `${Math.floor(h / NH)}.${h % NH}`;
export const headIndex = (l: number, h: number) => l * NH + h;

/** Attention weight of head `head` from query position i to key position j (j <= i), rounded to 1/63. */
export function attWeight(t: TextData, head: number, i: number, j: number): number {
  const T = t.tokens.length;
  const block = (T * (T + 1)) / 2;
  return IDX[t.att[head * block + (i * (i + 1)) / 2 + j]] / 63;
}

export function attRow(t: TextData, head: number, i: number): number[] {
  const out: number[] = [];
  for (let j = 0; j <= i; j++) out.push(attWeight(t, head, i, j));
  return out;
}

/** Position after the latest earlier copy of the token at position q (the place an induction head should read), or -1. */
export function inductionTarget(t: TextData, q: number): number {
  for (let j = q - 1; j >= 1; j--) if (t.tokens[j] === t.tokens[q]) return j + 1 <= q ? j + 1 : -1;
  return -1;
}

/** Composition score of head `src` (earlier layer) into head `dst`: kind K, Q or V (Elhage et al. 2021, Frobenius form). */
export function compScore(kind: 'K' | 'Q' | 'V', src: number, dst: number): number {
  if (Math.floor(src / NH) >= Math.floor(dst / NH)) return NaN;
  const k = (src * NL * NH + dst) * 3;
  return ((IDX[comp[kind][k]] * 4096 + IDX[comp[kind][k + 1]] * 64 + IDX[comp[kind][k + 2]]) / 262143) * COMP_SCALE;
}

export const randomBaseline = data.meta.randomBaselineK as number;

export type Metric = {
  id: string;
  label: string;
  short: string;
  /** one number per head, or null when the number depends on the chosen head (composition) */
  values: number[] | null;
  lo: number;
  hi: number;
  diverging: boolean;
  digits: number;
  /** colour of the positive side, and of the negative side when diverging */
  pos: string;
  neg: string;
  note: string;
};

const maxAbs = (a: number[]) => Math.max(...a.map(Math.abs));
const rep = scores.ablRepMean;
const ioi = scores.ablIoiMean;
const repHi = Math.ceil(maxAbs(rep) * 10) / 10;
const ioiHi = Math.ceil(maxAbs(ioi) * 2) / 2;

export const metrics: Metric[] = [
  { id: 'ind', label: 'Induction score', short: 'Induction', values: scores.ind, lo: 0, hi: 1, diverging: false, digits: 2, pos: 'var(--c-value)', neg: 'var(--c-value)',
    note: 'Mean attention from the second-copy words to the word after their first copy (200 random lists).' },
  { id: 'dup', label: 'Duplicate-token score', short: 'Duplicate token', values: scores.dup, lo: 0, hi: 1, diverging: false, digits: 2, pos: 'var(--c-value)', neg: 'var(--c-value)',
    note: 'Mean attention from each second-copy word to the same word in the first copy (200 random lists).' },
  { id: 'prev', label: 'Previous-token score', short: 'Previous token', values: scores.prev, lo: 0, hi: 1, diverging: false, digits: 2, pos: 'var(--c-value)', neg: 'var(--c-value)',
    note: 'Mean attention from each word to the word just before it (200 random lists).' },
  { id: 'copy', label: 'Token-space copying score', short: 'Copying', values: scores.copy, lo: -1, hi: 1, diverging: true, digits: 2, pos: 'var(--c-value)', neg: 'var(--c-second)',
    note: 'Eigenvalues of the OV circuit seen from tokens to logits: their sum divided by the sum of their absolute values. +1 means attending to a token raises its own score; adapted from Olsson et al. (2022).' },
  { id: 'rep', label: 'Change in loss when removed (repeated words)', short: 'Remove: words', values: rep, lo: -repHi, hi: repHi, diverging: true, digits: 2, pos: 'var(--c-second)', neg: 'var(--c-value)',
    note: 'Change in the mean loss on words 2 to 12 of the second copy when this head is mean-ablated, in nats.' },
  { id: 'ioi', label: 'Change in logit difference when removed (names)', short: 'Remove: names', values: ioi, lo: -ioiHi, hi: ioiHi, diverging: true, digits: 2, pos: 'var(--c-value)', neg: 'var(--c-second)',
    note: 'Change in the mean score of the right name minus the other name on 200 sentences, when this head is mean-ablated.' },
  { id: 'patch', label: 'Share of the logit difference restored when patched in (names)', short: 'Patch: names', values: scores.patchIoi, lo: -0.5, hi: 0.5, diverging: true, digits: 2, pos: 'var(--c-value)', neg: 'var(--c-second)',
    note: 'Output of this head on the clean sentence copied into the run with the last name replaced. 1 means the whole gap between the two runs (3.80 against 0.06) is restored.' },
  { id: 'K', label: 'Key composition into the chosen head', short: 'K-composition', values: null, lo: 0, hi: 0.12, diverging: false, digits: 3, pos: 'var(--c-value)', neg: 'var(--c-value)',
    note: 'How much this earlier head writes into the subspace that the chosen head reads to build its keys.' },
  { id: 'Q', label: 'Query composition into the chosen head', short: 'Q-composition', values: null, lo: 0, hi: 0.12, diverging: false, digits: 3, pos: 'var(--c-value)', neg: 'var(--c-value)',
    note: 'Same, for the subspace that the chosen head reads to build its queries.' },
  { id: 'V', label: 'Value composition into the chosen head', short: 'V-composition', values: null, lo: 0, hi: 0.12, diverging: false, digits: 3, pos: 'var(--c-value)', neg: 'var(--c-value)',
    note: 'Same, for the subspace that the chosen head reads to build its values.' },
];

/** Value of metric m for head h, given the chosen head (used by the composition metrics). */
export function metricValue(m: Metric, h: number, chosen: number): number {
  if (m.values) return m.values[h];
  return compScore(m.id as 'K' | 'Q' | 'V', h, chosen);
}

/** CSS colour for a value (NaN gives a flat neutral). */
export function cellColor(m: Metric, v: number): string {
  if (!Number.isFinite(v)) return 'transparent';
  if (m.diverging) {
    const f = Math.min(1, Math.abs(v) / (m.hi || 1));
    const c = v >= 0 ? m.pos : m.neg;
    return `color-mix(in srgb, ${c} ${Math.round(f * 100)}%, transparent)`;
  }
  const f = Math.min(1, Math.max(0, (v - m.lo) / (m.hi - m.lo || 1)));
  return `color-mix(in srgb, ${m.pos} ${Math.round(f * 100)}%, transparent)`;
}

export function topHeads(m: Metric, chosen: number, n = 5): { h: number; v: number }[] {
  const all: { h: number; v: number }[] = [];
  for (let h = 0; h < NL * NH; h++) {
    const v = metricValue(m, h, chosen);
    if (Number.isFinite(v)) all.push({ h, v });
  }
  all.sort((a, b) => (m.id === 'ioi' ? Math.abs(b.v) - Math.abs(a.v) : b.v - a.v));
  return all.slice(0, n);
}

export const meta = data.meta;
