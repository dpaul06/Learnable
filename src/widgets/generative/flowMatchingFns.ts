// P8.12: exact fields for a known Gaussian mixture in the plane, and three ways to carry noise to data with Euler steps.
//   data:   q(x) = sum_k pi_k N(m_k, s^2 I), three components (own synthetic data, nothing trained)
//   "flow": flow matching, path x_t = (1 - t) eps + t x_data (t = 0 noise, t = 1 data), EXACT marginal velocity
//           v(x, t) = E[x_data - eps | x_t = x]; Euler steps t = 0 -> 1 (Lipman et al. 2023; Liu et al. 2023).
//   "pf":   the probability-flow ODE of a variance-preserving diffusion with the EXACT score, continuous time u in [0, 1]
//           (u = 0 data, u = 1 noise), beta(u) = 0.1 + 19.9 u, abar(u) = exp(-(0.1 u + 9.95 u^2)); plain Euler steps in x.
//   "ddim": the same exact score used in DDIM steps (deterministic, eps-prediction form), same time grid.
// Everything here is checked against NumPy in tests/P8.12.spec.ts (data in tests/data/P8.12-reference.json,
// made by scripts/p8-12-flow.py).
import { mulberry32 } from '../probability/dice';

export type Method = 'pf' | 'ddim' | 'flow';
export const METHODS: Method[] = ['pf', 'ddim', 'flow'];
export const METHOD_NAME: Record<Method, string> = { pf: 'Diffusion ODE, Euler', ddim: 'Diffusion, DDIM steps', flow: 'Flow matching, Euler' };
export const STEP_CHOICES = [1, 2, 4, 8, 32, 100];

export const PI = [0.4, 0.3, 0.3];
export const MU: [number, number][] = [[-2.2, 0], [1.5, 1.8], [1.5, -1.8]];
export const S = 0.2; // standard deviation inside every component
export const N_PTS = 240;
export const N_TRACK = 18;
export const FINE = 200; // steps of the "exact" curves
export const N_FINE_PTS = 60; // the fine solution and the straightness use the first 60 of the 240 points (speed)
export const N_REF = 2400;
export const N_PROJ = 24;
export const ON_MODE_RADIUS = 3 * S;

export const beta = (u: number) => 0.1 + 19.9 * u;
export const abar = (u: number) => Math.exp(-(0.1 * u + 9.95 * u * u));

/** n standard normals with Box-Muller from a seeded generator. */
export function normals(rnd: () => number, n: number): Float64Array {
  const out = new Float64Array(n);
  for (let i = 0; i < n; i += 2) {
    const u1 = 1 - rnd(), u2 = rnd(), r = Math.sqrt(-2 * Math.log(u1));
    out[i] = r * Math.cos(2 * Math.PI * u2);
    if (i + 1 < n) out[i + 1] = r * Math.sin(2 * Math.PI * u2);
  }
  return out;
}

/** n points of the mixture (seeded). */
export function sampleData(seed: number, n: number): Float64Array {
  const rnd = mulberry32(seed);
  const z = normals(rnd, 2 * n);
  const out = new Float64Array(2 * n);
  for (let i = 0; i < n; i++) {
    const u = rnd();
    const k = u < PI[0] ? 0 : u < PI[0] + PI[1] ? 1 : 2;
    out[2 * i] = MU[k][0] + S * z[2 * i];
    out[2 * i + 1] = MU[k][1] + S * z[2 * i + 1];
  }
  return out;
}

/**
 * For the path x = a x_data + sg eps: the posterior weights r_k of the components given x, and E[x_data | x], E[eps | x].
 * Component k of x is N(a m_k, V) with V = a^2 s^2 + sg^2 (per coordinate); then
 *   E[x_data | x, k] = m_k + a s^2 (x - a m_k) / V,   E[eps | x, k] = sg (x - a m_k) / V.
 */
