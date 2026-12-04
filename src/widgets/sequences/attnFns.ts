// P6.12: the trained encoder-decoder with attention (Luong-style global attention, dot score, no input feeding),
// run in the browser. The GRU step is the PyTorch formula of nn.GRU (gate order r, z, n; the reset gate acts after the
// recurrent product). The encoder is the one of P6.11; the decoder adds, at every step, scores = h_t . (encoder
// states), softmax weights, a weighted-average context c_t and the attentional vector tanh(W_c [c_t; h_t] + b_c).
// The weights are float32 in base64 (attnModel.json, written by the notebook of the lesson).

export type Pack = {
  src: string[];
  tgt: string[];
  emb: number;
  hidden: number;
  order: string[];
  shapes: number[][];
  weights: string;
};

type Gru = { wih: Float32Array; whh: Float32Array; bih: Float32Array; bhh: Float32Array };

export type AttnModel = {
  src: string[]; // source words: <pad>, <bos>, <eos>, and, 8 adjectives, 10 nouns
  tgt: string[]; // target words in the same order
  d: number;
  h: number;
  srcEmb: Float32Array; // (V, d)
  tgtEmb: Float32Array;
  enc: Gru;
  dec: Gru;
  combW: Float32Array; // (h, 2h): applied to [context; decoder state]
  combB: Float32Array;
  outW: Float32Array; // (V, h)
  outB: Float32Array;
};

export const PAD = 0;
export const BOS = 1;
export const EOS = 2;
export const MAX_OUT = 40;
export const K_MAX = 8;

export function decodeAttnModel(p: Pack): AttnModel {
  const bin = atob(p.weights);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const all = new Float32Array(bytes.buffer);
  let pos = 0;
  const take = (shape: number[]) => {
    const n = shape.reduce((a, b) => a * b, 1);
    const out = all.subarray(pos, pos + n);
    pos += n;
    return out;
  };
  const [srcEmb, tgtEmb, ew1, ew2, eb1, eb2, dw1, dw2, db1, db2, combW, combB, outW, outB] = p.shapes.map(take);
  return {
    src: p.src, tgt: p.tgt, d: p.emb, h: p.hidden, srcEmb, tgtEmb,
    enc: { wih: ew1, whh: ew2, bih: eb1, bhh: eb2 },
    dec: { wih: dw1, whh: dw2, bih: db1, bhh: db2 },
    combW, combB, outW, outB,
  };
}

let modelPromise: Promise<AttnModel> | null = null;
export function loadAttnModel(): Promise<AttnModel> {
  return (modelPromise ??= import('./attnModel.json').then((d) => decodeAttnModel(d.default as Pack)));
}

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

function gruStep(g: Gru, d: number, H: number, emb: Float32Array, row: number, hPrev: Float64Array): Float64Array {
  const gi = new Float64Array(3 * H);
  const gh = new Float64Array(3 * H);
  for (let r = 0; r < 3 * H; r++) {
    let s = g.bih[r];
    const o = r * d;
    for (let j = 0; j < d; j++) s += g.wih[o + j] * emb[row * d + j];
    gi[r] = s;
    let t = g.bhh[r];
    const q = r * H;
    for (let j = 0; j < H; j++) t += g.whh[q + j] * hPrev[j];
    gh[r] = t;
  }
  const hNew = new Float64Array(H);
  for (let i = 0; i < H; i++) {
    const r = sigmoid(gi[i] + gh[i]);
    const z = sigmoid(gi[H + i] + gh[H + i]);
    const n = Math.tanh(gi[2 * H + i] + r * gh[2 * H + i]);
    hNew[i] = (1 - z) * n + z * hPrev[i];
  }
  return hNew;
}

/** The encoder: states[0] is the zero state and states[i] the state after reading ids[i-1]. `ids` must end with EOS.
 *  The attention looks at states[1..n+1] (one per source word and the end marker); the last one is also the decoder's
 *  starting state. */
export function encode(m: AttnModel, ids: number[]): Float64Array[] {
  const states: Float64Array[] = [new Float64Array(m.h)];
  for (const id of ids) states.push(gruStep(m.enc, m.d, m.h, m.srcEmb, id, states[states.length - 1]));
  return states;
}

export function softmax(x: ArrayLike<number>): Float64Array {
  let mx = -Infinity;
  for (let i = 0; i < x.length; i++) mx = Math.max(mx, x[i]);
  const p = new Float64Array(x.length);
  let s = 0;
  for (let i = 0; i < x.length; i++) {
    p[i] = Math.exp(x[i] - mx);
    s += p[i];
  }
  for (let i = 0; i < x.length; i++) p[i] /= s;
  return p;
}

export type AttnStep = {
  word: number; // id written at this step (EOS at the last step when the decoder ended)
  prob: number; // probability of that word
  state: Float64Array; // decoder GRU state h_t after reading the previous word
  scores: Float64Array; // h_t . (encoder state s) for each source position s (n+1 of them)
  weights: Float64Array; // softmax of the scores
  context: Float64Array; // weighted average of the encoder states
};

