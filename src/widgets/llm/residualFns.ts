// P10.A4: the residual stream of the trained character-level GPT of P7.11 (2 blocks, d = 48, pre-LN, tied head).
// This file re-runs that model's forward pass and keeps every WRITE to the residual stream, so the widgets can show
// the stream after each write, read it with the final LayerNorm and the unembedding (the logit lens), and split a
// score into one part per write. The weights come from ../transformers/gptModel.json (loaded by loadGpt).
import { loadGpt, encodeText, type Gpt } from '../transformers/gptFns';

export { loadGpt, encodeText };
export type { Gpt };

export const WRITE_NAMES = ['Embedding', 'Attention 1', 'MLP 1', 'Attention 2', 'MLP 2'] as const;
export const WRITE_SHORT = ['Embed', 'Attn 1', 'MLP 1', 'Attn 2', 'MLP 2'] as const;

const GELU_C = Math.sqrt(2 / Math.PI);
const gelu = (x: number) => 0.5 * x * (1 + Math.tanh(GELU_C * (x + 0.044715 * x * x * x)));

function layerNormRows(x: Float64Array, n: number, d: number, g: Float32Array, b: Float32Array): Float64Array {
  const y = new Float64Array(n * d);
  for (let t = 0; t < n; t++) {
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

function linear(x: Float64Array, n: number, inDim: number, W: Float32Array, b: Float32Array, outDim: number): Float64Array {
  const y = new Float64Array(n * outDim);
  for (let t = 0; t < n; t++) {
    for (let o = 0; o < outDim; o++) {
      let s = b[o];
      for (let j = 0; j < inDim; j++) s += x[t * inDim + j] * W[o * inDim + j];
      y[t * outDim + o] = s;
    }
  }
  return y;
}

export type Writes = {
  n: number;
  d: number;
  /** writes[k] is an (n, d) array: the vector that write k adds to the stream at each position. */
  writes: Float64Array[];
};

/** Run the model on the ids (cropped to the last T) and keep the five writes at every position. */
export function runWrites(m: Gpt, idsIn: number[]): Writes {
  const ids = idsIn.length > m.T ? idsIn.slice(idsIn.length - m.T) : idsIn;
  const n = ids.length;
  const { d, h, L, w } = m;
  const dk = d / h;
  let x = new Float64Array(n * d);
  for (let t = 0; t < n; t++) for (let j = 0; j < d; j++) x[t * d + j] = w['tok.weight'][ids[t] * d + j] + w['pos.weight'][t * d + j];
  const writes: Float64Array[] = [Float64Array.from(x)];
  for (let l = 0; l < L; l++) {
    const p = `blocks.${l}.`;
    const a = layerNormRows(x, n, d, w[p + 'ln1.weight'], w[p + 'ln1.bias']);
    const qkv = linear(a, n, d, w[p + 'attn.qkv.weight'], w[p + 'attn.qkv.bias'], 3 * d);
    const z = new Float64Array(n * d);
    const sc = new Float64Array(n);
    for (let hd = 0; hd < h; hd++) {
      for (let t = 0; t < n; t++) {
        let mx = -Infinity;
        for (let s = 0; s <= t; s++) {
          let dot = 0;
          for (let j = 0; j < dk; j++) dot += qkv[t * 3 * d + hd * dk + j] * qkv[s * 3 * d + d + hd * dk + j];
          sc[s] = dot / Math.sqrt(dk);
          if (sc[s] > mx) mx = sc[s];
        }
        let sum = 0;
        for (let s = 0; s <= t; s++) { sc[s] = Math.exp(sc[s] - mx); sum += sc[s]; }
        for (let j = 0; j < dk; j++) {
          let acc = 0;
          for (let s = 0; s <= t; s++) acc += sc[s] * qkv[s * 3 * d + 2 * d + hd * dk + j];
          z[t * d + hd * dk + j] = acc / sum;
        }
      }
    }
    const att = linear(z, n, d, w[p + 'attn.proj.weight'], w[p + 'attn.proj.bias'], d);
    writes.push(att);
    const x1 = new Float64Array(x.length);
    for (let i = 0; i < x.length; i++) x1[i] = x[i] + att[i];
    const b2 = layerNormRows(x1, n, d, w[p + 'ln2.weight'], w[p + 'ln2.bias']);
    const f1 = linear(b2, n, d, w[p + 'ffn.0.weight'], w[p + 'ffn.0.bias'], 4 * d);
    for (let i = 0; i < f1.length; i++) f1[i] = gelu(f1[i]);
    const mlp = linear(f1, n, 4 * d, w[p + 'ffn.2.weight'], w[p + 'ffn.2.bias'], d);
    writes.push(mlp);
    x = new Float64Array(x.length);
    for (let i = 0; i < x.length; i++) x[i] = x1[i] + mlp[i];
  }
  return { n, d, writes };
}

/** The last position's stream after k+1 writes (k = 0 is the embedding alone). */
export function streamAt(r: Writes, k: number, pos = r.n - 1): Float64Array {
  const s = new Float64Array(r.d);
  for (let i = 0; i <= k; i++) for (let j = 0; j < r.d; j++) s[j] += r.writes[i][pos * r.d + j];
  return s;
}
export const writeAt = (r: Writes, k: number, pos = r.n - 1) => r.writes[k].slice(pos * r.d, (pos + 1) * r.d);

/** The logit lens: final LayerNorm, then the unembedding (the token table, weight tying). Returns scores. */
export function lensLogits(m: Gpt, vec: Float64Array): Float64Array {
  const { d } = m;
  const h = layerNormRows(vec, 1, d, m.w['ln_f.weight'], m.w['ln_f.bias']);
  const V = m.vocab.length;
  const out = new Float64Array(V);
  for (let v = 0; v < V; v++) {
    let s = 0;
    for (let j = 0; j < d; j++) s += h[j] * m.w['tok.weight'][v * d + j];
    out[v] = s;
  }
  return out;
}

export function softmax(z: ArrayLike<number>): Float64Array {
  let mx = -Infinity;
  for (let i = 0; i < z.length; i++) if (z[i] > mx) mx = z[i];
  const e = new Float64Array(z.length);
  let s = 0;
  for (let i = 0; i < z.length; i++) { e[i] = Math.exp(z[i] - mx); s += e[i]; }
  for (let i = 0; i < z.length; i++) e[i] /= s;
  return e;
}

export function topK(p: ArrayLike<number>, k: number): number[] {
  return Array.from({ length: p.length }, (_, i) => i).sort((a, b) => p[b] - p[a] || a - b).slice(0, k);
}

export const norm = (v: ArrayLike<number>) => { let s = 0; for (let i = 0; i < v.length; i++) s += v[i] * v[i]; return Math.sqrt(s); };

/**
 * Split the final score of character v into one part per write. With the final stream x = sum of writes u_k,
 * score_v = sum_k c_k + c_bias, where c_k = (1/sigma) * sum_j E[v][j] * gamma_j * (u_k[j] - mean(u_k)),
 * sigma = sqrt(var(x) + 1e-5) of the FINAL stream (the same for every write), and c_bias = sum_j E[v][j] * beta_j.
 */
export function contributions(m: Gpt, r: Writes, v: number): { parts: number[]; bias: number; total: number } {
  const { d } = m;
  const fin = streamAt(r, r.writes.length - 1);
  let mean = 0;
  for (let j = 0; j < d; j++) mean += fin[j];
  mean /= d;
  let va = 0;
  for (let j = 0; j < d; j++) va += (fin[j] - mean) ** 2;
  const sigma = Math.sqrt(va / d + 1e-5);
  const E = m.w['tok.weight'];
  const g = m.w['ln_f.weight'];
  const be = m.w['ln_f.bias'];
  const parts: number[] = [];
  for (let k = 0; k < r.writes.length; k++) {
    const u = writeAt(r, k);
    let mu = 0;
    for (let j = 0; j < d; j++) mu += u[j];
    mu /= d;
    let s = 0;
    for (let j = 0; j < d; j++) s += E[v * d + j] * g[j] * (u[j] - mu);
    parts.push(s / sigma);
  }
  let bias = 0;
  for (let j = 0; j < d; j++) bias += E[v * d + j] * be[j];
  return { parts, bias, total: parts.reduce((a, b) => a + b, 0) + bias };
}

/** Shown form of a character: space and new line get visible names. */
export const showChar = (c: string) => (c === ' ' ? '␣' : c === '\n' ? '↵' : c);
export const spokenChar = (c: string) => (c === ' ' ? 'space' : c === '\n' ? 'new line' : c);

export const PRESETS: { label: string; text: string }[] = [
  { label: 'To be, or not to b', text: 'To be, or not to b' },
  { label: 'ROMEO.↵', text: 'ROMEO.\n' },
  { label: 'JULIET.↵O R', text: 'JULIET.\nO R' },
  { label: 'The king ', text: 'The king ' },
];
