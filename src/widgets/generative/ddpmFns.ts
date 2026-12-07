// P8.8: the toy DDPM of the signature widget. Everything is in the plane: 200 training points on two moons (own synthetic
// data), the DDPM forward process with a linear schedule (beta from 1e-4 * 1000/T to 0.02 * 1000/T over T = 100 steps, so
// that abar_T equals the abar_T of T = 1000), and two noise predictors eps(x, t):
//   "exact":   E[eps | x_t] for the empirical distribution of the 200 points (a softmax over the points, no training),
//   "network": a small MLP trained with L_simple by scripts/p8-8-ddpm-toy.py (PyTorch); the forward pass is repeated here.
// Sampling is Algorithm 2 of Ho, Jain and Abbeel (2020) with sigma_t^2 = beta_t.
import data from './ddpmMoonsNet.json' with { type: 'json' };
import { mulberry32 } from '../probability/dice';

export const T = data.T as number;
export const N_PTS = 240; // particles shown in the plot
export const N_TRACK = 6; // particles whose whole path is drawn
export const TRAIN: number[][] = data.train as number[][];
export const N_TRAIN = TRAIN.length;
const TX = Float64Array.from(TRAIN.flat());

const S = 1000 / T;
export const BETA = Float64Array.from({ length: T }, (_, i) => (1e-4 * S) + (0.02 * S - 1e-4 * S) * (i / (T - 1)));
export const ALPHA = BETA.map((b) => 1 - b);
export const ABAR = (() => {
  const a = new Float64Array(T);
  let p = 1;
  for (let i = 0; i < T; i++) { p *= ALPHA[i]; a[i] = p; }
  return a;
})();
/** abar_t for t = 0..T (abar_0 = 1). */
export const abar = (t: number) => (t <= 0 ? 1 : ABAR[t - 1]);
export const beta = (t: number) => BETA[t - 1];

export type Denoiser = 'exact' | 'network';

type Layer = { W: Float64Array; b: Float64Array; out: number; inn: number };
const LAYERS: Layer[] = (data.layers as { W: number[]; b: number[]; out: number; in: number }[]).map((l) => ({
  W: Float64Array.from(l.W), b: Float64Array.from(l.b), out: l.out, inn: l.in,
}));
const FREQ = data.freq as number[];

/** The trained network eps_theta(x, t) for one point; returns [e1, e2]. */
export function netEps(x1: number, x2: number, t: number, out: Float64Array | number[] = new Float64Array(2)): Float64Array | number[] {
  const u = t / T;
  let z = new Float64Array(11);
  z[0] = x1; z[1] = x2; z[2] = u;
  FREQ.forEach((k, i) => { z[3 + 2 * i] = Math.sin(Math.PI * k * u); z[4 + 2 * i] = Math.cos(Math.PI * k * u); });
  for (let li = 0; li < LAYERS.length; li++) {
    const { W, b, out: no, inn } = LAYERS[li];
    const y = new Float64Array(no);
    for (let j = 0; j < no; j++) {
      let s = b[j];
      const o = j * inn;
      for (let i = 0; i < inn; i++) s += W[o + i] * z[i];
      y[j] = li < 3 ? s / (1 + Math.exp(-s)) : s;
    }
    z = y;
  }
  out[0] = z[0]; out[1] = z[1];
  return out;
}

/** The noise predictor that minimizes L_simple for the 200 training points: E[eps | x_t] with softmax weights over the points. */
export function exactEps(x1: number, x2: number, t: number, out: Float64Array | number[] = new Float64Array(2)): Float64Array | number[] {
  const a = abar(t), sa = Math.sqrt(a), c = 1 / (2 * (1 - a));
  let best = -Infinity;
  const lw = new Float64Array(N_TRAIN);
  for (let i = 0; i < N_TRAIN; i++) {
    const d1 = x1 - sa * TX[2 * i], d2 = x2 - sa * TX[2 * i + 1];
    lw[i] = -(d1 * d1 + d2 * d2) * c;
    if (lw[i] > best) best = lw[i];
  }
  let sw = 0, m1 = 0, m2 = 0;
  for (let i = 0; i < N_TRAIN; i++) {
    const w = Math.exp(lw[i] - best);
    sw += w; m1 += w * TX[2 * i]; m2 += w * TX[2 * i + 1];
  }
  m1 /= sw; m2 /= sw; // E[x0 | x_t]
  const s1 = Math.sqrt(1 - a);
  out[0] = (x1 - sa * m1) / s1; out[1] = (x2 - sa * m2) / s1;
  return out;
}

/** n standard normal pairs with Box-Muller and a seeded generator. */
export function normals(rnd: () => number, n: number): Float64Array {
  const out = new Float64Array(n);
  for (let i = 0; i < n; i += 2) {
    const u1 = 1 - rnd(), u2 = rnd(), r = Math.sqrt(-2 * Math.log(u1));
    out[i] = r * Math.cos(2 * Math.PI * u2);
    if (i + 1 < n) out[i + 1] = r * Math.sin(2 * Math.PI * u2);
  }
  return out;
}

