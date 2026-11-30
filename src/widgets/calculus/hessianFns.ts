// P1.C8: functions of two inputs with their exact gradient and Hessian, for the "quadratic model of a surface" widget.
import { lossP02, lossW, lossB } from './surfaces';
import { makeGrid, type Grid } from './gradientFns';

export type HMap = {
  key: string;
  name: string;                       // button label
  label: string;                      // f(x, y) = ...
  vx: string;
  vy: string;
  vf: string;
  f: (x: number, y: number) => number;
  grad: (x: number, y: number) => [number, number];
  /** the Hessian as [f_xx, f_xy, f_yy] (the matrix is symmetric) */
  hess: (x: number, y: number) => [number, number, number];
  hessText: string;
  xr: [number, number];
  yr: [number, number];
  levels: number[];
  levelsText: string;
  x0: number;
  y0: number;
  quadratic: boolean;                 // is the Hessian the same everywhere (so the quadratic model is exact)?
  flat?: [number, number];            // a point where the gradient is zero
  flatKind?: string;
  zeroNote?: string;                  // what to say at a flat point where an eigenvalue is 0
};

const range = (a: number, b: number, s: number) => {
  const out: number[] = [];
  for (let v = a; v <= b + 1e-9; v += s) out.push(+v.toFixed(6));
  return out;
};

export const HMAPS: HMap[] = [
  {
    key: 'bowl', name: 'round bowl', label: 'f(x, y) = x² + y²', vx: 'x', vy: 'y', vf: 'f',
    f: (x, y) => x * x + y * y, grad: (x, y) => [2 * x, 2 * y], hess: () => [2, 0, 2], hessText: 'H = [[2, 0], [0, 2]] everywhere',
    xr: [-3, 3], yr: [-3, 3], levels: range(1, 9, 1), levelsText: 'f = 1, 2, …, 9', x0: 1.5, y0: 1,
    quadratic: true, flat: [0, 0], flatKind: 'the bottom of the bowl',
  },
  {
    key: 'hill', name: 'hill', label: 'f(x, y) = −x² − y²', vx: 'x', vy: 'y', vf: 'f',
    f: (x, y) => -x * x - y * y, grad: (x, y) => [-2 * x, -2 * y], hess: () => [-2, 0, -2], hessText: 'H = [[−2, 0], [0, −2]] everywhere',
    xr: [-3, 3], yr: [-3, 3], levels: range(-9, -1, 1), levelsText: 'f = −9, −8, …, −1', x0: 1.5, y0: 1,
    quadratic: true, flat: [0, 0], flatKind: 'the top of the hill',
  },
  {
    key: 'saddle', name: 'saddle', label: 'f(x, y) = x² − y²', vx: 'x', vy: 'y', vf: 'f',
    f: (x, y) => x * x - y * y, grad: (x, y) => [2 * x, -2 * y], hess: () => [2, 0, -2], hessText: 'H = [[2, 0], [0, −2]] everywhere',
    xr: [-3, 3], yr: [-3, 3], levels: range(-8, 8, 2), levelsText: 'f = −8, −6, …, 8', x0: 1, y0: 1,
    quadratic: true, flat: [0, 0], flatKind: 'the saddle point',
  },
  {
    key: 'stretched', name: 'stretched bowl', label: 'f(x, y) = x² + 10y²', vx: 'x', vy: 'y', vf: 'f',
    f: (x, y) => x * x + 10 * y * y, grad: (x, y) => [2 * x, 20 * y], hess: () => [2, 0, 20], hessText: 'H = [[2, 0], [0, 20]] everywhere',
    xr: [-3.5, 3.5], yr: [-2, 2], levels: range(4, 40, 4), levelsText: 'f = 4, 8, …, 40', x0: 1, y0: 1,
    quadratic: true, flat: [0, 0], flatKind: 'the bottom of the bowl',
  },
  {
    key: 'loss', name: 'loss ℒ(w, b)', label: 'ℒ(w, b) = mean squared error of ŷ = w·x + b (P0.2)', vx: 'w', vy: 'b', vf: 'ℒ',
    f: lossP02, grad: (w, b) => [lossW(w, b), lossB(w, b)], hess: () => [28 / 3, 4, 2], hessText: 'H = (2/3)·[[14, 6], [6, 3]] everywhere',
    xr: [0, 4], yr: [-2, 2], levels: range(2, 38, 4), levelsText: 'ℒ = 2, 6, …, 38', x0: 1, y0: 0,
    quadratic: true, flat: [2.5, -1], flatKind: 'the best line of P0.2',
  },
  {
    key: 'quartic', name: 'x⁴ + y²', label: 'f(x, y) = x⁴ + y²', vx: 'x', vy: 'y', vf: 'f',
    f: (x, y) => x ** 4 + y * y, grad: (x, y) => [4 * x ** 3, 2 * y], hess: (x) => [12 * x * x, 0, 2], hessText: 'H = [[12x², 0], [0, 2]]',
    xr: [-2, 2], yr: [-2, 2], levels: [0.5, 1, 2, 3, 4, 6, 8, 12, 16], levelsText: 'f = 0.5, 1, 2, 3, 4, 6, 8, 12, 16', x0: 1, y0: 0.5,
    quadratic: false, flat: [0, 0], flatKind: 'the bottom',
    zeroNote: 'The Hessian alone cannot decide here, because one eigenvalue is 0 (it rules out a maximum, since the other eigenvalue is positive). Higher-order terms decide: x⁴ ≥ 0 and y² ≥ 0, so this point is in fact a minimum.',
  },
  {
    key: 'valley', name: 'curved valley', label: 'f(x, y) = (1 − x)² + 5(y − x²)²', vx: 'x', vy: 'y', vf: 'f',
    f: (x, y) => (1 - x) ** 2 + 5 * (y - x * x) ** 2,
    grad: (x, y) => [20 * x * (x * x - y) + 2 * x - 2, 10 * (y - x * x)],
    hess: (x, y) => [60 * x * x - 20 * y + 2, -20 * x, 10], hessText: 'H = [[60x² − 20y + 2, −20x], [−20x, 10]]',
    xr: [-1.5, 2], yr: [-1, 3], levels: [0.5, 1, 2, 4, 8, 16, 32, 64], levelsText: 'f = 0.5, 1, 2, 4, 8, 16, 32, 64', x0: -1, y0: 1,
    quadratic: false, flat: [1, 1], flatKind: 'the bottom of the curved valley',
  },
];