export type AttnDecoded = {
  ids: number[]; // the words written, without the final EOS
  ended: boolean; // false if the 40-word limit stopped it
  steps: AttnStep[];
  logp: number;
  firstLogits: Float64Array;
};

/** Greedy decoding with attention over the encoder states `states` (as returned by encode). */
export function attnDecode(m: AttnModel, states: Float64Array[], maxLen = MAX_OUT): AttnDecoded {
  const H = m.h;
  const V = m.tgt.length;
  const mem = states.slice(1); // the encoder states of the n words and EOS
  let h = states[states.length - 1];
  let inp = BOS;
  const ids: number[] = [];
  const steps: AttnStep[] = [];
  let logp = 0;
  let ended = false;
  let firstLogits = new Float64Array(0);
  for (let t = 0; t < maxLen; t++) {
    h = gruStep(m.dec, m.d, H, m.tgtEmb, inp, h);
    const scores = new Float64Array(mem.length);
    for (let s = 0; s < mem.length; s++) {
      let a = 0;
      for (let j = 0; j < H; j++) a += h[j] * mem[s][j];
      scores[s] = a;
    }
    const weights = softmax(scores);
    const context = new Float64Array(H);
    for (let s = 0; s < mem.length; s++) for (let j = 0; j < H; j++) context[j] += weights[s] * mem[s][j];
    const ht = new Float64Array(H);
    for (let i = 0; i < H; i++) {
      let a = m.combB[i];
      const o = i * 2 * H;
      for (let j = 0; j < H; j++) a += m.combW[o + j] * context[j] + m.combW[o + H + j] * h[j];
      ht[i] = Math.tanh(a);
    }
    const sc = new Float64Array(V);
    for (let v = 0; v < V; v++) {
      let a = m.outB[v];
      const o = v * H;
      for (let j = 0; j < H; j++) a += m.outW[o + j] * ht[j];
      sc[v] = a;
    }
    if (t === 0) firstLogits = sc;
    const p = softmax(sc);
    let best = 0;
    for (let i = 1; i < V; i++) if (sc[i] > sc[best]) best = i;
    logp += Math.log(p[best]);
    steps.push({ word: best, prob: p[best], state: h, scores, weights, context });
    if (best === EOS) {
      ended = true;
      break;
    }
    ids.push(best);
    inp = best;
  }
  return { ids, ended, steps, logp, firstLogits };
}

/** Ids of the source words plus EOS, or the first word that is not in the vocabulary. */
export function sourceIds(m: { src: string[] }, words: string[]): { ids: number[] } | { bad: string } {
  const ids: number[] = [];
  for (const w of words) {
    const i = m.src.indexOf(w);
    if (i < 4 && w !== 'and') return { bad: w };
    if (i < 0) return { bad: w };
    ids.push(i);
  }
  return { ids: [...ids, EOS] };
}

/** The reference translation by the rule of the task; null when the words do not follow the pattern. */
export function translate(m: AttnModel, words: string[]): string[] | null {
  const out: string[] = [];
  let i = 0;
  while (i < words.length) {
    if (i > 0) {
      if (words[i] !== 'and') return null;
      out.push('y');
      i++;
    }
    if (words[i] === undefined || words[i + 1] === undefined) return null;
    const a = m.src.indexOf(words[i]);
    const n = m.src.indexOf(words[i + 1]);
    if (a < 4 || a > 11 || n < 12 || n > 21) return null;
    out.push(m.tgt[n], m.tgt[a]);
    i += 2;
  }
  return out.length ? out : null;
}

/** The source position (0-based, over the n words and EOS) that the rule of the task says an output position comes
 *  from: the noun from the noun, the adjective from the adjective, `y` from `and`, EOS from EOS. */
export function ruleSource(outIndex: number, nSrc: number, isLast: boolean): number {
  if (isLast) return nSrc; // EOS position
  const j = Math.floor(outIndex / 3);
  const r = outIndex % 3;
  return 3 * j + (r === 0 ? 1 : r === 1 ? 0 : 2);
}

/** A random source of k phrases with the uniform random numbers of `rng`. */
export function randomSource(m: AttnModel, k: number, rng: () => number): string[] {
  const words: string[] = [];
  for (let j = 0; j < k; j++) {
    if (j) words.push('and');
    words.push(m.src[4 + Math.floor(rng() * 8)], m.src[12 + Math.floor(rng() * 10)]);
  }
  return words;
}

/** Recorded run of the notebook (attention model, 64 units, seed 0), section 7: exact match and token accuracy on 500
 *  new sentences per number of phrases k (greedy decoding). */
export const RECORDED_ATTN: Record<number, [number, number]> = {
  1: [1.0, 1.0],
  2: [1.0, 1.0],
  3: [1.0, 1.0],
  4: [1.0, 1.0],
  5: [1.0, 1.0],
  6: [1.0, 1.0],
  7: [1.0, 1.0],
  8: [1.0, 1.0],
};
