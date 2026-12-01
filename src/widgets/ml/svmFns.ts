// P3.B6: the maths behind the support vector machine widget.
// A linear soft-margin SVM  min 1/2 |w|^2 + C sum(xi)  s.t.  y_i (w.x_i + b) >= 1 - xi_i,  xi_i >= 0,
// solved exactly (to a tolerance of 1e-9) in its dual form by sequential minimal optimization (SMO):
// repeatedly pick the pair of multipliers that violates the optimality conditions most, solve that 2-variable problem exactly.
export type SvmPt = { x: number; y: number; c: 1 | -1 };

export type SvmFit = {
  ok: boolean;          // false when only one class is present
  w: [number, number];
  b: number;
  alpha: number[];      // dual multipliers, 0 <= alpha <= C
  margin: number;       // 2 / |w|, 0 if w = 0
  f: number[];          // w.x + b for each point
  xi: number[];         // slack max(0, 1 - y f)
  sv: boolean[];        // alpha > 0 (support vectors)
  objective: number;    // 1/2 |w|^2 + C sum xi
  separable: boolean;   // every point has y f >= 1 - 1e-6 (only meaningful for a large C)
  iterations: number;
};

export const HARD_C = 1e6; // "hard margin" = a huge C

const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1];

export function fitSvm(pts: SvmPt[], C: number, tol = 1e-9, maxIter = 50000): SvmFit {
  const n = pts.length;
  const empty: SvmFit = { ok: false, w: [0, 0], b: 0, alpha: new Array(n).fill(0), margin: 0, f: new Array(n).fill(0), xi: new Array(n).fill(0), sv: new Array(n).fill(false), objective: 0, separable: false, iterations: 0 };
  const hasPos = pts.some((p) => p.c === 1), hasNeg = pts.some((p) => p.c === -1);
  if (n < 2 || !hasPos || !hasNeg) return empty;
  const X = pts.map((p) => [p.x, p.y]);
  const y = pts.map((p) => p.c);
  const Q: number[][] = X.map((a, i) => X.map((b, j) => y[i] * y[j] * dot(a, b)));
  const alpha = new Array(n).fill(0);
  const G = new Array(n).fill(-1);
  let it = 0;
  for (; it < maxIter; it++) {
    // maximal violating pair (first-order working-set selection)
    let i = -1, j = -1, gmax = -Infinity, gmin = Infinity;
    for (let t = 0; t < n; t++) {
      const v = -y[t] * G[t];
      const up = (y[t] === 1 && alpha[t] < C) || (y[t] === -1 && alpha[t] > 0);
      const low = (y[t] === 1 && alpha[t] > 0) || (y[t] === -1 && alpha[t] < C);
      if (up && v > gmax) { gmax = v; i = t; }
      if (low && v < gmin) { gmin = v; j = t; }
    }
    if (i < 0 || j < 0 || gmax - gmin < tol) break;
    const oi = alpha[i], oj = alpha[j];
    if (y[i] !== y[j]) {
      let quad = Q[i][i] + Q[j][j] + 2 * Q[i][j];
      if (quad <= 0) quad = 1e-12;
      const delta = (-G[i] - G[j]) / quad;
      const diff = alpha[i] - alpha[j];
      alpha[i] += delta; alpha[j] += delta;
      if (diff > 0) { if (alpha[j] < 0) { alpha[j] = 0; alpha[i] = diff; } }
      else if (alpha[i] < 0) { alpha[i] = 0; alpha[j] = -diff; }
      if (diff > 0) { if (alpha[i] > C) { alpha[i] = C; alpha[j] = C - diff; } }
      else if (alpha[j] > C) { alpha[j] = C; alpha[i] = C + diff; }
    } else {
      let quad = Q[i][i] + Q[j][j] - 2 * Q[i][j];
      if (quad <= 0) quad = 1e-12;
      const delta = (G[i] - G[j]) / quad;
      const sum = alpha[i] + alpha[j];
      alpha[i] -= delta; alpha[j] += delta;
      if (sum > C) { if (alpha[i] > C) { alpha[i] = C; alpha[j] = sum - C; } }
      else if (alpha[j] < 0) { alpha[j] = 0; alpha[i] = sum; }
      if (sum > C) { if (alpha[j] > C) { alpha[j] = C; alpha[i] = sum - C; } }
      else if (alpha[i] < 0) { alpha[i] = 0; alpha[j] = sum; }
    }
    const di = alpha[i] - oi, dj = alpha[j] - oj;
    for (let t = 0; t < n; t++) G[t] += Q[t][i] * di + Q[t][j] * dj;
  }
  // weights from the multipliers: w = sum alpha_i y_i x_i
  const w: [number, number] = [0, 0];
  for (let t = 0; t < n; t++) { w[0] += alpha[t] * y[t] * X[t][0]; w[1] += alpha[t] * y[t] * X[t][1]; }
  // bias: average over the free support vectors (0 < alpha < C), else the middle of the allowed interval
  const eps = 1e-8 * Math.max(1, Math.min(C, 1));
  let sumB = 0, cnt = 0;
  for (let t = 0; t < n; t++) if (alpha[t] > eps && alpha[t] < C - eps) { sumB += -y[t] * G[t]; cnt++; }
  let b: number;
  if (cnt > 0) b = sumB / cnt;
  else {
    let lo = -Infinity, hi = Infinity;
    for (let t = 0; t < n; t++) {
      const wx = dot(w, X[t]);
      const atZero = alpha[t] <= eps;
      if (y[t] === 1) { if (atZero) lo = Math.max(lo, 1 - wx); else hi = Math.min(hi, 1 - wx); }
      else { if (atZero) hi = Math.min(hi, -1 - wx); else lo = Math.max(lo, -1 - wx); }
    }
    b = Number.isFinite(lo) && Number.isFinite(hi) ? (lo + hi) / 2 : Number.isFinite(lo) ? lo : Number.isFinite(hi) ? hi : 0;
  }
  const f = X.map((a) => dot(w, a) + b);
  const xi = f.map((v, t) => Math.max(0, 1 - y[t] * v));
  const wn = Math.hypot(w[0], w[1]);
  const objective = 0.5 * wn * wn + C * xi.reduce((s, v) => s + v, 0);
  const sv = alpha.map((a) => a > eps);
  return { ok: true, w, b, alpha, margin: wn > 1e-12 ? 2 / wn : 0, f, xi, sv, objective, separable: xi.every((v) => v < 1e-5), iterations: it };
}

