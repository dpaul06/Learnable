// P8.9: the exact score of a noised 2-D Gaussian mixture, and four samplers that use it (Langevin, annealed Langevin, the DDPM
// sampler and DDIM). No network is trained: for a mixture of Gaussians the noised density p_t is another mixture, so its score is
// a closed form. All of it is checked against NumPy (tests/data/P8.9-reference.json, made by scripts/p8-9-score-field.py).
import { mulberry32 } from '../probability/dice';

export const T = 1000;
/** Ho et al. (2020): beta_t rises linearly from 1e-4 to 0.02 over T = 1000 steps; ABAR[t] is the product of (1 - beta_s) for s up to t, ABAR[0] = 1. */
export const ABAR: Float64Array = (() => {
  const a = new Float64Array(T + 1);
  a[0] = 1;
  for (let t = 1; t <= T; t++) {
    const beta = 1e-4 + ((0.02 - 1e-4) * (t - 1)) / (T - 1);
    a[t] = a[t - 1] * (1 - beta);
  }
  return a;
})();
/** the noise scale sqrt(1 - abar_t) of x_t = sqrt(abar_t) x_0 + sqrt(1 - abar_t) eps */
export const sigmaOf = (t: number) => Math.sqrt(1 - ABAR[t]);

export type Mixture = {
  id: 'moons' | 'blobs';
  name: string;
  /** centres, interleaved x, y */
  mu: Float64Array;
  /** common standard deviation of every component */
  s: number;
  w: Float64Array;
  /** natural logarithm of w, computed once */
  logw: Float64Array;
  /** 0 or 1: which moon (or which blob) a component belongs to */
  group: Uint8Array;
  K: number;
  groupNames: [string, string];
  /** share of the data in group 1 */
  shareB: number;
};

function make(id: Mixture['id'], name: string, centres: number[][], s: number, w: number[], group: number[], groupNames: [string, string]): Mixture {
  const K = centres.length;
  const mu = new Float64Array(2 * K);
  centres.forEach((c, k) => { mu[2 * k] = c[0]; mu[2 * k + 1] = c[1]; });
  return {
    id, name, mu, s, w: Float64Array.from(w), logw: Float64Array.from(w.map(Math.log)), group: Uint8Array.from(group), K, groupNames,
    shareB: w.reduce((a, v, k) => a + (group[k] === 1 ? v : 0), 0),
  };
}

/** two moons as 12 + 12 Gaussians of standard deviation 0.17 placed along two half circles, centred and scaled by 1.2 */
export const MOONS: Mixture = (() => {
  const c: number[][] = [];
  const g: number[] = [];
  for (let j = 0; j < 12; j++) { const th = (Math.PI * j) / 11; c.push([(Math.cos(th) - 0.5) * 1.2, (Math.sin(th) - 0.25) * 1.2]); g.push(0); }
  for (let j = 0; j < 12; j++) { const th = (Math.PI * j) / 11; c.push([(1 - Math.cos(th) - 0.5) * 1.2, (0.5 - Math.sin(th) - 0.25) * 1.2]); g.push(1); }
  return make('moons', 'Two moons', c, 0.17, new Array(24).fill(1 / 24), g, ['upper moon', 'lower moon']);
})();

/** two round blobs, 80% on the left and 20% on the right, far enough apart that almost no data lies between them */
export const BLOBS: Mixture = make('blobs', 'Two blobs, 80:20', [[-1.8, 0], [1.8, 0]], 0.4, [0.8, 0.2], [0, 1], ['left blob', 'right blob']);

export const MIXTURES = [MOONS, BLOBS] as const;

const LOG2PI = Math.log(2 * Math.PI);
const lse = new Float64Array(64);

/**
 * Exact score of p_t at (x, y). x_t = sqrt(abar) x_0 + sqrt(1 - abar) eps, so p_t is the mixture of N(sqrt(abar) mu_k, v I) with
 * v = abar s^2 + 1 - abar. The score is the sum over k of r_k (centre_k - x) / v, where r_k is the share of x that belongs to component k.
 * Returns [score_x, score_y, log p_t(x, y)].
 */
