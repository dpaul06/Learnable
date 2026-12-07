// P8.6: the small normalizing flow of the lesson, trained on two moons by scripts/p8-6-flow.py (PyTorch).
// K = 6 affine coupling layers (Dinh et al., 2017, Eq. 4 and 5). Layer k keeps coordinate a and maps the other one by
//   y_b = x_b * exp(s(x_a)) + t(x_a),   s = tanh(first output), t = second output of one network 1 -> 16 -> 16 -> 2.
// "Forward" is the data-to-noise direction f = f_K o ... o f_1; ln p(x) = ln N(f(x); 0, I) + sum of the log-scales.
import model from './flowModel.json' with { type: 'json' };
import { mulberry32 } from '../probability/dice';

export type P2 = [number, number];
type Layer = { a: number; W1: number[][]; b1: number[]; W2: number[][]; b2: number[]; W3: number[][]; b3: number[] };
const LAYERS = model.layers as Layer[];
export const K = LAYERS.length;
export const DATA = model.data as P2[];

function st(l: Layer, xa: number): { s: number; t: number } {
  const h1 = l.W1.map((w, j) => Math.max(0, w[0] * xa + l.b1[j]));
  const h2 = l.W2.map((w, j) => { let s = l.b2[j]; for (let i = 0; i < w.length; i++) s += w[i] * h1[i]; return Math.max(0, s); });
  const o = l.W3.map((w, j) => { let s = l.b3[j]; for (let i = 0; i < w.length; i++) s += w[i] * h2[i]; return s; });
  return { s: Math.tanh(o[0]), t: o[1] };
}

/** One coupling layer, data direction. Returns the output point and the log-determinant (= the log-scale s). */
export function layerForward(k: number, p: P2): { y: P2; logdet: number } {
  const l = LAYERS[k], a = l.a, b = 1 - a;
  const { s, t } = st(l, p[a]);
  const y: P2 = [0, 0];
  y[a] = p[a];
  y[b] = p[b] * Math.exp(s) + t;
  return { y, logdet: s };
}

/** One coupling layer, noise direction (its closed-form inverse). */
export function layerInverse(k: number, y: P2): P2 {
  const l = LAYERS[k], a = l.a, b = 1 - a;
  const { s, t } = st(l, y[a]);
  const x: P2 = [0, 0];
  x[a] = y[a];
  x[b] = (y[b] - t) * Math.exp(-s);
  return x;
}

/** Data to noise through all K layers: z, the K log-determinants and ln p(x). */
export function logDensity(x: P2): { z: P2; logdets: number[]; logpz: number; logp: number } {
  return logDensityFrom(x, 0);
}

/** Density of the variable after the first `first` layers: apply layers first..K-1 and add up their log-determinants. */
export function logDensityFrom(u: P2, first: number): { z: P2; logdets: number[]; logpz: number; logp: number } {
  let p = u;
  const logdets: number[] = [];
  for (let k = first; k < K; k++) { const r = layerForward(k, p); p = r.y; logdets.push(r.logdet); }
  const logpz = -0.5 * (p[0] * p[0] + p[1] * p[1]) - Math.log(2 * Math.PI);
  return { z: p, logdets, logpz, logp: logpz + logdets.reduce((s, v) => s + v, 0) };
}

/** Stage s runs from 0 (noise) to K (data): the noise after the last s inverse layers have been applied. */
export function atStage(z: P2, stage: number): P2 {
  let p = z;
  for (let k = K - 1; k >= K - stage; k--) p = layerInverse(k, p);
  return p;
}

/** The density of the variable at stage s, at a point u of that space: only the last s layers lie between u and noise. */
export const stageLogDensity = (u: P2, stage: number) => logDensityFrom(u, K - stage);

/** Seeded standard-normal draws (Box-Muller on mulberry32). */
export function gaussianDraws(seed: number, n: number): P2[] {
  const r = mulberry32(seed), out: P2[] = [];
  for (let i = 0; i < n; i++) {
    const u1 = Math.max(r(), 1e-12), u2 = r(), m = Math.sqrt(-2 * Math.log(u1));
    out.push([m * Math.cos(2 * Math.PI * u2), m * Math.sin(2 * Math.PI * u2)]);
  }
  return out;
}

/** Density on an n x n grid over [-lim, lim]^2 at the given stage (row 0 is the top row, y = +lim). */
export function densityGrid(stage: number, n: number, lim: number): Float64Array {
  const out = new Float64Array(n * n);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const x = -lim + ((c + 0.5) / n) * 2 * lim, y = lim - ((r + 0.5) / n) * 2 * lim;
    out[r * n + c] = Math.exp(stageLogDensity([x, y], stage).logp);
  }
  return out;
}
