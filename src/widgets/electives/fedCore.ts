// P11.7: federated averaging on a straight line y = w x + b, with an optional differentially private aggregation.
// Pure maths; the spec compares it with the NumPy reference (scripts/p11-7-reference.py). Data: fedData.json (synthetic).
import data from './fedData.json' with { type: 'json' };

export const K = 8;
export const ROUNDS = 30;
export const LR = 0.1; // local learning rate eta
export const DELTA = 1e-5;
export const SIZES: number[] = data.sizes;
export const X: number[] = data.x;
export const Y: number[] = data.y;
export const XT: number[] = data.xt;
export const YT: number[] = data.yt;
export const NOISE: number[][][] = data.noise;
export const SEEDS = NOISE.length;
export type Theta = [number, number]; // (w, b)
export type Mode = 'iid' | 'non';

/** indices of each phone's examples: IID = random split, non-IID = contiguous slices of x (each phone sees one region). */
export function partition(mode: Mode): number[][] {
  const order: number[] = mode === 'iid' ? data.iid : data.sorted;
  const out: number[][] = [];
  let i = 0;
  for (const n of SIZES) { out.push(order.slice(i, i + n)); i += n; }
  return out;
}

export const norm2 = (v: Theta) => Math.hypot(v[0], v[1]);

/** E full-batch gradient steps on 1/2 mean squared error over one phone's data; returns the change of the parameters. */
export function localUpdate(th: Theta, idx: number[], E: number): Theta {
  let w = th[0], b = th[1];
  const n = idx.length;
  for (let s = 0; s < E; s++) {
    let gw = 0, gb = 0;
    for (const i of idx) { const r = w * X[i] + b - Y[i]; gw += r * X[i]; gb += r; }
    w -= (LR * gw) / n; b -= (LR * gb) / n;
  }
  return [w - th[0], b - th[1]];
}

export function mse(th: Theta, xs: number[] = XT, ys: number[] = YT): number {
  let s = 0;
  for (let i = 0; i < xs.length; i++) { const r = th[0] * xs[i] + th[1] - ys[i]; s += r * r; }
  return s / xs.length;
}

/** least squares on all 160 training points: what one server holding every example would fit. */
export function central(): Theta {
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  const n = X.length;
  for (let i = 0; i < n; i++) { sx += X[i]; sy += Y[i]; sxx += X[i] * X[i]; sxy += X[i] * Y[i]; }
  const w = (n * sxy - sx * sy) / (n * sxx - sx * sx);
  return [w, (sy - w * sx) / n];
}
export const CENTRAL: Theta = central();

/** zCDP accounting (Bun and Steinke 2016): each round is rho = 1/(2 z^2); rounds add; eps = rho + 2 sqrt(rho ln(1/delta)). */
export function epsilon(z: number, rounds: number, delta = DELTA): number {
  if (rounds === 0) return 0;
  if (z <= 0) return Infinity;
  const rho = rounds / (2 * z * z);
  return rho + 2 * Math.sqrt(rho * Math.log(1 / delta));
}

export interface Dp { C: number; z: number }
export interface Run {
  theta: Theta[]; // theta[t] after t rounds (theta[0] = (0, 0))
  deltas: Theta[][]; // deltas[t][k]: update of phone k in round t+1 (before clipping)
  scale: number[][]; // scale[t][k]: clipping factor applied (1 = not clipped)
  dist: number[]; // distance from the centralised solution after t rounds
  mse: number[]; // test MSE after t rounds
}

export function run(mode: Mode, E: number, T: number, dp: Dp | null, seed = 0): Run {
  const cl = partition(mode);
  let th: Theta = [0, 0];
  const r: Run = { theta: [th], deltas: [], scale: [], dist: [], mse: [] };
  const rec = () => { r.dist.push(Math.hypot(th[0] - CENTRAL[0], th[1] - CENTRAL[1])); r.mse.push(mse(th)); };
  rec();
  for (let t = 0; t < T; t++) {
    const d = cl.map((idx) => localUpdate(th, idx, E));
    r.deltas.push(d);
    let up: Theta;
    if (dp) {
      const sc = d.map((v) => { const nv = norm2(v); return nv > dp.C ? dp.C / nv : 1; });
      r.scale.push(sc);
      const nz = NOISE[seed % SEEDS][t % ROUNDS];
      up = [0, 0];
      d.forEach((v, k) => { up[0] += sc[k] * v[0]; up[1] += sc[k] * v[1]; });
      up = [(up[0] + dp.z * dp.C * nz[0]) / K, (up[1] + dp.z * dp.C * nz[1]) / K];
    } else {
      r.scale.push(d.map(() => 1));
      const n = SIZES.reduce((a, c) => a + c, 0);
      up = [0, 0];
      d.forEach((v, k) => { up[0] += (SIZES[k] / n) * v[0]; up[1] += (SIZES[k] / n) * v[1]; });
    }
    th = [th[0] + up[0], th[1] + up[1]];
    r.theta.push(th);
    rec();
  }
  return r;
}
