// P6.11: the trained encoder-decoder (two GRUs), run in the browser. The forward pass is the PyTorch formula of nn.GRU
// (gate order r, z, n; the reset gate acts after the recurrent product) with the encoder's last state as the decoder's
// starting state. The weights are float32 in base64 (s2sModel.json, written by the notebook of the lesson).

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

export type S2sModel = {
  src: string[]; // source words: <pad>, <bos>, <eos>, and, 8 adjectives, 10 nouns
  tgt: string[]; // target words in the same order
  d: number;
  h: number;
  srcEmb: Float32Array; // (V, d)
  tgtEmb: Float32Array;
  enc: Gru;
  dec: Gru;
  outW: Float32Array; // (V, h)
  outB: Float32Array;
};

export const PAD = 0;
export const BOS = 1;
export const EOS = 2;
export const MAX_OUT = 40;
export const K_MAX = 8;

export function decodeModel(p: Pack): S2sModel {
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
  const [srcEmb, tgtEmb, ew1, ew2, eb1, eb2, dw1, dw2, db1, db2, outW, outB] = p.shapes.map(take);
  return {
    src: p.src, tgt: p.tgt, d: p.emb, h: p.hidden, srcEmb, tgtEmb,
    enc: { wih: ew1, whh: ew2, bih: eb1, bhh: eb2 },
    dec: { wih: dw1, whh: dw2, bih: db1, bhh: db2 },
    outW, outB,
  };
}

let modelPromise: Promise<S2sModel> | null = null;
export function loadModel(): Promise<S2sModel> {
  return (modelPromise ??= import('./s2sModel.json').then((d) => decodeModel(d.default as Pack)));
}

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

/** One GRU step with the weights g: input vector x (length d, taken from emb at row `row`) and previous state. */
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
 *  The last state is the context vector. */
export function encode(m: S2sModel, ids: number[]): Float64Array[] {
  const states: Float64Array[] = [new Float64Array(m.h)];
  for (const id of ids) states.push(gruStep(m.enc, m.d, m.h, m.srcEmb, id, states[states.length - 1]));
  return states;
}

export function outScores(m: S2sModel, h: ArrayLike<number>): Float64Array {
  const V = m.tgt.length;
  const out = new Float64Array(V);
  for (let v = 0; v < V; v++) {
    let s = m.outB[v];
    const o = v * m.h;
    for (let j = 0; j < m.h; j++) s += m.outW[o + j] * h[j];
    out[v] = s;
  }
  return out;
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

export type Decoded = {
  ids: number[]; // the words written, without the final EOS
  ended: boolean; // false if the 40-word limit stopped it
  states: Float64Array[]; // decoder state after each step (the last one is the step that wrote EOS)
  probs: number[]; // probability of the word chosen at each step
  logp: number; // log-probability of the written words (and EOS when ended)
  firstLogits: Float64Array; // scores at the first step
};

/** Greedy decoding from a context vector: feed BOS, take the largest score, feed it back, stop at EOS. */
export function greedyDecode(m: S2sModel, context: Float64Array, maxLen = MAX_OUT): Decoded {
  let h = context;
  let inp = BOS;
  const ids: number[] = [];
  const states: Float64Array[] = [];
  const probs: number[] = [];
  let logp = 0;
  let ended = false;
  let firstLogits = new Float64Array(0);
  for (let t = 0; t < maxLen; t++) {
    h = gruStep(m.dec, m.d, m.h, m.tgtEmb, inp, h);
    const sc = outScores(m, h);
    if (t === 0) firstLogits = sc;
    const p = softmax(sc);
    let best = 0;
    for (let i = 1; i < p.length; i++) if (sc[i] > sc[best]) best = i;
    states.push(h);
    probs.push(p[best]);
    logp += Math.log(p[best]);
    if (best === EOS) {
      ended = true;
      break;
    }
    ids.push(best);
    inp = best;
  }
  return { ids, ended, states, probs, logp, firstLogits };
}

/** Ids of the source words plus EOS, or the first word that is not in the vocabulary. */
export function sourceIds(m: S2sModel, words: string[]): { ids: number[] } | { bad: string } {
  const ids: number[] = [];
  for (const w of words) {
    const i = m.src.indexOf(w);
    if (i < 4 && w !== 'and') return { bad: w };
    if (i < 0) return { bad: w };
    ids.push(i);
  }
  return { ids: [...ids, EOS] };
}

/** The reference translation by the rule of the task: phrases `adjective noun` joined by `and`; each phrase becomes
 *  `noun adjective` and `and` becomes `y`. Returns null when the words do not follow the pattern. */
export function translate(m: S2sModel, words: string[]): string[] | null {
  const out: string[] = [];
  let i = 0;
  while (i < words.length) {
    if (i > 0) {
      if (words[i] !== 'and') return null;
      out.push('y');
      i++;
    }
    const a = m.src.indexOf(words[i]);
    const n = m.src.indexOf(words[i + 1]);
    if (words[i] === undefined || words[i + 1] === undefined) return null;
    if (a < 4 || a > 11 || n < 12 || n > 21) return null;
    out.push(m.tgt[n], m.tgt[a]);
    i += 2;
  }
  return out.length ? out : null;
}

/** A random source of k phrases with the uniform random numbers of `rng`. */
export function randomSource(m: S2sModel, k: number, rng: () => number): string[] {
  const words: string[] = [];
  for (let j = 0; j < k; j++) {
    if (j) words.push('and');
    words.push(m.src[4 + Math.floor(rng() * 8)], m.src[12 + Math.floor(rng() * 10)]);
  }
  return words;
}

/** Recorded run of the notebook (main model, 64 units, seed 0), section 6: exact match and token accuracy on 500 new
 *  sentences per number of phrases k (greedy decoding). */
export const RECORDED: Record<number, [number, number]> = {
  1: [1.0, 1.0],
  2: [1.0, 1.0],
  3: [0.998, 0.9995],
  4: [0.978, 0.997],
  5: [0.938, 0.99],
  6: [0.696, 0.955],
  7: [0.192, 0.881],
  8: [0.008, 0.787],
};
