// P8.1: a Gaussian generative classifier (one mean and covariance per class, maximum likelihood) and a logistic regression
// fitted to the same 120 points. Both are computed here from the data, the same way as the NumPy cells on the page.
import { CLASS0, CLASS1 } from './generativeData';
import { mulberry32 } from '../probability/dice';

export type V2 = [number, number];
export type Cov = { a: number; b: number; c: number }; // [[a, b], [b, c]]
export type Gauss = { m: V2; C: Cov; L: { l11: number; l21: number; l22: number }; det: number };

export const RANGE_X: V2 = [0, 12];
export const RANGE_Y: V2 = [-1, 11];

export function fitGauss(P: V2[]): Gauss {
  const n = P.length;
  const m: V2 = [P.reduce((s, p) => s + p[0], 0) / n, P.reduce((s, p) => s + p[1], 0) / n];
  let a = 0, b = 0, c = 0;
  for (const p of P) {
    const dx = p[0] - m[0], dy = p[1] - m[1];
    a += dx * dx; b += dx * dy; c += dy * dy;
  }
  const C = { a: a / n, b: b / n, c: c / n }; // maximum likelihood: divide by n, not n - 1
  const l11 = Math.sqrt(C.a), l21 = C.b / l11, l22 = Math.sqrt(C.c - l21 * l21);
  return { m, C, L: { l11, l21, l22 }, det: C.a * C.c - C.b * C.b };
}

/** squared Mahalanobis distance */
export function maha2(g: Gauss, x: number, y: number): number {
  const dx = x - g.m[0], dy = y - g.m[1];
  return (g.C.c * dx * dx - 2 * g.C.b * dx * dy + g.C.a * dy * dy) / g.det;
}

export function logpdf(g: Gauss, x: number, y: number): number {
  return -0.5 * (maha2(g, x, y) + Math.log(g.det) + 2 * Math.log(2 * Math.PI));
}

export const G0 = fitGauss(CLASS0);
export const G1 = fitGauss(CLASS1);
export const PRIOR1 = CLASS1.length / (CLASS0.length + CLASS1.length);

const logaddexp = (a: number, b: number) => (a > b ? a + Math.log1p(Math.exp(b - a)) : b + Math.log1p(Math.exp(a - b)));
const sigmoid = (z: number) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));

/** Bayes' rule: p(class 1 | x) from the two class densities and the priors */
export function genPost1(x: number, y: number): number {
  const a = logpdf(G0, x, y) + Math.log(1 - PRIOR1), b = logpdf(G1, x, y) + Math.log(PRIOR1);
  return sigmoid(b - a);
}
/** log of the marginal density p(x) = p(0) p(x|0) + p(1) p(x|1) */
export function logMarginal(x: number, y: number): number {
  return logaddexp(logpdf(G0, x, y) + Math.log(1 - PRIOR1), logpdf(G1, x, y) + Math.log(PRIOR1));
}
/** log-odds of class 1 under the generative model (used for the boundary) */
export function genLogOdds(x: number, y: number): number {
  return logpdf(G1, x, y) + Math.log(PRIOR1) - logpdf(G0, x, y) - Math.log(1 - PRIOR1);
}

// ---- logistic regression: 300 full-batch gradient steps (eta 0.5) on standardised features, as in the NumPy cell
const ALL: V2[] = [...CLASS0, ...CLASS1];
const Y: number[] = [...CLASS0.map(() => 0), ...CLASS1.map(() => 1)];
export type LR = { w1: number; w2: number; b: number };
export function trainLR(steps = 300, eta = 0.5): LR {
  const n = ALL.length;
  const mu = [0, 1].map((k) => ALL.reduce((s, p) => s + p[k], 0) / n);
  const sd = [0, 1].map((k) => Math.sqrt(ALL.reduce((s, p) => s + (p[k] - mu[k]) ** 2, 0) / n));
  const Z = ALL.map((p) => [(p[0] - mu[0]) / sd[0], (p[1] - mu[1]) / sd[1]]);
  let w1 = 0, w2 = 0, b = 0;
  for (let t = 0; t < steps; t++) {
    let g1 = 0, g2 = 0, gb = 0;
    for (let i = 0; i < n; i++) {
      const e = sigmoid(Z[i][0] * w1 + Z[i][1] * w2 + b) - Y[i];
      g1 += Z[i][0] * e; g2 += Z[i][1] * e; gb += e;
    }
    w1 -= (eta * g1) / n; w2 -= (eta * g2) / n; b -= (eta * gb) / n;
  }
  const r1 = w1 / sd[0], r2 = w2 / sd[1];
  return { w1: r1, w2: r2, b: b - (w1 * mu[0]) / sd[0] - (w2 * mu[1]) / sd[1] };
}
export const LRFIT = trainLR();
export const lrPost1 = (x: number, y: number) => sigmoid(LRFIT.w1 * x + LRFIT.w2 * y + LRFIT.b);

