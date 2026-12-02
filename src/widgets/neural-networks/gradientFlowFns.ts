// P4.16: the gradient through a deep stack, layer by layer. Kept apart from the Svelte file so tests can compare it with a NumPy
// reference (tests/data/P4.16-reference.py). Layer l computes z_l = W_l h_(l-1) and a_l = phi(z_l), then h_l = a_l (plain) or
// h_l = h_(l-1) + a_l (skip connection). The bar of layer l is the length of delta_l = dL/dz_l, which is also the gradient of that
// layer's bias. The backward pass starts from a random gradient of length 1 at the output.
import { mulberry32 } from '../probability/dice';

export const WIDTH = 32;
export const MAX_DEPTH = 30;
export type ActId = 'sigmoid' | 'tanh' | 'relu';
export const ACTS: { id: ActId; name: string }[] = [
  { id: 'sigmoid', name: 'Sigmoid' },
  { id: 'tanh', name: 'tanh' },
  { id: 'relu', name: 'ReLU' },
];

function normals(rnd: () => number, n: number): Float64Array {
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const u1 = 1 - rnd();
    const u2 = rnd();
    out[i] = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  }
  return out;
}

const cache = new Map<number, { w: Float64Array[]; x: Float64Array; g: Float64Array }>();
function draws(seed: number) {
  let d = cache.get(seed);
  if (!d) {
    const w: Float64Array[] = [];
    for (let l = 1; l <= MAX_DEPTH; l++) w.push(normals(mulberry32(seed * 1000 + l), WIDTH * WIDTH));
    const x = normals(mulberry32(seed * 1000 + 500), WIDTH);
    const g = normals(mulberry32(seed * 1000 + 700), WIDTH);
    let s = 0;
    for (let i = 0; i < WIDTH; i++) s += g[i] * g[i];
    s = Math.sqrt(s);
    for (let i = 0; i < WIDTH; i++) g[i] /= s;
    d = { w, x, g };
    if (cache.size > 8) cache.clear();
    cache.set(seed, d);
  }
  return d;
}

/** bars[l-1] = length of dL/dz_l for l = 1..depth. Weights are N(0, gain^2 / WIDTH). */
export function gradientBars(act: ActId, depth: number, gain: number, skip: boolean, seed: number): number[] {
  const n = WIDTH;
  const { w, x, g: g0 } = draws(seed);
  const scale = gain / Math.sqrt(n);
  const zs: Float64Array[] = [];
  const as: Float64Array[] = [];
  let h = Float64Array.from(x);
  for (let l = 0; l < depth; l++) {
    const W = w[l];
    const z = new Float64Array(n);
    const a = new Float64Array(n);
    for (let o = 0; o < n; o++) {
      let s = 0;
      const wo = o * n;
      for (let i = 0; i < n; i++) s += W[wo + i] * h[i];
      s *= scale;
      z[o] = s;
      a[o] = act === 'tanh' ? Math.tanh(s) : act === 'relu' ? (s > 0 ? s : 0) : 1 / (1 + Math.exp(-s));
    }
    zs.push(z);
    as.push(a);
    if (skip) for (let i = 0; i < n; i++) h[i] += a[i]; else h = Float64Array.from(a);
  }
  let g = Float64Array.from(g0);
  const bars = new Array<number>(depth);
  for (let l = depth - 1; l >= 0; l--) {
    const d = new Float64Array(n);
    let nn = 0;
    for (let i = 0; i < n; i++) {
      const slope = act === 'tanh' ? 1 - as[l][i] * as[l][i] : act === 'relu' ? (zs[l][i] > 0 ? 1 : 0) : as[l][i] * (1 - as[l][i]);
      d[i] = g[i] * slope;
      nn += d[i] * d[i];
    }
    bars[l] = Math.sqrt(nn);
    const back = new Float64Array(n);
    const W = w[l];
    for (let o = 0; o < n; o++) {
      const v = d[o] * scale;
      if (v === 0) continue;
      const wo = o * n;
      for (let i = 0; i < n; i++) back[i] += v * W[wo + i];
    }
    if (skip) for (let i = 0; i < n; i++) g[i] += back[i]; else g = back;
  }
  return bars;
}

/** Clip by global norm: every entry is multiplied by min(1, c / norm). */
export function clipFactor(bars: number[], c: number): { norm: number; factor: number } {
  let s = 0;
  for (const b of bars) s += b * b;
  const norm = Math.sqrt(s);
  return { norm, factor: norm > c ? c / norm : 1 };
}