const LP = new Float64Array(3);
function posterior(x1: number, x2: number, a: number, sg: number, out: Float64Array) {
  const V = a * a * S * S + sg * sg;
  let mx = -Infinity;
  const lp = LP;
  for (let k = 0; k < 3; k++) {
    const d1 = x1 - a * MU[k][0], d2 = x2 - a * MU[k][1];
    lp[k] = Math.log(PI[k]) - Math.log(V) - (d1 * d1 + d2 * d2) / (2 * V);
    if (lp[k] > mx) mx = lp[k];
  }
  let z = 0;
  for (let k = 0; k < 3; k++) { lp[k] = Math.exp(lp[k] - mx); z += lp[k]; }
  let ex1 = 0, ex2 = 0, ee1 = 0, ee2 = 0;
  for (let k = 0; k < 3; k++) {
    const r = lp[k] / z;
    const d1 = x1 - a * MU[k][0], d2 = x2 - a * MU[k][1];
    ex1 += r * (MU[k][0] + (a * S * S * d1) / V);
    ex2 += r * (MU[k][1] + (a * S * S * d2) / V);
    ee1 += r * ((sg * d1) / V);
    ee2 += r * ((sg * d2) / V);
  }
  out[0] = ex1; out[1] = ex2; out[2] = ee1; out[3] = ee2;
}
const tmp = new Float64Array(4);
const T2 = new Float64Array(2);
const T3 = new Float64Array(2);

/** Exact flow-matching velocity E[x_data - eps | x_t = x] for the path (1 - t) eps + t x_data. */
export function velocityFlow(x1: number, x2: number, t: number, out: Float64Array | number[] = new Float64Array(2)) {
  posterior(x1, x2, t, 1 - t, tmp);
  out[0] = tmp[0] - tmp[2]; out[1] = tmp[1] - tmp[3];
  return out;
}

/** Exact score of the diffusion marginal at u: grad log p_u(x) = -E[eps | x] / sqrt(1 - abar). */
export function scoreDiff(x1: number, x2: number, u: number, out: Float64Array | number[] = new Float64Array(2)) {
  const ab = abar(u);
  posterior(x1, x2, Math.sqrt(ab), Math.sqrt(1 - ab), tmp);
  const c = -1 / Math.sqrt(1 - ab);
  out[0] = c * tmp[2]; out[1] = c * tmp[3];
  return out;
}

/** Right-hand side dx/du of the probability-flow ODE (u from 1 down to 0 carries noise to data). */
export function driftPf(x1: number, x2: number, u: number, out: Float64Array | number[] = new Float64Array(2)) {
  const sc = scoreDiff(x1, x2, u, T3) as ArrayLike<number>;
  const b = -0.5 * beta(u);
  out[0] = b * (x1 + sc[0]); out[1] = b * (x2 + sc[1]);
  return out;
}

/**
 * One Euler step of size 1/n for particle (x1, x2), from step index i (0-based) of n; writes the new position into out.
 * flow: t = i/n -> (i+1)/n. pf and ddim: u = 1 - i/n -> 1 - (i+1)/n.
 */
export function eulerStep(method: Method, x1: number, x2: number, i: number, n: number, out: Float64Array | number[]) {
  if (method === 'flow') {
    const v = velocityFlow(x1, x2, i / n, T2) as ArrayLike<number>;
    out[0] = x1 + v[0] / n; out[1] = x2 + v[1] / n;
  } else if (method === 'pf') {
    const d = driftPf(x1, x2, 1 - i / n, T2) as ArrayLike<number>;
    out[0] = x1 - d[0] / n; out[1] = x2 - d[1] / n;
  } else {
    const u = 1 - i / n, un = 1 - (i + 1) / n;
    const ab = abar(u), abn = abar(un);
    const sc = scoreDiff(x1, x2, u, T2) as ArrayLike<number>;
    // eps_hat = -sqrt(1 - abar) * score ; x0_hat = (x - sqrt(1 - abar) eps_hat) / sqrt(abar)
    const e1 = -Math.sqrt(1 - ab) * sc[0], e2 = -Math.sqrt(1 - ab) * sc[1];
    const x01 = (x1 - Math.sqrt(1 - ab) * e1) / Math.sqrt(ab), x02 = (x2 - Math.sqrt(1 - ab) * e2) / Math.sqrt(ab);
    out[0] = Math.sqrt(abn) * x01 + Math.sqrt(1 - abn) * e1;
    out[1] = Math.sqrt(abn) * x02 + Math.sqrt(1 - abn) * e2;
  }
  return out;
}

export type Run = { n: number; method: Method; xs: Float64Array[] }; // xs[j] = all particles after j steps, j = 0..n