/** Hinge loss max(0, 1 - y f). */
export const hinge = (yf: number) => Math.max(0, 1 - yf);
/** Logistic loss ln(1 + exp(-y f)) (natural log), computed stably. */
export const logistic = (yf: number) => (yf > 0 ? Math.log1p(Math.exp(-yf)) : -yf + Math.log1p(Math.exp(yf)));

/** The preset point sets. Coordinates are on a 0.25 grid so keyboard moves and drags can reproduce them. */
const P = (x: number, y: number, c: 1 | -1): SvmPt => ({ x, y, c });
export const PRESETS: Record<string, { label: string; pts: SvmPt[] }> = {
  worked: {
    label: 'Separable (worked example)',
    pts: [P(0, 0, -1), P(1, 3, -1), P(2, 1, -1), P(4, 0, 1), P(4, 4, 1), P(5, 2, 1)],
  },
  oned: {
    label: 'P1.F7 points',
    pts: [P(0, 2.5, -1), P(2, 2.5, 1), P(5, 2.5, 1)],
  },
  stray: {
    label: 'One stray point',
    pts: [P(0, 0, -1), P(1, 3, -1), P(2, 1, -1), P(4, 0, 1), P(4, 4, 1), P(5, 2, 1), P(3.5, 2, -1)],
  },
  overlap: {
    label: 'Overlapping',
    pts: [P(0, 0, -1), P(1, 3, -1), P(2, 1, -1), P(4, 0, 1), P(4, 4, 1), P(5, 2, 1), P(3.5, 3, -1), P(2.5, 1.5, 1)],
  },
};

/** The street {p : -1 <= w.p + b <= 1} clipped to the rectangle [x0,x1] x [y0,y1], as polygon corners (Sutherland-Hodgman, so it never twists). */
export function streetPolygon(w: [number, number], b: number, x0: number, x1: number, y0: number, y1: number): [number, number][] {
  let poly: [number, number][] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  // keep side g(p) >= 0 for g = s*(w.p + b) + 1, with s = +1 (above the lower edge) and s = -1 (below the upper edge)
  for (const s of [1, -1]) {
    const g = (p: [number, number]) => s * (w[0] * p[0] + w[1] * p[1] + b) + 1;
    const out: [number, number][] = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], c = poly[(i + 1) % poly.length];
      const ga = g(a), gc = g(c);
      if (ga >= 0) out.push(a);
      if ((ga >= 0) !== (gc >= 0)) { const t = ga / (ga - gc); out.push([a[0] + t * (c[0] - a[0]), a[1] + t * (c[1] - a[1])]); }
    }
    poly = out;
    if (poly.length === 0) break;
  }
  return poly;
}
