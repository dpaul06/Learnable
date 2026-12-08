// P8.13: the forward pass of the tiny CLIP trained by scripts/p8-13-clip.py (8x8 digits, UCI, CC BY 4.0).
// Image encoder: 64 -> 32 (ReLU) -> 16, then L2-normalise. Text encoder: mean of 16-number word vectors, then a linear map to 16,
// then L2-normalise. Everything here is plain arithmetic on the stored (rounded) weights; tests compare it with a NumPy reference.
import M from './clipTinyModel.json' with { type: 'json' };

export const VOCAB: string[] = M.vocab;
export const LOGIT_SCALE: number = M.logitScale;
export const TEMPLATES: string[] = M.templates;
export const UNSEEN_TEMPLATES: string[] = M.unseenTemplates;
export const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
export const STATS = M.stats as Record<string, number>;
const W2I = new Map(VOCAB.map((w, i) => [w, i]));

const IMG = M.img as { W1: number[][]; b1: number[]; W2: number[][]; b2: number[] };
const TXT = M.txt as { E: number[][]; W: number[][]; b: number[] };

function l2(v: number[]): number[] {
  const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
  return n > 0 ? v.map((x) => x / n) : v;
}
function affine(W: number[][], b: number[], x: number[]): number[] {
  return W.map((row, i) => {
    let s = b[i];
    for (let j = 0; j < row.length; j++) s += row[j] * x[j];
    return s;
  });
}

/** Normalised image embedding of 64 ink values between 0 and 1. */
export function imageEmbedding(px: number[]): number[] {
  const h = affine(IMG.W1, IMG.b1, px).map((v) => Math.max(0, v));
  return l2(affine(IMG.W2, IMG.b2, h));
}

export type Parsed = { known: string[]; unknown: string[] };
/** Lower-case, strip punctuation, split on spaces, and sort the words into known and unknown. */
export function parsePrompt(s: string): Parsed {
  const words = s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  const known: string[] = [], unknown: string[] = [];
  for (const w of words) (W2I.has(w) ? known : unknown).push(w);
  return { known, unknown };
}

/** Normalised text embedding of the known words, or null when none of the words is in the vocabulary. Unknown words are ignored. */
export function textEmbedding(s: string): number[] | null {
  const { known } = parsePrompt(s);
  if (known.length === 0) return null;
  const m = new Array(TXT.E[0].length).fill(0);
  for (const w of known) { const e = TXT.E[W2I.get(w)!]; for (let j = 0; j < m.length; j++) m[j] += e[j] / known.length; }
  return l2(affine(TXT.W, TXT.b, m));
}

/** Average of several normalised embeddings, normalised again (the prompt ensemble of Radford et al., Section 3.1.4). */
export function ensembleEmbedding(embs: number[][]): number[] {
  const m = new Array(embs[0].length).fill(0);
  for (const e of embs) for (let j = 0; j < m.length; j++) m[j] += e[j] / embs.length;
  return l2(m);
}

export const dot = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i], 0);

export function softmax(z: number[]): number[] {
  const m = Math.max(...z);
  const e = z.map((v) => Math.exp(v - m));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / s);
}

/** Fill a template: {w} the number word, {n} the numeral. */
export const fillTemplate = (t: string, c: number) => t.replace('{w}', WORDS[c]).replace('{n}', String(c));

// ---- the held-out digits (the 360 test digits of the P8.3 / P8.7 split) ----
const HP = M.heldOut.pixels as string;
export const N_HELD = 360;
export const heldLabel = (k: number) => Number(M.heldOut.labels[k]);
/** 64 ink values in 0..1 of held-out digit k. */
export function heldPixels(k: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < 64; i++) out.push(parseInt(HP[k * 64 + i], 17) / 16);
  return out;
}

/** Symmetric InfoNCE-style loss of Figure 3 of Radford et al.: logits[i][j] = scale * cos(image i, text j). */
export function clipLoss(cos: number[][], scale: number): { rows: number[]; cols: number[]; loss: number } {
  const n = cos.length;
  const logits = cos.map((r) => r.map((v) => v * scale));
  const rows = logits.map((r, i) => -Math.log(softmax(r)[i]));
  const cols = Array.from({ length: n }, (_, j) => -Math.log(softmax(logits.map((r) => r[j]))[j]));
  const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
  return { rows, cols, loss: (mean(rows) + mean(cols)) / 2 };
}

/** Held-out zero-shot accuracy for one prompt template or a list (ensemble), computed from the stored weights. */
export function heldOutAccuracy(templates: string[]): number {
  const T = Array.from({ length: 10 }, (_, c) => ensembleEmbedding(templates.map((t) => textEmbedding(fillTemplate(t, c))!)));
  let ok = 0;
  for (let k = 0; k < N_HELD; k++) {
    const I = imageEmbedding(heldPixels(k));
    const s = T.map((t) => dot(I, t));
    if (s.indexOf(Math.max(...s)) === heldLabel(k)) ok++;
  }
  return ok / N_HELD;
}
