// P4.6: the loss functions of the lesson, written as plain functions so the widget and the tests can use them.
// Regression: error e = prediction - target. Classification: logit z, probability p = sigmoid(z), label y in {0, 1}.

export type RegKind = 'mse' | 'mae' | 'huber';
export type Pt = { x: number; y: number };

/** Loss for one example. MSE is e^2 (the convention of P4.8); Huber is 0.5 e^2 inside delta and delta (|e| - delta/2) outside. */
export function regLoss(kind: RegKind, e: number, delta = 1): number {
  if (kind === 'mse') return e * e;
  if (kind === 'mae') return Math.abs(e);
  const a = Math.abs(e);
  return a <= delta ? 0.5 * e * e : delta * (a - 0.5 * delta);
}

/** Derivative of the loss with respect to the prediction. MAE uses 0 at e = 0 (the value PyTorch uses). */
export function regGrad(kind: RegKind, e: number, delta = 1): number {
  if (kind === 'mse') return 2 * e;
  if (kind === 'mae') return Math.sign(e);
  return Math.max(-delta, Math.min(delta, e));
}

/** The six points of the P3.A2 widget ("6 near a line"). The last one is the point that gets moved. */
export const CLEAN_POINTS: Pt[] = [
  { x: 0.5, y: 1 }, { x: 1.5, y: 2 }, { x: 2.5, y: 2.5 }, { x: 3.5, y: 4 }, { x: 4.5, y: 4.5 }, { x: 5.5, y: 5.5 },
];
export const OUTLIER_Y = 1;

export type Line = { w: number; b: number };

/** Best line y = w x + b for the chosen loss. MSE has a closed form; MAE and Huber use iteratively reweighted least squares. */
export function fitLine(pts: Pt[], kind: RegKind, delta = 1): Line {
  let wts = pts.map(() => 1);
  let line: Line = { w: 0, b: 0 };
  const iterations = kind === 'mse' ? 1 : 100;
  for (let it = 0; it < iterations; it++) {
    let s = 0, sx = 0, sxx = 0, sy = 0, sxy = 0;
    pts.forEach((p, i) => {
      const k = wts[i];
      s += k; sx += k * p.x; sxx += k * p.x * p.x; sy += k * p.y; sxy += k * p.x * p.y;
    });
    const det = s * sxx - sx * sx;
    if (!(Math.abs(det) > 1e-12)) break;
    line = { w: (s * sxy - sx * sy) / det, b: (sxx * sy - sx * sxy) / det };
    if (kind === 'mse') break;
    wts = pts.map((p) => {
      const a = Math.abs(line.w * p.x + line.b - p.y);
      return kind === 'mae' ? 1 / Math.max(a, 1e-6) : a <= delta ? 1 : delta / a;
    });
  }
  return line;
}

/** Sum of the chosen loss over the points, for checking a fit. */
export function totalLoss(pts: Pt[], line: Line, kind: RegKind, delta = 1): number {
  return pts.reduce((acc, p) => acc + regLoss(kind, line.w * p.x + line.b - p.y, delta), 0);
}

export const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));
export const logit = (p: number) => Math.log(p / (1 - p));
const softplus = (u: number) => Math.max(u, 0) + Math.log1p(Math.exp(-Math.abs(u)));

/** Binary cross-entropy from the logit (the stable form): softplus(-z) for label 1, softplus(z) for label 0. */
export const bceLoss = (z: number, y: 0 | 1) => (y === 1 ? softplus(-z) : softplus(z));
/** Its gradient with respect to the logit: p - y. */
export const bceGradZ = (z: number, y: 0 | 1) => sigmoid(z) - y;
/** Squared error on the probability, (p - y)^2. */
export const sqLoss = (z: number, y: 0 | 1) => (sigmoid(z) - y) ** 2;
/** Its gradient with respect to the logit: 2 (p - y) p (1 - p). */
export const sqGradZ = (z: number, y: 0 | 1) => {
  const p = sigmoid(z);
  return 2 * (p - y) * p * (1 - p);
};
