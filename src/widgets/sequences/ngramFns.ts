// P6.2 widget maths: n-gram counts, next-token distributions with add-k smoothing, seeded sampling, perplexity with
// add-k or interpolation. Two corpora: the 8 sentences of P6.1 (with <bos> and <eos>) and the first 80% of Alice's
// Adventures in Wonderland (the same split as P6.1, vocabulary of words seen at least twice, the rest <unk>, read as one
// stream). Checked against Python in tests/P6.2.spec.ts (tests/data/P6.2-expected.json).
import { mulberry32 } from '../probability/dice';
import { CORPUS, tokenize } from './textTokenFns';

export const MAX_ORDER = 3;
export const K_VALUES = [0, 0.1, 1]; // generator smoothing choices
export const K_GRID = [0.001, 0.003, 0.01, 0.03, 0.1, 0.3, 1]; // perplexity widget add-k choices
export const LAM_GRID = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];

export type Entry = { tot: number; next: Map<number, number> };
export type Model = {
  name: 'tiny' | 'alice';
  words: string[]; // id -> token; ids 0..V-1 are the tokens the model can predict
  V: number; // number of tokens the model can predict
  bos: number | null; // id of <bos> (not predictable); null for the stream corpus
  stop: number | null; // id of <eos>; null for the stream corpus
  start: number | null; // stream corpus: the token that starts a sample
  tables: Map<number, Entry>[]; // tables[n-1]: context key -> counts of the next token, for order n
  nTokens: number; // tokens in the training text (predictions made by the unigram model)
};

const B = (m: Model) => m.V + 1;
export function ctxKey(m: Model, ids: number[]): number {
  let k = 0;
  for (const i of ids) k = k * B(m) + i;
  return k;
}

function addCount(t: Map<number, Entry>, key: number, w: number) {
  let e = t.get(key);
  if (!e) t.set(key, (e = { tot: 0, next: new Map() }));
  e.tot += 1;
  e.next.set(w, (e.next.get(w) ?? 0) + 1);
}

export function buildModel(
  name: Model['name'], words: string[], seqs: number[][], bos: number | null, stop: number | null, start: number | null,
): Model {
  const V = words.length - (bos === null ? 0 : 1);
  const m: Model = { name, words, V, bos, stop, start, tables: [], nTokens: 0 };
  for (let n = 1; n <= MAX_ORDER; n++) {
    const t = new Map<number, Entry>();
    for (const s of seqs) {
      const p = bos === null ? s : [...Array(n - 1).fill(bos), ...s];
      for (let i = n - 1; i < p.length; i++) addCount(t, ctxKey(m, p.slice(i - n + 1, i)), p[i]);
    }
    m.tables.push(t);
  }
  m.nTokens = m.tables[0].get(0)!.tot;
  return m;
}

// ---- the lesson corpus (P6.1): <eos> is id 0, then the words by count (largest first, ties alphabetical) ----
function buildTiny(): Model {
  const c = new Map<string, number>();
  const sents = CORPUS.map((s) => tokenize(s, 'words', true));
  for (const s of sents) for (const t of s) c.set(t, (c.get(t) ?? 0) + 1);
  const ws = [...c.keys()].sort((a, b) => c.get(b)! - c.get(a)! || (a < b ? -1 : 1));
  const words = ['<eos>', ...ws, '<bos>'];
  const id = new Map(words.map((w, i) => [w, i]));
  const seqs = sents.map((s) => [...s.map((t) => id.get(t)!), 0]);
  return buildModel('tiny', words, seqs, words.length - 1, 0, null);
}
let tinyModel: Model | null = null;
export function getTiny(): Model {
  return (tinyModel ??= buildTiny());
}

// ---- Alice (opt-in download of about 80 KB) ----
export type AliceData = { model: Model; train: number[]; test: number[] };
let alicePromise: Promise<AliceData> | null = null;
const b36 = (s: string) => {
  const out: number[] = [];
  for (let i = 0; i < s.length; i += 2) out.push(parseInt(s.slice(i, i + 2), 36));
  return out;
};
export function loadAlice(): Promise<AliceData> {
  return (alicePromise ??= import('./ngramAlice.json').then((d) => {
    const train = b36(d.default.train);
    const test = b36(d.default.test);
    const words: string[] = d.default.words;
    const model = buildModel('alice', words, [train], null, null, words.indexOf('.'));
    return { model, train, test };
  }));
}

// ---- next-token distribution ----
export type Dist = { p: Float64Array; counts: Map<number, number>; total: number; orderUsed: number; backedOff: boolean; ctx: number[] };

