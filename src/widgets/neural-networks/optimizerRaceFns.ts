// P4.13: the optimizer race. Seven optimizers start from the same point on a made-up 2-D loss surface.
// Update rules are the PyTorch forms (torch.optim.SGD with momentum and nesterov, Adagrad, RMSprop, Adam, AdamW).
// tests/data/P4.13-reference.py is the NumPy reference these functions are tested against.
import { mulberry32 } from '../probability/dice';

export type Vec = [number, number];
export type OptKey = 'sgd' | 'momentum' | 'nesterov' | 'adagrad' | 'rmsprop' | 'adam' | 'adamw';
export type SurfaceKey = 'ravine' | 'banana' | 'saddle' | 'plateau';

export const ORDER: OptKey[] = ['sgd', 'momentum', 'nesterov', 'adagrad', 'rmsprop', 'adam', 'adamw'];
export const NAMES: Record<OptKey, string> = {
  sgd: 'SGD', momentum: 'Momentum', nesterov: 'Nesterov', adagrad: 'AdaGrad', rmsprop: 'RMSProp', adam: 'Adam', adamw: 'AdamW',
};
// Fixed constants (the lesson's hyperparameters). RHO = 0.9 as in P1.F5 (PyTorch's own default for RMSprop is 0.99).
export const BETA = 0.9, RHO = 0.9, B1 = 0.9, B2 = 0.999;
export const EPS_ADAGRAD = 1e-10, EPS_RMS = 1e-8, EPS_ADAM = 1e-8;
export const WD_DEFAULT = 0.05;
export const SEED = 13;
export const NEAR = 0.05;           // "close enough": the loss is within NEAR of the lowest possible value
export const LEFT_MAP = 1e6;        // a trail stops when a coordinate passes this size

export type Surface = {
  key: SurfaceKey;
  label: string;
  f: (p: Vec) => number;
  g: (p: Vec) => Vec;
  start: Vec;
  xr: [number, number];
  yr: [number, number];
  steps: number;
  sigma: number;                     // size of the gradient noise when the noise switch is on
  fmin: number;                      // the lowest value of the loss
  minima: Vec[];                     // where the lowest value is reached
  levels: number[];                  // contour levels drawn
  lr: Record<OptKey, number>;
  blurb: string;
};

const sig = (z: number) => 1 / (1 + Math.exp(-z));