/** Eigenvalues (l1 >= l2) and perpendicular unit eigenvectors of the symmetric matrix [[a, b], [b, c]]. */
export function eig2(a: number, b: number, c: number) {
  const m = (a + c) / 2;
  const d = Math.hypot((a - c) / 2, b);
  const th = d < 1e-12 ? 0 : 0.5 * Math.atan2(2 * b, a - c);
  return {
    l1: m + d, l2: m - d,
    v1: [Math.cos(th), Math.sin(th)] as [number, number],
    v2: [-Math.sin(th), Math.cos(th)] as [number, number],
    round: d < 1e-9 * Math.max(1, Math.abs(m)),   // equal eigenvalues: every direction is a principal direction
  };
}

export type Curv = 'bowl' | 'hill' | 'saddle' | 'zero';
/** The kind of curvature from the signs of the eigenvalues ('zero' when one of them is 0). */
export function curvKind(l1: number, l2: number): Curv {
  const tol = 1e-9 * Math.max(1, Math.abs(l1), Math.abs(l2));
  if (l2 > tol) return 'bowl';
  if (l1 < -tol) return 'hill';
  if (l1 > tol && l2 < -tol) return 'saddle';
  return 'zero';
}

/** The curvature u'Hu along the unit vector u. */
export const curvAlong = (h: [number, number, number], ux: number, uy: number) => h[0] * ux * ux + 2 * h[1] * ux * uy + h[2] * uy * uy;

/** The quadratic model of f around (px, py): f + grad . d + (1/2) d' H d. */
export function model(m: HMap, px: number, py: number): (x: number, y: number) => number {
  const f0 = m.f(px, py);
  const gr = m.grad(px, py);
  const h = m.hess(px, py);
  return (x, y) => {
    const dx = x - px, dy = y - py;
    return f0 + gr[0] * dx + gr[1] * dy + 0.5 * (h[0] * dx * dx + 2 * h[1] * dx * dy + h[2] * dy * dy);
  };
}

const gridCache = new Map<string, Grid>();
export function hgridFor(m: HMap): Grid {
  let gr = gridCache.get(m.key);
  if (!gr) { gr = makeGrid(m.f, m.xr, m.yr); gridCache.set(m.key, gr); }
  return gr;
}

/** Central-difference Hessian (used by the tests and the code cell, not by the widget). */
export function numHess(f: (x: number, y: number) => number, x: number, y: number, h = 1e-3): [number, number, number] {
  const f0 = f(x, y);
  return [
    (f(x + h, y) - 2 * f0 + f(x - h, y)) / (h * h),
    (f(x + h, y + h) - f(x + h, y - h) - f(x - h, y + h) + f(x - h, y - h)) / (4 * h * h),
    (f(x, y + h) - 2 * f0 + f(x, y - h)) / (h * h),
  ];
}
