// P3.A7: the numbers behind the logistic regression widget. Pure functions, no DOM, so the tests can import them.

export type Pt = { x: number; y: number; c: 0 | 1 };
export type Params = { w1: number; w2: number; b: number };

export const RANGE = 3.2; // the plot shows -RANGE..RANGE on both axes
export const MAX_POINTS = 40;

function toPts(rows: number[][]): Pt[] {
  return rows.map(([x, y, c]) => ({ x, y, c: c as 0 | 1 }));
}

/** Made-up 2-D data sets (nothing here comes from real measurements). */
export const PRESETS: { key: string; name: string; note: string; pts: Pt[] }[] = [
  {
    key: 'ov',
    name: 'Overlapping',
    note: 'Two clouds that overlap a little: no line is perfect, so the best line still makes a few mistakes.',
    pts: toPts([[1.3, -2.9, 0], [-0.3, -1.1, 0], [-1.2, -0.7, 0], [-2.7, -0.7, 0], [-1.6, 2.8, 0], [-0.5, -0.9, 0], [-1, -1.2, 0], [-1.8, -0.9, 0], [-0.2, -0.7, 0], [0.3, -0.7, 0], [-0.7, 1, 0], [-0.2, -1, 0],
      [0.5, 1, 1], [2.6, 0.2, 1], [0.5, 1.5, 1], [-0.2, 0.2, 1], [1.6, 1.1, 1], [0.8, 1.2, 1], [-2.1, 1.5, 1], [-0.3, -1.2, 1], [1, 1.2, 1], [0.3, -0.6, 1], [0.7, 0.4, 1], [2.1, 1.2, 1]]),
  },
  {
    key: 'sep',
    name: 'Separable',
    note: 'One straight line puts every blue circle on one side and every pink square on the other.',
    pts: toPts([[-1.4, -0.8, 0], [-1.5, -1.3, 0], [-1.6, -1.3, 0], [-1.4, -0.3, 0], [-1.6, -1.2, 0], [-1.2, -0.7, 0], [-1.4, -1.3, 0], [-1.4, -0.6, 0],
      [0.8, 0.7, 1], [0.5, 0.3, 1], [0.6, 0.8, 1], [0.8, 1, 1], [1.5, 0.8, 1], [0.3, 0.7, 1], [1.4, 1, 1], [0.7, 0.7, 1]]),
  },
  {
    key: 'xor',
    name: 'Corners (no line works)',
    note: 'The classes sit in opposite corners. No straight line can separate them, so a linear model does no better than a guess here.',
    pts: toPts([[-1.7, -1.6, 0], [-1.4, -1.5, 0], [-1.6, -1.9, 0], [-1.5, -1.7, 0], [2, 1.8, 0], [1.5, 1.8, 0], [1.4, 1.9, 0], [1.5, 1.7, 0],
      [-2, 1.6, 1], [-2.2, 0.7, 1], [-1.6, 1.1, 1], [-1.4, 2.4, 1], [1.2, -1.7, 1], [1.6, -1.3, 1], [1.4, -1.6, 1], [1.8, -1.3, 1]]),
  },
];

export const sigmoid = (z: number) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));
/** softplus(z) = ln(1 + e^z), computed without overflow. */
export const softplus = (z: number) => Math.max(z, 0) + Math.log1p(Math.exp(-Math.abs(z)));

export const score = (p: Params, x: number, y: number) => p.w1 * x + p.w2 * y + p.b;

export type Stats = { loss: number; penalty: number; objective: number; acc: number; correct: number; g1: number; g2: number; gb: number; gnorm: number; wnorm: number; sep: boolean };

/** Mean binary cross-entropy from the scores (stable form), the L2 penalty (lambda/2)|w|^2 (bias not penalised), accuracy at threshold 0.5, gradient of the objective. */
export function stats(pts: Pt[], p: Params, lambda: number): Stats {
  const n = pts.length;
  const wnorm = Math.hypot(p.w1, p.w2);
  if (n === 0) return { loss: 0, penalty: 0.5 * lambda * wnorm * wnorm, objective: 0, acc: 1, correct: 0, g1: 0, g2: 0, gb: 0, gnorm: 0, wnorm, sep: false };
  let loss = 0, g1 = 0, g2 = 0, gb = 0, correct = 0, sepOK = true;
  for (const q of pts) {
    const z = score(p, q.x, q.y);
    loss += q.c === 1 ? softplus(-z) : softplus(z); // -ln sigma(z) for y = 1; -ln(1 - sigma(z)) = softplus(z) for y = 0
    const r = sigmoid(z) - q.c;
    g1 += r * q.x; g2 += r * q.y; gb += r;
    if ((z > 0 ? 1 : 0) === q.c) correct++;
    if (q.c === 1 ? !(z > 0) : !(z < 0)) sepOK = false;
  }
  loss /= n; g1 = g1 / n + lambda * p.w1; g2 = g2 / n + lambda * p.w2; gb /= n;
  const penalty = 0.5 * lambda * wnorm * wnorm;
  return { loss, penalty, objective: loss + penalty, acc: correct / n, correct, g1, g2, gb, gnorm: Math.hypot(g1, g2, gb), wnorm, sep: sepOK };
}