export const SURFACES: Record<SurfaceKey, Surface> = {
  ravine: {
    key: 'ravine', label: 'Ravine',
    f: (p) => p[0] * p[0] + 100 * p[1] * p[1],
    g: (p) => [2 * p[0], 200 * p[1]],
    start: [-3.5, 1], xr: [-4, 4], yr: [-3, 3], steps: 120, sigma: 6, fmin: 0, minima: [[0, 0]],
    levels: [1, 4, 9, 16, 25, 36, 49],
    lr: { sgd: 0.0095, momentum: 0.0095, nesterov: 0.005, adagrad: 1, rmsprop: 0.1, adam: 0.1, adamw: 0.1 },
    blurb: 'The bowl of P1.F5 with κ = 100: loss x² + 100y², a long narrow valley.',
  },
  banana: {
    key: 'banana', label: 'Banana',
    f: (p) => (1 - p[0]) ** 2 + 10 * (p[1] - p[0] * p[0]) ** 2,
    g: (p) => [-2 * (1 - p[0]) - 40 * p[0] * (p[1] - p[0] * p[0]), 20 * (p[1] - p[0] * p[0])],
    start: [-1.2, 1], xr: [-2, 2], yr: [-0.5, 2.5], steps: 250, sigma: 2, fmin: 0, minima: [[1, 1]],
    levels: [0.5, 1, 2, 4, 8, 16, 32],
    lr: { sgd: 0.01, momentum: 0.003, nesterov: 0.003, adagrad: 0.5, rmsprop: 0.03, adam: 0.1, adamw: 0.1 },
    blurb: 'A curved valley (a stretched Rosenbrock function): loss (1 − x)² + 10(y − x²)², lowest at (1, 1).',
  },
  saddle: {
    key: 'saddle', label: 'Saddle',
    f: (p) => 0.5 * p[0] * p[0] + 0.25 * p[1] ** 4 - 0.5 * p[1] * p[1],
    g: (p) => [p[0], p[1] ** 3 - p[1]],
    start: [-1.5, 0.01], xr: [-2, 2], yr: [-1.5, 1.5], steps: 80, sigma: 0.3, fmin: -0.25, minima: [[0, 1], [0, -1]],
    levels: [-0.2, -0.1, 0, 0.2, 0.5, 1, 1.5],
    lr: { sgd: 0.1, momentum: 0.05, nesterov: 0.05, adagrad: 0.3, rmsprop: 0.05, adam: 0.05, adamw: 0.05 },
    blurb: 'A saddle at the origin with two lowest points at (0, 1) and (0, −1): loss x²/2 + y⁴/4 − y²/2. The start sits almost on the saddle’s flat ridge.',
  },
  plateau: {
    key: 'plateau', label: 'Plateau',
    f: (p) => 3 * sig(3 * (p[0] - 1)) + 0.003 * (p[0] + 2) ** 2 + 0.5 * p[1] * p[1],
    g: (p) => {
      const s = sig(3 * (p[0] - 1));
      return [9 * s * (1 - s) + 0.006 * (p[0] + 2), p[1]];
    },
    start: [3.5, 1], xr: [-4.5, 4.5], yr: [-3.4, 3.4], steps: 150, sigma: 0.3, fmin: 0.000301, minima: [[-2.1266, 0]],
    levels: [0.05, 0.3, 0.6, 1.5, 2.4, 2.9],
    lr: { sgd: 0.3, momentum: 0.05, nesterov: 0.05, adagrad: 0.5, rmsprop: 0.05, adam: 0.05, adamw: 0.05 },
    blurb: 'A high flat plateau on the right, a steep cliff near x = 1, and a low flat plateau on the left. The gradient is almost zero on both plateaus.',
  },
};
export const SURFACE_ORDER: SurfaceKey[] = ['ravine', 'banana', 'saddle', 'plateau'];

/** The gradient noise for each step: the same numbers for every optimizer (seeded, Box-Muller). */
export function noiseFor(steps: number, sigma: number, seed = SEED): Vec[] {
  const r = mulberry32(seed);
  const out: Vec[] = [];
  for (let t = 0; t < steps; t++) {
    const u1 = Math.max(r(), 1e-12);
    const u2 = r();
    const rad = Math.sqrt(-2 * Math.log(u1));
    out.push([sigma * rad * Math.cos(2 * Math.PI * u2), sigma * rad * Math.sin(2 * Math.PI * u2)]);
  }
  return out;
}

export type Trail = {
  path: Vec[];            // positions after 0, 1, 2, ... steps; stops early if the trail leaves the map
  loss: number[];         // true loss (without noise) at each position
  left: boolean;          // true if it stopped because a coordinate passed LEFT_MAP or became non-finite
  leftAt: number;         // number of steps taken when it stopped (0 if it did not)
  near: number | null;    // first step at which the loss was within NEAR of the lowest value
};