export function scoreAt(m: Mixture, x: number, y: number, t: number, out: number[] = [0, 0, 0]): number[] {
  const ab = ABAR[t];
  const sa = Math.sqrt(ab);
  const v = ab * m.s * m.s + 1 - ab;
  let mx = -Infinity;
  for (let k = 0; k < m.K; k++) {
    const dx = x - sa * m.mu[2 * k], dy = y - sa * m.mu[2 * k + 1];
    const l = m.logw[k] - (0.5 * (dx * dx + dy * dy)) / v;
    lse[k] = l;
    if (l > mx) mx = l;
  }
  let z = 0;
  for (let k = 0; k < m.K; k++) z += Math.exp(lse[k] - mx);
  let gx = 0, gy = 0;
  for (let k = 0; k < m.K; k++) {
    const r = Math.exp(lse[k] - mx) / z;
    gx += r * (sa * m.mu[2 * k] - x);
    gy += r * (sa * m.mu[2 * k + 1] - y);
  }
  out[0] = gx / v;
  out[1] = gy / v;
  out[2] = mx + Math.log(z) - Math.log(v) - LOG2PI;
  return out;
}

/** the exact noise predictor: the minimiser of E|eps - eps_theta(x_t, t)|^2 is -sqrt(1 - abar_t) times the score of p_t */
export function epsExact(m: Mixture, x: number, y: number, t: number, out: number[] = [0, 0, 0]): number[] {
  scoreAt(m, x, y, t, out);
  const sg = sigmaOf(t);
  out[0] *= -sg;
  out[1] *= -sg;
  return out;
}

/** density of p_t on a grid (for the background), values scaled so the maximum is 1 */
export function densityGrid(m: Mixture, t: number, lo: number, hi: number, n: number): Float64Array {
  const g = new Float64Array(n * n);
  const o = [0, 0, 0];
  let mx = -Infinity;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = lo + ((i + 0.5) / n) * (hi - lo), y = hi - ((j + 0.5) / n) * (hi - lo);
      scoreAt(m, x, y, t, o);
      g[j * n + i] = o[2];
      if (o[2] > mx) mx = o[2];
    }
  }
  for (let i = 0; i < g.length; i++) g[i] = Math.exp(g[i] - mx);
  return g;
}

// ---------- random numbers ----------
export function makeNormal(seed: number) {
  const u = mulberry32(seed);
  let spare: number | null = null;
  return () => {
    if (spare !== null) { const s = spare; spare = null; return s; }
    let a = 0;
    while (a === 0) a = u();
    const b = u();
    const r = Math.sqrt(-2 * Math.log(a));
    spare = r * Math.sin(2 * Math.PI * b);
    return r * Math.cos(2 * Math.PI * b);
  };
}

// ---------- the samplers ----------
export type Method = 'langevin' | 'annealed' | 'ddpm' | 'ddim';
export const LANGEVIN_STEPS = 300;
export const LANGEVIN_ETA = 0.03;
export const ANNEAL_LEVELS = 20;
export const ANNEAL_PER_LEVEL = 15;
export const N_PARTICLES = 300;
export const N_TRACKS = 12;
export const STEP_CHOICES = [3, 5, 10, 20, 50, 100, 200, 500, 1000] as const;

/** the annealing levels: t = 1000 down to 0, evenly spaced in sqrt(t) */
export function annealLevels(): number[] {
  const out: number[] = [];
  for (let i = 0; i < ANNEAL_LEVELS; i++) {
    const r = Math.sqrt(T) * (1 - i / (ANNEAL_LEVELS - 1));
    out.push(Math.round(r * r));
  }
  return out;
}
/** DDIM time points tau_0 = 0 < tau_1 < ... < tau_S = T, evenly spaced and rounded */
export function taus(S: number): number[] {
  const out: number[] = [];
  for (let i = 0; i <= S; i++) out.push(Math.round((i * T) / S));
  return out;
}

export type SamplerOpts = { method: Method; S: number; t: number; seed: number; n?: number };

export class Sampler {
  readonly m: Mixture;
  readonly method: Method;
  readonly S: number;
  readonly t: number;
  readonly n: number;
  x: Float64Array;
  /** steps done, and steps in the whole run */
  k = 0;
  readonly total: number;
  /** noise level t (of the score that the last step used) */
  level = T;
  /** positions of the first N_TRACKS particles after every step, interleaved: [step][track][x, y] */
  track: Float32Array;
  private rng: () => number;
  private ts: number[] = [];
  private levels: number[] = [];
  private o = [0, 0, 0];