export function accuracy(post1: (x: number, y: number) => number): number {
  let ok = 0;
  ALL.forEach((p, i) => { if ((post1(p[0], p[1]) > 0.5 ? 1 : 0) === Y[i]) ok++; });
  return ok / ALL.length;
}

/** Draw `n` points from the generative model: pick the class with its prior, then a Gaussian point (Cholesky factor). */
export function sampleModel(n: number, seed: number): { x: number; y: number; c: 0 | 1 }[] {
  const rnd = mulberry32(seed);
  const normal = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const out: { x: number; y: number; c: 0 | 1 }[] = [];
  for (let i = 0; i < n; i++) {
    const c: 0 | 1 = rnd() < PRIOR1 ? 1 : 0;
    const g = c ? G1 : G0;
    const z1 = normal(), z2 = normal();
    out.push({ c, x: g.m[0] + g.L.l11 * z1, y: g.m[1] + g.L.l21 * z1 + g.L.l22 * z2 });
  }
  return out;
}

/** Points of the contour of equal density at `k` standard deviations (Mahalanobis radius k). */
export function ellipse(g: Gauss, k: number, steps = 72): V2[] {
  const pts: V2[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (2 * Math.PI * i) / steps, z1 = k * Math.cos(t), z2 = k * Math.sin(t);
    pts.push([g.m[0] + g.L.l11 * z1, g.m[1] + g.L.l21 * z1 + g.L.l22 * z2]);
  }
  return pts;
}

/** Zero contour of f over the plot range by marching squares: returns line segments in data coordinates. */
export function zeroContour(f: (x: number, y: number) => number, n = 60): [number, number, number, number][] {
  const [x0, x1] = RANGE_X, [y0, y1] = RANGE_Y;
  const gx = (i: number) => x0 + ((x1 - x0) * i) / n, gy = (j: number) => y0 + ((y1 - y0) * j) / n;
  const v: number[][] = [];
  for (let j = 0; j <= n; j++) { v.push([]); for (let i = 0; i <= n; i++) v[j].push(f(gx(i), gy(j))); }
  const segs: [number, number, number, number][] = [];
  const cross = (xa: number, ya: number, va: number, xb: number, yb: number, vb: number): V2 => {
    const t = va / (va - vb);
    return [xa + t * (xb - xa), ya + t * (yb - ya)];
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const c = [[gx(i), gy(j), v[j][i]], [gx(i + 1), gy(j), v[j][i + 1]], [gx(i + 1), gy(j + 1), v[j + 1][i + 1]], [gx(i), gy(j + 1), v[j + 1][i]]];
    const pts: V2[] = [];
    for (let e = 0; e < 4; e++) {
      const a = c[e], b = c[(e + 1) % 4];
      if ((a[2] > 0) !== (b[2] > 0)) pts.push(cross(a[0], a[1], a[2], b[0], b[1], b[2]));
    }
    if (pts.length === 2) segs.push([pts[0][0], pts[0][1], pts[1][0], pts[1][1]]);
    else if (pts.length === 4) { segs.push([pts[0][0], pts[0][1], pts[1][0], pts[1][1]]); segs.push([pts[2][0], pts[2][1], pts[3][0], pts[3][1]]); }
  }
  return segs;
}

export const POINTS = { c0: CLASS0, c1: CLASS1 };
