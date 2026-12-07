// P7.11: the trained character-level GPT of the lesson's notebook, run in the browser.
// The forward pass follows the notebook's PyTorch classes: token table + learned position table, L pre-LN blocks
// (causal multi-head self-attention, then a GELU feed-forward network, each with a residual connection),
// a final LayerNorm, and a head that reuses the token table (weight tying).
// The matrices are stored as int8 with one float32 scale per row; biases and LayerNorm numbers are float32.

export type GptPack = {
  vocab: string;
  T: number;
  d: number;
  h: number;
  L: number;
  layout: { name: string; shape: number[]; q: 'i8' | 'f32'; off: number }[];
  i8: string;
  f32: string;
  check: { prompt: string; greedy60: string; top5: [string, number][] };
};

export type Gpt = {
  vocab: string;
  T: number;
  d: number;
  h: number;
  L: number;
  w: Record<string, Float32Array>;
  check: GptPack['check'];
};

function b64ToBytes(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function decodeGpt(p: GptPack): Gpt {
  const i8 = new Int8Array(b64ToBytes(p.i8).buffer);
  const f32bytes = b64ToBytes(p.f32);
  const f32 = new Float32Array(f32bytes.buffer, f32bytes.byteOffset, f32bytes.byteLength / 4);
  const raw: Record<string, Float32Array | Int8Array> = {};
  const w: Record<string, Float32Array> = {};
  for (const e of p.layout) {
    const n = e.shape.reduce((a, b) => a * b, 1);
    raw[e.name] = e.q === 'i8' ? i8.subarray(e.off, e.off + n) : f32.subarray(e.off, e.off + n);
  }
  for (const e of p.layout) {
    if (e.name.endsWith('.scale')) continue;
    const r = raw[e.name];
    if (e.q === 'f32') {
      w[e.name] = Float32Array.from(r);
    } else {
      const scale = raw[e.name + '.scale'];
      const cols = e.shape[1];
      const out = new Float32Array(r.length);
      for (let i = 0; i < e.shape[0]; i++) for (let j = 0; j < cols; j++) out[i * cols + j] = r[i * cols + j] * scale[i];
      w[e.name] = out;
    }
  }
  return { vocab: p.vocab, T: p.T, d: p.d, h: p.h, L: p.L, w, check: p.check };
}

let promise: Promise<Gpt> | null = null;
export function loadGpt(): Promise<Gpt> {
  return (promise ??= import('./gptModel.json').then((m) => decodeGpt(m.default as unknown as GptPack)));
}

/** y = x W^T + b for rows [r0, n) of x (n rows of `inDim`); W is (outDim, inDim) as in PyTorch. */
function linear(x: Float32Array, r0: number, n: number, inDim: number, W: Float32Array, b: Float32Array | null, outDim: number): Float32Array {
  const y = new Float32Array(n * outDim);
  for (let t = r0; t < n; t++) {
    const xo = t * inDim;
    for (let o = 0; o < outDim; o++) {
      let s = b ? b[o] : 0;
      const wo = o * inDim;
      for (let j = 0; j < inDim; j++) s += x[xo + j] * W[wo + j];
      y[t * outDim + o] = s;
    }
  }
  return y;
}

function layerNorm(x: Float32Array, r0: number, n: number, d: number, g: Float32Array, b: Float32Array): Float32Array {
  const y = new Float32Array(n * d);
  for (let t = r0; t < n; t++) {
    const o = t * d;
    let mean = 0;
    for (let j = 0; j < d; j++) mean += x[o + j];
    mean /= d;
    let v = 0;
    for (let j = 0; j < d; j++) v += (x[o + j] - mean) ** 2;
    const inv = 1 / Math.sqrt(v / d + 1e-5);
    for (let j = 0; j < d; j++) y[o + j] = (x[o + j] - mean) * inv * g[j] + b[j];
  }
  return y;
}

const GELU_C = Math.sqrt(2 / Math.PI);
const gelu = (x: number) => 0.5 * x * (1 + Math.tanh(GELU_C * (x + 0.044715 * x * x * x)));

/** Scores (logits) for the token that follows `ids` (at most m.T of them; longer input is cropped to the last m.T). */
export function nextLogits(m: Gpt, idsIn: number[]): Float64Array {
  const ids = idsIn.length > m.T ? idsIn.slice(idsIn.length - m.T) : idsIn;
  const n = ids.length;
  const { d, h, L, w } = m;
  const dk = d / h;
  const V = m.vocab.length;
  let x = new Float32Array(n * d);
  for (let t = 0; t < n; t++) for (let j = 0; j < d; j++) x[t * d + j] = w['tok.weight'][ids[t] * d + j] + w['pos.weight'][t * d + j];
  for (let l = 0; l < L; l++) {
    const p = `blocks.${l}.`;
    const last = l === L - 1;
    const r0 = last ? n - 1 : 0; // the last block only has to produce the last row (its keys and values need all rows)
    const a = layerNorm(x, 0, n, d, w[p + 'ln1.weight'], w[p + 'ln1.bias']);
    const qkv = linear(a, 0, n, d, w[p + 'attn.qkv.weight'], w[p + 'attn.qkv.bias'], 3 * d);
    const z = new Float32Array(n * d);
    const sc = new Float64Array(n);
    for (let hd = 0; hd < h; hd++) {
      for (let t = r0; t < n; t++) {
        // scores of query t against keys 0..t (the causal mask: later keys are never read)
        let mx = -Infinity;
        for (let s = 0; s <= t; s++) {
          let dot = 0;
          for (let j = 0; j < dk; j++) dot += qkv[t * 3 * d + hd * dk + j] * qkv[s * 3 * d + d + hd * dk + j];
          sc[s] = dot / Math.sqrt(dk);
          if (sc[s] > mx) mx = sc[s];
        }
        let sum = 0;
        for (let s = 0; s <= t; s++) {
          sc[s] = Math.exp(sc[s] - mx);
          sum += sc[s];
        }
        for (let j = 0; j < dk; j++) {
          let acc = 0;
          for (let s = 0; s <= t; s++) acc += sc[s] * qkv[s * 3 * d + 2 * d + hd * dk + j];
          z[t * d + hd * dk + j] = acc / sum;
        }
      }
    }
    const proj = linear(z, r0, n, d, w[p + 'attn.proj.weight'], w[p + 'attn.proj.bias'], d);
    const x1 = new Float32Array(x);
    for (let t = r0; t < n; t++) for (let j = 0; j < d; j++) x1[t * d + j] += proj[t * d + j];
    const b2 = layerNorm(x1, r0, n, d, w[p + 'ln2.weight'], w[p + 'ln2.bias']);
    const f1 = linear(b2, r0, n, d, w[p + 'ffn.0.weight'], w[p + 'ffn.0.bias'], 4 * d);
    for (let i = r0 * 4 * d; i < n * 4 * d; i++) f1[i] = gelu(f1[i]);
    const f2 = linear(f1, r0, n, 4 * d, w[p + 'ffn.2.weight'], w[p + 'ffn.2.bias'], d);
    const x2 = new Float32Array(x1);
    for (let t = r0; t < n; t++) for (let j = 0; j < d; j++) x2[t * d + j] += f2[t * d + j];
    x = x2;
  }
  const hl = layerNorm(x, n - 1, n, d, w['ln_f.weight'], w['ln_f.bias']);
  const logits = new Float64Array(V);
  for (let v = 0; v < V; v++) {
    let s = 0;
    for (let j = 0; j < d; j++) s += hl[(n - 1) * d + j] * w['tok.weight'][v * d + j]; // weight tying: the head is the token table
    logits[v] = s;
  }
  return logits;
}

/** Probabilities after temperature T (0 = greedy: all on the largest score) and top-k (0 = keep all). */
export function nextProbs(logits: ArrayLike<number>, T: number, topK: number): Float64Array {
  const n = logits.length;
  const p = new Float64Array(n);
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => logits[b] - logits[a] || a - b);
  if (T <= 0) {
    p[order[0]] = 1;
    return p;
  }
  const keep = topK > 0 ? Math.min(topK, n) : n;
  const mx = logits[order[0]] / T;
  let s = 0;
  for (let k = 0; k < keep; k++) {
    const i = order[k];
    p[i] = Math.exp(logits[i] / T - mx);
    s += p[i];
  }
  for (let k = 0; k < keep; k++) p[order[k]] /= s;
  return p;
}

export function encodeText(m: Gpt, s: string): { ids: number[]; dropped: number } {
  const ids: number[] = [];
  let dropped = 0;
  for (const c of s) {
    const i = m.vocab.indexOf(c);
    if (i < 0) dropped++;
    else ids.push(i);
  }
  return { ids, dropped };
}

/** Draw an index from probabilities with one uniform number u in [0, 1). */
export function drawFrom(p: ArrayLike<number>, u: number): number {
  let c = 0;
  let lastPositive = 0;
  for (let i = 0; i < p.length; i++) {
    if (p[i] > 0) lastPositive = i;
    c += p[i];
    if (u < c) return i;
  }
  return lastPositive;
}