/** Run n Euler steps from the starting points. */
export function run(method: Method, start: Float64Array, n: number): Run {
  const np = start.length / 2;
  const xs: Float64Array[] = [Float64Array.from(start)];
  const o = [0, 0];
  for (let i = 0; i < n; i++) {
    const prev = xs[i], next = new Float64Array(2 * np);
    for (let p = 0; p < np; p++) {
      eulerStep(method, prev[2 * p], prev[2 * p + 1], i, n, o);
      next[2 * p] = o[0]; next[2 * p + 1] = o[1];
    }
    xs.push(next);
  }
  return { n, method, xs };
}

// ---------- quality numbers ----------
const REF_SORTED: Float64Array[] = (() => {
  const ref = sampleData(9001, N_REF);
  const out: Float64Array[] = [];
  for (let j = 0; j < N_PROJ; j++) {
    const th = (Math.PI * j) / N_PROJ, c = Math.cos(th), s = Math.sin(th);
    const p = new Float64Array(N_REF);
    for (let i = 0; i < N_REF; i++) p[i] = ref[2 * i] * c + ref[2 * i + 1] * s;
    out.push(p.sort());
  }
  return out;
})();

/** Sliced Wasserstein-1 distance from a point set to the mixture (24 directions, a fixed 2400-point reference sample). */
export function slicedW1(x: Float64Array, refSorted: Float64Array[] = REF_SORTED): number {
  const n = x.length / 2, m = refSorted[0].length;
  let tot = 0;
  const p = new Float64Array(n);
  for (let j = 0; j < refSorted.length; j++) {
    const th = (Math.PI * j) / refSorted.length, c = Math.cos(th), s = Math.sin(th);
    for (let i = 0; i < n; i++) p[i] = x[2 * i] * c + x[2 * i + 1] * s;
    p.sort();
    let acc = 0;
    for (let i = 0; i < n; i++) acc += Math.abs(p[i] - refSorted[j][Math.floor(((i + 0.5) * m) / n)]);
    tot += acc / n;
  }
  return tot / refSorted.length;
}

/** Share of points within 3 s of a component centre (about 0.989 for real draws). */
export function onMode(x: Float64Array): number {
  const n = x.length / 2;
  let c = 0;
  for (let i = 0; i < n; i++) {
    let best = Infinity;
    for (let k = 0; k < 3; k++) best = Math.min(best, Math.hypot(x[2 * i] - MU[k][0], x[2 * i + 1] - MU[k][1]));
    if (best < ON_MODE_RADIUS) c++;
  }
  return c / n;
}

/**
 * Straightness of the exact flow (Liu et al. 2023, Eq. 3, with the integral over a unit time interval):
 * S = mean over particles of  integral_0^1 |(z_1 - z_0) - dz/dt|^2 dt, divided by the mean of |z_1 - z_0|^2.
 * 0 means every particle moves in a straight line at constant speed. Computed on a FINE-step Euler solution.
 */
export function straightness(r: Run): number {
  const np = r.xs[0].length / 2, n = r.n;
  let sNum = 0, sDen = 0;
  const last = r.xs[n], first = r.xs[0];
  for (let p = 0; p < np; p++) {
    const c1 = last[2 * p] - first[2 * p], c2 = last[2 * p + 1] - first[2 * p + 1];
    let s = 0;
    for (let j = 0; j < n; j++) {
      const v1 = (r.xs[j + 1][2 * p] - r.xs[j][2 * p]) * n, v2 = (r.xs[j + 1][2 * p + 1] - r.xs[j][2 * p + 1]) * n;
      s += ((v1 - c1) ** 2 + (v2 - c2) ** 2) / n;
    }
    sNum += s; sDen += c1 * c1 + c2 * c2;
  }
  return sNum / sDen;
}

/** Everything the widget needs for one seed: the start points, fine solutions and straightness for the three methods. */
export class Study {
  start: Float64Array;
  fine: Record<Method, Run>;
  straight: Record<Method, number>;
  constructor(public seed: number) {
    this.start = normals(mulberry32(seed * 7919 + 13), 2 * N_PTS);
    const sub = this.start.slice(0, 2 * N_FINE_PTS);
    this.fine = { pf: run('pf', sub, FINE), ddim: run('ddim', sub, FINE), flow: run('flow', sub, FINE) };
    this.straight = { pf: straightness(this.fine.pf), ddim: straightness(this.fine.ddim), flow: straightness(this.fine.flow) };
  }
  runs(n: number): Record<Method, Run> {
    return { pf: run('pf', this.start, n), ddim: run('ddim', this.start, n), flow: run('flow', this.start, n) };
  }
}
