// P6.10: the trained character-level GRU, run in the browser. The forward pass is the PyTorch formula of nn.GRU
// (gate order r, z, n; the reset gate acts after the recurrent product) followed by the linear layer.
// The weights are float32 in base64 (charlmModel.json, written by the notebook of the lesson).

export type CharlmModel = {
  vocab: string; // '.' (start and end marker) then a..z
  d: number; // embedding size
  h: number; // hidden size
  emb: Float32Array; // (V, d)
  wih: Float32Array; // (3h, d), rows r, z, n
  whh: Float32Array; // (3h, h)
  bih: Float32Array; // (3h)
  bhh: Float32Array; // (3h)
  wout: Float32Array; // (V, h)
  bout: Float32Array; // (V)
};

export type Pack = { vocab: string; emb: number; hidden: number; shapes: number[][]; weights: string };

export const MAX_LEN = 20;

export function decodeModel(p: Pack): CharlmModel {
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
  const [emb, wih, whh, bih, bhh, wout, bout] = p.shapes.map(take);
  return { vocab: p.vocab, d: p.emb, h: p.hidden, emb, wih, whh, bih, bhh, wout, bout };
}

let modelPromise: Promise<CharlmModel> | null = null;
export function loadModel(): Promise<CharlmModel> {
  return (modelPromise ??= import('./charlmModel.json').then((d) => decodeModel(d.default as Pack)));
}

let namesPromise: Promise<{ train: Set<string>; held: Set<string> }> | null = null;
/** The name lists (opt-in download): the training names, and the validation and test names the model never saw. */
export function loadNames() {
  return (namesPromise ??= import('./charlmNames.txt?raw').then((d) => {
    const [a, b] = (d.default as string).split('\n\n');
    return { train: new Set(a.split('\n')), held: new Set(b.trim().split('\n')) };
  }));
}

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

/** One step: input id and previous state -> new state and the V scores (logits). */
export function step(m: CharlmModel, x: number, hPrev: Float64Array): { h: Float64Array; logits: Float64Array } {
  const { d, h: H } = m;
  const gi = new Float64Array(3 * H);
  const gh = new Float64Array(3 * H);
  for (let r = 0; r < 3 * H; r++) {
    let s = m.bih[r];
    const o = r * d;
    for (let j = 0; j < d; j++) s += m.wih[o + j] * m.emb[x * d + j];
    gi[r] = s;
    let t = m.bhh[r];
    const q = r * H;
    for (let j = 0; j < H; j++) t += m.whh[q + j] * hPrev[j];
    gh[r] = t;
  }
  const hNew = new Float64Array(H);
  for (let i = 0; i < H; i++) {
    const r = sigmoid(gi[i] + gh[i]);
    const z = sigmoid(gi[H + i] + gh[H + i]);
    const n = Math.tanh(gi[2 * H + i] + r * gh[2 * H + i]);
    hNew[i] = (1 - z) * n + z * hPrev[i];
  }
  const V = m.vocab.length;
  const logits = new Float64Array(V);
  for (let v = 0; v < V; v++) {
    let s = m.bout[v];
    const o = v * H;
    for (let j = 0; j < H; j++) s += m.wout[o + j] * hNew[j];
    logits[v] = s;
  }
  return { h: hNew, logits };
}

/** The scores for the next character after the start marker and `prefix` (ids of letters). */
export function logitsAfter(m: CharlmModel, prefix: number[]): Float64Array {
  let h: Float64Array = new Float64Array(m.h);
  let out = new Float64Array(m.vocab.length);
  for (const x of [0, ...prefix]) {
    const r = step(m, x, h);
    h = r.h;
    out = r.logits;
  }
  return out;
}

/** softmax(logits / T). T = 0 means greedy: all the probability on the largest score (the first one if tied). */
export function softmaxT(logits: ArrayLike<number>, T: number): Float64Array {
  const n = logits.length;
  const p = new Float64Array(n);
  if (T <= 0) {
    let best = 0;
    for (let i = 1; i < n; i++) if (logits[i] > logits[best]) best = i;
    p[best] = 1;
    return p;
  }
  let mx = -Infinity;
  for (let i = 0; i < n; i++) mx = Math.max(mx, logits[i] / T);
  let s = 0;
  for (let i = 0; i < n; i++) {
    p[i] = Math.exp(logits[i] / T - mx);
    s += p[i];
  }
  for (let i = 0; i < n; i++) p[i] /= s;
  return p;
}

/** Draw an index from probabilities p with one uniform number u in [0, 1). */
export function draw(p: ArrayLike<number>, u: number): number {
  let c = 0;
  for (let i = 0; i < p.length; i++) {
    c += p[i];
    if (u < c) return i;
  }
  for (let i = p.length - 1; i >= 0; i--) if (p[i] > 0) return i;
  return 0;
}

export type Sample = { name: string; logp: number; ended: boolean };

/** Generate one name at temperature T with the uniform random numbers of `rng`. `logp` is the log-probability the
 *  model itself (T = 1) gives the name, including the end marker when the name ended. */
export function sampleName(m: CharlmModel, T: number, rng: () => number): Sample {
  let h: Float64Array = new Float64Array(m.h);
  let x = 0;
  let name = '';
  let logp = 0;
  let ended = false;
  for (let t = 0; t < MAX_LEN; t++) {
    const r = step(m, x, h);
    h = r.h;
    const i = draw(softmaxT(r.logits, T), rng());
    logp += Math.log(softmaxT(r.logits, 1)[i]);
    if (i === 0) {
      ended = true;
      break;
    }
    name += m.vocab[i];
    x = i;
  }
  return { name, logp, ended };
}

/** Log-probability of a whole name (letters a-z) under the model at T = 1, with the end marker. */
export function nameLogProb(m: CharlmModel, name: string): number {
  let h: Float64Array = new Float64Array(m.h);
  let x = 0;
  let lp = 0;
  for (const c of name + '.') {
    const r = step(m, x, h);
    h = r.h;
    lp += Math.log(softmaxT(r.logits, 1)[m.vocab.indexOf(c)]);
    x = m.vocab.indexOf(c);
  }
  return lp;
}

/** Average negative log-probability per target character (with the end marker) over a list of names, in nats. */
export function meanLoss(m: CharlmModel, names: string[]): number {
  let tot = 0;
  let n = 0;
  for (const w of names) {
    tot -= nameLogProb(m, w);
    n += w.length + 1;
  }
  return tot / n;
}