export const REPLICATES = 5; // the chain runs on 5 copies of the 200 points so that measured numbers are less noisy; the first copy is drawn
const TXR = (() => { const a = new Float64Array(TX.length * REPLICATES); for (let r = 0; r < REPLICATES; r++) a.set(TX, r * TX.length); return a; })();
/** The forward process run as a real Markov chain (Eq. 2) on the 200 training points (and 4 more copies): states[t] for t = 0..T. */
export function forwardChain(seed: number): Float64Array[] {
  const rnd = mulberry32(seed);
  const states: Float64Array[] = [TXR];
  for (let t = 1; t <= T; t++) {
    const prev = states[t - 1], z = normals(rnd, prev.length), sa = Math.sqrt(ALPHA[t - 1]), sb = Math.sqrt(BETA[t - 1]);
    const cur = new Float64Array(prev.length);
    for (let i = 0; i < prev.length; i++) cur[i] = sa * prev[i] + sb * z[i];
    states.push(cur);
  }
  return states;
}

export type ForwardStats = { sqrtAbar: number; sqrtOneMinus: number; spread: number; meanSq: number; meanSqData: number };
/** Measured numbers of the chain at step t: the spread of x_t - sqrt(abar_t) x_0 (Eq. 4 says sqrt(1 - abar_t)) and the mean squared coordinate. */
export function forwardStats(states: Float64Array[], t: number): ForwardStats {
  const a = abar(t), sa = Math.sqrt(a), x = states[t];
  let s2 = 0, q = 0, q0 = 0;
  for (let i = 0; i < x.length; i++) { const d = x[i] - sa * TXR[i]; s2 += d * d; q += x[i] * x[i]; q0 += TXR[i] * TXR[i]; }
  return { sqrtAbar: sa, sqrtOneMinus: Math.sqrt(1 - a), spread: Math.sqrt(s2 / x.length), meanSq: q / x.length, meanSqData: q0 / x.length };
}

/** Algorithm 2 on N_PTS particles, one step at a time. */
export class Sampler {
  denoiser: Denoiser = 'exact';
  noise = true;
  seed: number;
  t = T;
  x = new Float64Array(2 * N_PTS);
  paths: number[][] = []; // [track][2 * k + {0,1}] positions after k steps
  private rnd: () => number;
  constructor(seed = 1) { this.seed = seed; this.reset(); }
  reset(seed = this.seed) {
    this.seed = seed;
    this.rnd = mulberry32(seed * 7919 + 13);
    this.x = normals(this.rnd, 2 * N_PTS);
    this.t = T;
    this.paths = Array.from({ length: N_TRACK }, (_, k) => [this.x[2 * k], this.x[2 * k + 1]]);
  }
  /** One reverse step x_t -> x_{t-1}. Returns false when t is already 0. */
  step(): boolean {
    const t = this.t;
    if (t <= 0) return false;
    const al = ALPHA[t - 1], be = BETA[t - 1], k = be / Math.sqrt(1 - ABAR[t - 1]), ia = 1 / Math.sqrt(al), sig = Math.sqrt(be);
    const z = t > 1 && this.noise ? normals(this.rnd, 2 * N_PTS) : null;
    const e = new Float64Array(2);
    const f = this.denoiser === 'exact' ? exactEps : netEps;
    for (let i = 0; i < N_PTS; i++) {
      f(this.x[2 * i], this.x[2 * i + 1], t, e);
      for (let c = 0; c < 2; c++) {
        const j = 2 * i + c;
        this.x[j] = ia * (this.x[j] - k * e[c]) + (z ? sig * z[j] : 0);
      }
    }
    this.t = t - 1;
    for (let q = 0; q < N_TRACK; q++) this.paths[q].push(this.x[2 * q], this.x[2 * q + 1]);
    return true;
  }
}

export type SamplerStats = { spread: number; nearest: number };
/** The spread of the cloud (standard deviation of a coordinate around the cloud's centre) and the average distance from a particle to its nearest training point. */
export function samplerStats(x: Float64Array): SamplerStats {
  let nd = 0, m1 = 0, m2 = 0, v = 0;
  const n = x.length / 2;
  for (let i = 0; i < n; i++) { m1 += x[2 * i]; m2 += x[2 * i + 1]; }
  m1 /= n; m2 /= n;
  for (let i = 0; i < n; i++) {
    v += (x[2 * i] - m1) ** 2 + (x[2 * i + 1] - m2) ** 2;
    let best = Infinity;
    for (let j = 0; j < N_TRAIN; j++) {
      const d1 = x[2 * i] - TX[2 * j], d2 = x[2 * i + 1] - TX[2 * j + 1];
      const d = d1 * d1 + d2 * d2;
      if (d < best) best = d;
    }
    nd += Math.sqrt(best);
  }
  return { spread: Math.sqrt(v / x.length), nearest: nd / n };
}

export const REFS = data.refs as { x: number[]; t: number; net: number[]; exact: number[] }[];
export const N_PARAMS = data.n_params as number;
export const ABAR_T = abar(T);