  constructor(m: Mixture, o: SamplerOpts) {
    this.m = m;
    this.method = o.method;
    this.S = o.S;
    this.t = o.t;
    this.n = o.n ?? N_PARTICLES;
    const init = makeNormal(o.seed * 7919 + 1);
    this.x = new Float64Array(2 * this.n);
    for (let i = 0; i < this.x.length; i++) this.x[i] = init();
    this.rng = makeNormal(o.seed * 104729 + 3);
    if (o.method === 'langevin') this.total = LANGEVIN_STEPS;
    else if (o.method === 'annealed') { this.total = ANNEAL_LEVELS * ANNEAL_PER_LEVEL; this.levels = annealLevels(); }
    else { this.total = o.S; this.ts = taus(o.S); }
    this.level = o.method === 'langevin' ? o.t : T;
    this.track = new Float32Array((this.total + 1) * 2 * N_TRACKS);
    this.record();
  }

  private record() {
    const base = this.k * 2 * N_TRACKS;
    for (let i = 0; i < 2 * N_TRACKS; i++) this.track[base + i] = this.x[i];
  }

  get done() { return this.k >= this.total; }

  /** the noise level t of the score that the next step will use (0 when the run is finished) */
  get nextLevel(): number {
    if (this.done) return 0;
    if (this.method === 'langevin') return this.t;
    if (this.method === 'annealed') return this.levels[Math.floor(this.k / ANNEAL_PER_LEVEL)];
    return this.ts[this.S - this.k];
  }

  /** one step for every particle; returns false when the run is already finished */
  step(): boolean {
    if (this.done) return false;
    const { m, x, o } = this;
    const n = this.n;
    const rng = this.rng;
    if (this.method === 'langevin' || this.method === 'annealed') {
      let t = this.t, eta = LANGEVIN_ETA;
      if (this.method === 'annealed') {
        t = this.levels[Math.floor(this.k / ANNEAL_PER_LEVEL)];
        eta = 0.1 * Math.max(1 - ABAR[t], 0.0025);
      }
      this.level = t;
      const sq = Math.sqrt(eta);
      for (let i = 0; i < n; i++) {
        scoreAt(m, x[2 * i], x[2 * i + 1], t, o);
        x[2 * i] += (eta / 2) * o[0] + sq * rng();
        x[2 * i + 1] += (eta / 2) * o[1] + sq * rng();
      }
    } else {
      const i = this.S - this.k;
      const t = this.ts[i], tp = this.ts[i - 1];
      this.level = t;
      const a = ABAR[t], ap = ABAR[tp];
      const sg1 = Math.sqrt(1 - a), sa = Math.sqrt(a), sap = Math.sqrt(ap);
      // eta = 0 is DDIM; eta = 1 is the DDPM sampler (Song, Meng and Ermon 2021, eq. 12 and 16)
      const eta = this.method === 'ddpm' ? 1 : 0;
      const sg = eta * Math.sqrt((1 - ap) / (1 - a)) * Math.sqrt(1 - a / ap);
      const dirc = Math.sqrt(Math.max(0, 1 - ap - sg * sg));
      for (let p = 0; p < n; p++) {
        epsExact(m, x[2 * p], x[2 * p + 1], t, o);
        for (let c = 0; c < 2; c++) {
          const e = o[c];
          const x0 = (x[2 * p + c] - sg1 * e) / sa;
          x[2 * p + c] = sap * x0 + dirc * e + (sg > 0 ? sg * rng() : 0);
        }
      }
    }
    this.k++;
    this.record();
    return true;
  }

  finish() { while (this.step()); }

  /** for every particle, the group (0 or 1) of the nearest component centre */
  groups(): Uint8Array {
    const { m, x, n } = this;
    const g = new Uint8Array(n);
    for (let p = 0; p < n; p++) {
      let best = Infinity;
      for (let k = 0; k < m.K; k++) {
        const dx = x[2 * p] - m.mu[2 * k], dy = x[2 * p + 1] - m.mu[2 * k + 1];
        const d = dx * dx + dy * dy;
        if (d < best) { best = d; g[p] = m.group[k]; }
      }
    }
    return g;
  }

  /** statistics of the current particles */
  stats() {
    const { m, x, n } = this;
    let stray = 0, groupB = 0, off = 0;
    for (let p = 0; p < n; p++) {
      let best = Infinity, bk = 0;
      for (let k = 0; k < m.K; k++) {
        const dx = x[2 * p] - m.mu[2 * k], dy = x[2 * p + 1] - m.mu[2 * k + 1];
        const d = dx * dx + dy * dy;
        if (d < best) { best = d; bk = k; }
      }
      if (Math.sqrt(best) > 3 * m.s) stray++;
      if (m.group[bk] === 1) groupB++;
      if (Math.abs(x[2 * p]) > 3 || Math.abs(x[2 * p + 1]) > 3) off++;
    }
    return { stray: stray / n, groupB: groupB / n, off: off / n };
  }
}