/** Run `k` plain gradient-descent steps on the objective (mean BCE + lambda/2 |w|^2). */
export function train(pts: Pt[], p: Params, eta: number, lambda: number, k: number): Params {
  const n = pts.length;
  if (n === 0) return p;
  let { w1, w2, b } = p;
  for (let s = 0; s < k; s++) {
    let g1 = 0, g2 = 0, gb = 0;
    for (let i = 0; i < n; i++) {
      const q = pts[i];
      const r = sigmoid(w1 * q.x + w2 * q.y + b) - q.c;
      g1 += r * q.x; g2 += r * q.y; gb += r;
    }
    w1 -= eta * (g1 / n + lambda * w1);
    w2 -= eta * (g2 / n + lambda * w2);
    b -= eta * (gb / n);
  }
  return { w1, w2, b };
}

/** L: the largest curvature the loss can have, lambda_max(X^T X / n) / 4 with a bias column, plus lambda. The step 1/L is safe. */
export function lipschitz(pts: Pt[], lambda: number): number {
  const n = pts.length;
  if (n === 0) return 1;
  let a = 0, b = 0, c = 0, d = 0, e = 0;
  for (const q of pts) { a += q.x * q.x; b += q.x * q.y; c += q.x; d += q.y * q.y; e += q.y; }
  const M = [[a / n, b / n, c / n], [b / n, d / n, e / n], [c / n, e / n, 1]];
  let v = [1, 1, 1];
  let lam = 0;
  for (let it = 0; it < 80; it++) {
    const u = [0, 1, 2].map((i) => M[i][0] * v[0] + M[i][1] * v[1] + M[i][2] * v[2]);
    const nu = Math.hypot(u[0], u[1], u[2]) || 1;
    lam = nu;
    v = u.map((t) => t / nu);
  }
  return lam / 4 + lambda;
}

function solve3(A: number[][], b: number[]): number[] {
  const M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < 3; i++) {
    let piv = i;
    for (let r = i + 1; r < 3; r++) if (Math.abs(M[r][i]) > Math.abs(M[piv][i])) piv = r;
    [M[i], M[piv]] = [M[piv], M[i]];
    const d = M[i][i] || 1e-12;
    for (let r = 0; r < 3; r++) {
      if (r === i) continue;
      const f = M[r][i] / d;
      for (let c = i; c < 4; c++) M[r][c] -= f * M[i][c];
    }
  }
  return [M[0][3] / (M[0][0] || 1e-12), M[1][3] / (M[1][1] || 1e-12), M[2][3] / (M[2][2] || 1e-12)];
}

/** Reference solution by Newton's method (IRLS) on the same objective. Used by the tests. Needs lambda > 0 or non-separable data. */
export function newtonReference(pts: Pt[], lambda: number, iters = 60): Params {
  const n = pts.length;
  let w = [0, 0, 0];
  for (let it = 0; it < iters; it++) {
    const g = [0, 0, 0];
    const H = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (const q of pts) {
      const x = [q.x, q.y, 1];
      const p = sigmoid(w[0] * q.x + w[1] * q.y + w[2]);
      const s = p * (1 - p);
      for (let i = 0; i < 3; i++) { g[i] += ((p - q.c) * x[i]) / n; for (let j = 0; j < 3; j++) H[i][j] += (s * x[i] * x[j]) / n; }
    }
    g[0] += lambda * w[0]; g[1] += lambda * w[1]; H[0][0] += lambda; H[1][1] += lambda;
    const d = solve3(H, g.map((t) => -t));
    w = [w[0] + d[0], w[1] + d[1], w[2] + d[2]];
  }
  return { w1: w[0], w2: w[1], b: w[2] };
}

/** The line w1 x + w2 y + b = t clipped to the square [-R, R]^2: two end points, or null when the line misses it. */
export function lineInBox(p: Params, t: number, R = RANGE): [number, number, number, number] | null {
  const pts: [number, number][] = [];
  const c = t - p.b;
  const add = (x: number, y: number) => { if (Math.abs(x) <= R + 1e-9 && Math.abs(y) <= R + 1e-9) pts.push([Math.max(-R, Math.min(R, x)), Math.max(-R, Math.min(R, y))]); };
  if (Math.abs(p.w2) > 1e-12) { add(-R, (c + p.w1 * R) / p.w2); add(R, (c - p.w1 * R) / p.w2); }
  if (Math.abs(p.w1) > 1e-12) { add((c + p.w2 * R) / p.w1, -R); add((c - p.w2 * R) / p.w1, R); }
  if (pts.length < 2) return null;
  let best: [number, number, number, number] = [pts[0][0], pts[0][1], pts[1][0], pts[1][1]];
  let bd = -1;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
    if (d > bd) { bd = d; best = [pts[i][0], pts[i][1], pts[j][0], pts[j][1]]; }
  }
  return bd > 1e-9 ? best : null;
}
