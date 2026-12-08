// P10.C2: counting functions for the KV-cache widgets. Everything is computed from the shape of the model.
// FLOPs are matrix-product FLOPs of the blocks only (2 per multiply-add), as in P7.12; the output layer is left out.

export type KvShape = {
  id: string;
  label: string;
  layers: number; // L_layers
  d: number; // model width
  heads: number; // query heads
  kvHeads: number; // key/value heads
  dHead: number;
  ff: number; // feed-forward width
  mlpMats: number; // 2 for GELU MLP, 3 for gated (SwiGLU)
  source: string;
};

export const SHAPES: KvShape[] = [
  {
    id: 'gpt2', label: 'GPT-2 small', layers: 12, d: 768, heads: 12, kvHeads: 12, dHead: 64, ff: 3072, mlpMats: 2,
    source: 'GPT-2 small: 12 layers, width 768, 12 heads of 64',
  },
  {
    id: 'mistral', label: 'Mistral 7B v0.1', layers: 32, d: 4096, heads: 32, kvHeads: 8, dHead: 128, ff: 14336, mlpMats: 3,
    source: 'config.json of Mistral 7B v0.1 (Apache 2.0): 32 layers, width 4096, 32 query heads, 8 key/value heads of 128',
  },
];

/** FLOPs of the linear (weight-matrix) work of the blocks for one token. */
export function linearPerToken(s: KvShape): number {
  const attn = s.d * s.heads * s.dHead + 2 * s.d * s.kvHeads * s.dHead + s.heads * s.dHead * s.d;
  const mlp = s.mlpMats * s.d * s.ff;
  return s.layers * 2 * (attn + mlp);
}

/** FLOPs of the pair work (scores and weighted sum) of the blocks when q query rows meet k key rows. */
export function pairFlops(s: KvShape, q: number, k: number): number {
  return s.layers * 4 * q * k * s.heads * s.dHead;
}

/** Bytes kept in the cache for s tokens of one sequence. */
export function cacheBytes(sh: KvShape, tokens: number, bytesPerNumber: number): number {
  return 2 * sh.layers * sh.kvHeads * sh.dHead * tokens * bytesPerNumber;
}

export type StepRow = {
  step: number; // 0 = prefill
  s: number; // tokens in the context after the step's input
  newTokens: number; // tokens the cached version computes
  withCache: number; // FLOPs of this step
  noCache: number;
  cumWith: number;
  cumNo: number;
  cache: number; // cache bytes after the step
};

/** Prefill of P tokens, then `steps` decode steps of one token each. */
export function runRows(sh: KvShape, P: number, steps: number, bytes: number): StepRow[] {
  const rows: StepRow[] = [];
  let cw = 0;
  let cn = 0;
  for (let j = 0; j <= steps; j++) {
    const s = P + j;
    const m = j === 0 ? P : 1;
    const w = linearPerToken(sh) * m + pairFlops(sh, m, s);
    const n = linearPerToken(sh) * s + pairFlops(sh, s, s);
    cw += w;
    cn += n;
    rows.push({ step: j, s, newTokens: m, withCache: w, noCache: n, cumWith: cw, cumNo: cn, cache: cacheBytes(sh, s, bytes) });
  }
  return rows;
}

export type CellKind = 'none' | 'new' | 'reused' | 'repeat';

/** What happens to position p (1-based) in step row r, in the cached run and the uncached run. */
export function cellKind(mode: 'cache' | 'nocache', P: number, step: number, p: number): CellKind {
  const s = P + step;
  if (p > s) return 'none';
  const firstNew = step === 0 ? 1 : s;
  if (p >= firstNew) return 'new';
  return mode === 'cache' ? 'reused' : 'repeat';
}

/** Three significant digits without exponent notation (toPrecision switches to e+ at 1000). */
function prec3(x: number): string {
  if (x >= 100) return String(Math.round(x));
  if (x >= 10) return x.toFixed(1);
  return x.toFixed(2);
}

export function fmtFlops(x: number): string {
  const u: [number, string][] = [[1e12, 'TFLOPs'], [1e9, 'GFLOPs'], [1e6, 'MFLOPs'], [1e3, 'KFLOPs']];
  for (const [v, n] of u) if (x >= v) return `${prec3(x / v)} ${n}`;
  return `${Math.round(x)} FLOPs`;
}

export function fmtBytes(x: number): string {
  const u: [number, string][] = [[1e9, 'GB'], [1e6, 'MB'], [1e3, 'KB']];
  for (const [v, n] of u) if (x >= v) return `${prec3(x / v)} ${n}`;
  return `${Math.round(x)} B`;
}

export function fmtInt(x: number): string {
  return Math.round(x).toLocaleString('en-US');
}