export function runOptimizer(S: Surface, name: OptKey, lr: number, noise: Vec[] | null, wd = WD_DEFAULT): Trail {
  const steps = S.steps;
  let p: Vec = [S.start[0], S.start[1]];
  let v: Vec = [0, 0], s: Vec = [0, 0], m: Vec = [0, 0], G: Vec = [0, 0];
  const path: Vec[] = [p];
  const loss: number[] = [S.f(p)];
  let left = false;
  for (let t = 1; t <= steps; t++) {
    const g0 = S.g(p);
    const z = noise ? noise[t - 1] : [0, 0];
    const g: Vec = [g0[0] + z[0], g0[1] + z[1]];
    const q: Vec = [p[0], p[1]];
    for (let i = 0; i < 2; i++) {
      const gi = g[i];
      if (name === 'sgd') {
        q[i] = p[i] - lr * gi;
      } else if (name === 'momentum') {
        v[i] = BETA * v[i] + gi;
        q[i] = p[i] - lr * v[i];
      } else if (name === 'nesterov') {
        v[i] = BETA * v[i] + gi;
        q[i] = p[i] - lr * (gi + BETA * v[i]);
      } else if (name === 'adagrad') {
        G[i] = G[i] + gi * gi;
        q[i] = p[i] - (lr * gi) / (Math.sqrt(G[i]) + EPS_ADAGRAD);
      } else if (name === 'rmsprop') {
        s[i] = RHO * s[i] + (1 - RHO) * gi * gi;
        q[i] = p[i] - (lr * gi) / (Math.sqrt(s[i]) + EPS_RMS);
      } else {
        const base = name === 'adamw' ? p[i] * (1 - lr * wd) : p[i];
        m[i] = B1 * m[i] + (1 - B1) * gi;
        s[i] = B2 * s[i] + (1 - B2) * gi * gi;
        const mh = m[i] / (1 - B1 ** t);
        const sh = s[i] / (1 - B2 ** t);
        q[i] = base - (lr * mh) / (Math.sqrt(sh) + EPS_ADAM);
      }
    }
    if (!Number.isFinite(q[0]) || !Number.isFinite(q[1]) || Math.max(Math.abs(q[0]), Math.abs(q[1])) > LEFT_MAP) { left = true; break; }
    p = q;
    path.push(p);
    loss.push(S.f(p));
  }
  let near: number | null = null;
  for (let i = 0; i < loss.length; i++) if (loss[i] - S.fmin <= NEAR) { near = i; break; }
  return { path, loss, left, leftAt: left ? path.length : 0, near };
}

export function runAll(S: Surface, lr: Record<OptKey, number>, noiseOn: boolean, wd = WD_DEFAULT): Record<OptKey, Trail> {
  const noise = noiseOn ? noiseFor(S.steps, S.sigma) : null;
  const out = {} as Record<OptKey, Trail>;
  for (const k of ORDER) out[k] = runOptimizer(S, k, lr[k], noise, wd);
  return out;
}

/** Contour segments by marching squares on a grid, one flat list of [x1, y1, x2, y2] per level. */
export function contours(S: Surface, n = 56): { level: number; segs: number[][] }[] {
  const [x0, x1] = S.xr, [y0, y1] = S.yr;
  const val: number[][] = [];
  for (let j = 0; j <= n; j++) {
    const row: number[] = [];
    for (let i = 0; i <= n; i++) row.push(S.f([x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * j) / n]));
    val.push(row);
  }
  const res: { level: number; segs: number[][] }[] = [];
  for (const level of S.levels) {
    const segs: number[][] = [];
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const a = val[j][i], b = val[j][i + 1], c = val[j + 1][i + 1], d = val[j + 1][i];
        const px = (ii: number) => x0 + ((x1 - x0) * ii) / n;
        const py = (jj: number) => y0 + ((y1 - y0) * jj) / n;
        const pts: [number, number][] = [];
        const edge = (va: number, vb: number, xa: number, ya: number, xb: number, yb: number) => {
          if ((va - level) * (vb - level) < 0) {
            const u = (level - va) / (vb - va);
            pts.push([xa + u * (xb - xa), ya + u * (yb - ya)]);
          }
        };
        edge(a, b, px(i), py(j), px(i + 1), py(j));
        edge(b, c, px(i + 1), py(j), px(i + 1), py(j + 1));
        edge(d, c, px(i), py(j + 1), px(i + 1), py(j + 1));
        edge(a, d, px(i), py(j), px(i), py(j + 1));
        if (pts.length === 2) segs.push([pts[0][0], pts[0][1], pts[1][0], pts[1][1]]);
        else if (pts.length === 4) { segs.push([pts[0][0], pts[0][1], pts[1][0], pts[1][1]]); segs.push([pts[2][0], pts[2][1], pts[3][0], pts[3][1]]); }
      }
    }
    res.push({ level, segs });
  }
  return res;
}