// History = the tokens so far, already padded. The order used is at most order, and at most history length + 1.
// With k = 0 a context never seen in training is replaced by the next shorter context (backoff).
export function nextDist(m: Model, order: number, hist: number[], k: number): Dist {
  let n = Math.min(order, hist.length + 1);
  const first = n;
  let e: Entry | undefined;
  let ctx: number[] = [];
  for (;;) {
    ctx = n > 1 ? hist.slice(hist.length - (n - 1)) : [];
    e = m.tables[n - 1].get(ctxKey(m, ctx));
    if ((e && e.tot > 0) || k > 0 || n === 1) break;
    n -= 1;
  }
  const total = e?.tot ?? 0;
  const counts = e?.next ?? new Map<number, number>();
  const p = new Float64Array(m.V);
  const denom = total + k * m.V;
  for (let w = 0; w < m.V; w++) p[w] = denom > 0 ? ((counts.get(w) ?? 0) + k) / denom : 0;
  return { p, counts, total, orderUsed: n, backedOff: n < first && first <= order, ctx };
}

// Token ids sorted by probability (largest first, ties by id), only those with p > 0.
export function ranked(p: Float64Array): number[] {
  const ids: number[] = [];
  for (let w = 0; w < p.length; w++) if (p[w] > 0) ids.push(w);
  return ids.sort((a, b) => p[b] - p[a] || a - b);
}

export function sampleFrom(p: Float64Array, order: number[], u: number): number {
  let s = 0;
  for (const i of order) s += p[i];
  const r = u * s;
  let c = 0;
  for (const i of order) {
    c += p[i];
    if (c > r) return i;
  }
  return order[order.length - 1];
}

export const MAX_SENT = 20; // longest sample from the 8-sentence corpus (tokens)
export const STREAM_LEN = 30; // length of a sample from Alice

export function startHist(m: Model, order: number, gen: number[]): number[] {
  return m.bos !== null ? [...Array(order - 1).fill(m.bos), ...gen] : [m.start!, ...gen];
}
export function finished(m: Model, gen: number[]): boolean {
  if (m.stop !== null) return gen.length > 0 && (gen[gen.length - 1] === m.stop || gen.length >= MAX_SENT);
  return gen.length >= STREAM_LEN;
}

export function generate(m: Model, order: number, k: number, seed: number): number[] {
  const rng = mulberry32(seed);
  const gen: number[] = [];
  while (!finished(m, gen)) {
    const d = nextDist(m, order, startHist(m, order, gen), k);
    gen.push(sampleFrom(d.p, ranked(d.p), rng()));
  }
  return gen;
}

export function show(m: Model, ids: number[]): string {
  return ids.map((i) => m.words[i]).join(' ');
}

// ---- perplexity ----
export type Method = { kind: 'mle' } | { kind: 'addk'; k: number } | { kind: 'interp'; lam: number };

// Context key of the n-1 tokens before position i (no array is made).
function keyAt(m: Model, seq: number[], i: number, n: number): number {
  const b = B(m);
  return n === 1 ? 0 : n === 2 ? seq[i - 1] : seq[i - 2] * b + seq[i - 1];
}

function prob(m: Model, order: number, seq: number[], i: number, me: Method): number {
  const w = seq[i];
  if (me.kind === 'interp') {
    const u = m.tables[0].get(0)!;
    let p = (u.next.get(w) ?? 0) / u.tot;
    for (let n = 2; n <= order; n++) {
      const e = m.tables[n - 1].get(keyAt(m, seq, i, n));
      if (e && e.tot > 0) p = me.lam * ((e.next.get(w) ?? 0) / e.tot) + (1 - me.lam) * p;
    }
    return p;
  }
  const k = me.kind === 'addk' ? me.k : 0;
  const e = m.tables[order - 1].get(keyAt(m, seq, i, order));
  const tot = e?.tot ?? 0;
  const c = e?.next.get(w) ?? 0;
  const den = tot + k * m.V;
  return den > 0 ? (c + k) / den : 0;
}

// Perplexity of seq (every token from index 2 on, so all orders score the same tokens). null = infinite.
export function perplexity(m: Model, order: number, seq: number[], me: Method): number | null {
  let s = 0;
  for (let i = 2; i < seq.length; i++) {
    const p = prob(m, order, seq, i, me);
    if (!(p > 0)) return null;
    s -= Math.log(p);
  }
  return Math.exp(s / (seq.length - 2));
}

// Share of scored tokens (index 2 on) whose n-gram never occurs in the training text.
export function unseenShare(m: Model, order: number, seq: number[]): number {
  let miss = 0;
  for (let i = 2; i < seq.length; i++) {
    const e = m.tables[order - 1].get(keyAt(m, seq, i, order));
    if (!e || !e.next.has(seq[i])) miss += 1;
  }
  return miss / (seq.length - 2);
}
