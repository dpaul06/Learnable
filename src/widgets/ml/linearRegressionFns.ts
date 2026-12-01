// P3.A2: the maths behind the line-fitting widget. Model y-hat = w x + b, loss = mean of (y-hat - y)^2.
export type Pt = { x: number; y: number };

export const P02_POINTS: Pt[] = [{ x: 1, y: 2 }, { x: 2, y: 3 }, { x: 3, y: 7 }];
/** Six made-up points close to a line, and the same points with the last one moved far off it. */
export const CLEAN_POINTS: Pt[] = [{ x: 0.5, y: 1 }, { x: 1.5, y: 2 }, { x: 2.5, y: 2.5 }, { x: 3.5, y: 4 }, { x: 4.5, y: 4.5 }, { x: 5.5, y: 5.5 }];
export const OUTLIER_POINTS: Pt[] = [...CLEAN_POINTS.slice(0, 5), { x: 5.5, y: 1 }];
export const GD_START = { w: 1, b: 0 };

export type Fit = { ok: boolean; w: number; b: number };

/** The least-squares line from the closed form w = Sxy / Sxx, b = mean(y) - w mean(x). ok = false when all x are equal. */
export function fitLine(pts: Pt[]): Fit {
  const n = pts.length;
  const mx = pts.reduce((s, p) => s + p.x, 0) / n;
  const my = pts.reduce((s, p) => s + p.y, 0) / n;
  const sxx = pts.reduce((s, p) => s + (p.x - mx) ** 2, 0);
  const sxy = pts.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0);
  if (sxx < 1e-9) return { ok: false, w: 0, b: my };
  const w = sxy / sxx;
  return { ok: true, w, b: my - w * mx };
}

export const residuals = (pts: Pt[], w: number, b: number) => pts.map((p) => p.y - (w * p.x + b));

/** Mean squared error of the line (w, b). */
export function mse(pts: Pt[], w: number, b: number): number {
  return residuals(pts, w, b).reduce((s, r) => s + r * r, 0) / pts.length;
}

/** R^2 = 1 - SSE / SST, or null when all y are equal (SST = 0). */
export function r2(pts: Pt[], w: number, b: number): number | null {
  const my = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  const sst = pts.reduce((s, p) => s + (p.y - my) ** 2, 0);
  if (sst < 1e-9) return null;
  const sse = residuals(pts, w, b).reduce((s, r) => s + r * r, 0);
  return 1 - sse / sst;
}

/** Gradient of the mean squared error: (dL/dw, dL/db) = (2/N) sum (y-hat - y) (x, 1). */
export function gradient(pts: Pt[], w: number, b: number): [number, number] {
  let gw = 0, gb = 0;
  for (const p of pts) { const e = w * p.x + b - p.y; gw += e * p.x; gb += e; }
  const k = 2 / pts.length;
  return [k * gw, k * gb];
}

export function gdStep(pts: Pt[], w: number, b: number, eta: number): [number, number] {
  const [gw, gb] = gradient(pts, w, b);
  return [w - eta * gw, b - eta * gb];
}

/** Largest eigenvalue of the Hessian (2/N) [[sum x^2, sum x], [sum x, N]]; gradient descent is stable for eta below 2 / this. */
export function lambdaMax(pts: Pt[]): number {
  const n = pts.length;
  const sx = pts.reduce((s, p) => s + p.x, 0);
  const sxx = pts.reduce((s, p) => s + p.x * p.x, 0);
  const a = (2 / n) * sxx, c = (2 / n) * sx, d = 2;
  const tr = a + d, det = a * d - c * c;
  return tr / 2 + Math.sqrt(Math.max(0, (tr * tr) / 4 - det));
}
