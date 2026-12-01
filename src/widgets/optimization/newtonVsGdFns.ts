// P1.F6: Newton's method and gradient descent on five one-variable functions.
// Newton step at x: -f'(x)/f''(x), the jump to the extreme point of the local parabola
// f(x) + f'(x) d + 1/2 f''(x) d^2. Gradient descent step: -eta f'(x).
// "Damped Newton" (the optional fix in the widget) uses d = -f'/max(|f''|, FLOOR_H), then halves the step
// until the Armijo test f(x + t d) <= f(x) + ARMIJO * t * f'(x) d holds (at most MAX_HALVINGS times).

export type Fn = {
  key: string;
  name: string;
  tex: string;                   // plain-text form used in labels
  f: (x: number) => number;
  df: (x: number) => number;
  d2: (x: number) => number;
  x: [number, number];           // plot range in x
  y: [number, number];           // plot range in f
  start: number;
  xStar: number;                 // the minimum the error is measured from
  etaStar: number;               // 1 / f''(xStar): the step size Newton's step would use at the minimum
  note: string;
};

export const ESCAPE = 1e6;       // a path stops when |x| passes this
export const TOL = 1e-8;         // "reached" means |x - xStar| < TOL
export const FLOOR_H = 0.1;
export const ARMIJO = 1e-4;
export const MAX_HALVINGS = 30;
export const N_STEPS = 12;
export const ERR_FLOOR = 1e-16;

const atan = Math.atan;
export const FNS: Fn[] = [
  {
    key: 'quad', name: 'Quadratic', tex: '(x − 1)²',
    f: (x) => (x - 1) ** 2, df: (x) => 2 * (x - 1), d2: () => 2,
    x: [-2, 4.5], y: [-0.5, 13], start: 4, xStar: 1, etaStar: 0.5,
    note: 'f(x) = (x − 1)², curvature 2 everywhere. Its parabola is the function itself.',
  },
  {
    key: 'exp', name: 'Smooth and convex', tex: 'eˣ − 2x',
    f: (x) => Math.exp(x) - 2 * x, df: (x) => Math.exp(x) - 2, d2: (x) => Math.exp(x),
    x: [-3.5, 3], y: [-1, 14], start: 0, xStar: Math.log(2), etaStar: 0.5,
    note: 'f(x) = eˣ − 2x is convex, with its minimum at x = ln 2 ≈ 0.693 where f″ = 2. Far to the left it is almost a straight line.',
  },
  {
    key: 'valleys', name: 'Two valleys and a hill', tex: 'x⁴/4 − x² + 0.4x',
    f: (x) => x ** 4 / 4 - x * x + 0.4 * x, df: (x) => x ** 3 - 2 * x + 0.4, d2: (x) => 3 * x * x - 2,
    x: [-2.4, 2.4], y: [-2.5, 4], start: 0.5, xStar: 1.3009759883103944, etaStar: 1 / 3.077615566480622,
    note: 'f(x) = x⁴/4 − x² + 0.4x (the two-valley curve of P1.F3) has minima near −1.51 and 1.30 and a local maximum near 0.20. It curves downward (f″ < 0) for |x| below about 0.82. The error is measured from the minimum at 1.30.',
  },
  {
    key: 'cycle', name: 'Newton cycles', tex: 'x⁴/4 − x² + 2x',
    f: (x) => x ** 4 / 4 - x * x + 2 * x, df: (x) => x ** 3 - 2 * x + 2, d2: (x) => 3 * x * x - 2,
    x: [-3, 2.5], y: [-5, 9], start: 0, xStar: -1.769292354238413, etaStar: 1 / 7.3911863042995165,
    note: 'f(x) = x⁴/4 − x² + 2x has one minimum, at x ≈ −1.77. From x = 0 Newton jumps to 1, and from 1 back to 0, forever.',
  },
  {
    key: 'atan', name: 'Convex, yet Newton diverges', tex: 'x·atan x − ½ ln(1 + x²)',
    f: (x) => x * atan(x) - 0.5 * Math.log(1 + x * x), df: (x) => atan(x), d2: (x) => 1 / (1 + x * x),
    x: [-4, 4], y: [-0.3, 4.2], start: 2, xStar: 0, etaStar: 1,
    note: 'f(x) = x·atan x − ½ ln(1 + x²) is convex everywhere (f″ = 1/(1 + x²) is positive) with its minimum at 0. It flattens out far from 0, so the parabola there is very wide.',
  },
];

export type Run = {
  xs: number[];                  // positions after 0, 1, 2, ... steps (shorter if the path escaped)
  ts: number[];                  // damped Newton only: the factor t used at each step (1 means no shortening)
  stop: null | 'escaped' | 'undefined';
  stopAt: number;                // number of the step that escaped or was undefined (= xs.length); xs ends one step before
  out: number | null;            // the position the escaping step would have reached (may be huge or infinite)
};

const finiteOK = (v: number) => Number.isFinite(v) && Math.abs(v) <= ESCAPE;

function finishRun(xs: number[], ts: number[], stop: Run['stop'], out: number | null = null): Run {
  return { xs, ts, stop, stopAt: stop ? xs.length : xs.length - 1, out };
}

export function runGD(F: Fn, x0: number, eta: number, n = N_STEPS): Run {
  const xs = [x0];
  let x = x0;
  for (let i = 0; i < n; i++) {
    const nx = x - eta * F.df(x);
    if (!finiteOK(nx)) return finishRun(xs, [], 'escaped', nx);
    xs.push(nx);
    x = nx;
  }
  return finishRun(xs, [], null);
}

export function newtonStep(F: Fn, x: number, damped: boolean): { next: number; t: number; undefinedStep: boolean } {
  const g = F.df(x);
  const h = F.d2(x);
  if (g === 0) return { next: x, t: 1, undefinedStep: false };
  if (!damped) {
    if (h === 0) return { next: x, t: 1, undefinedStep: true };
    return { next: x - g / h, t: 1, undefinedStep: false };
  }
  const d = -g / Math.max(Math.abs(h), FLOOR_H);
  const fx = F.f(x);
  const slope = g * d;               // negative: d points downhill
  let t = 1;
  for (let k = 0; k < MAX_HALVINGS; k++) {
    const fn = F.f(x + t * d);
    if (Number.isFinite(fn) && fn <= fx + ARMIJO * t * slope) break;
    t /= 2;
  }
  return { next: x + t * d, t, undefinedStep: false };
}

export function runNewton(F: Fn, x0: number, damped: boolean, n = N_STEPS): Run {
  const xs = [x0];
  const ts: number[] = [];
  let x = x0;
  for (let i = 0; i < n; i++) {
    const s = newtonStep(F, x, damped);
    if (s.undefinedStep) return finishRun(xs, ts, 'undefined');
    if (!finiteOK(s.next)) return finishRun(xs, ts, 'escaped', s.next);
    xs.push(s.next);
    ts.push(s.t);
    x = s.next;
  }
  return finishRun(xs, ts, null);
}

export const errAt = (F: Fn, x: number) => Math.abs(x - F.xStar);

/** First step k with |x_k - xStar| < TOL, or null. */
export function reach(F: Fn, run: Run): number | null {
  for (let k = 0; k < run.xs.length; k++) if (errAt(F, run.xs[k]) < TOL) return k;
  return null;
}

/** Steps that raised f (positions that are finite and not huge). */
export function uphill(F: Fn, run: Run): number {
  let c = 0;
  for (let k = 1; k < run.xs.length; k++) {
    const a = F.f(run.xs[k - 1]);
    const b = F.f(run.xs[k]);
    if (Number.isFinite(a) && Number.isFinite(b) && b > a + 1e-12 * (1 + Math.abs(a))) c++;
  }
  return c;
}

/** The last positions bounce back and forth without settling. */
export function bouncing(run: Run, k: number): boolean {
  const xs = run.xs;
  if (k < 3 || k >= xs.length) return false;
  const near = (a: number, b: number) => Math.abs(xs[a] - xs[a - 2]) < 0.5 * Math.abs(xs[a] - xs[b]);
  const s1 = xs[k] - xs[k - 1];
  const s2 = xs[k - 1] - xs[k - 2];
  const s3 = xs[k - 2] - xs[k - 3];
  return near(k, k - 1) && near(k - 1, k - 2) && Math.abs(s1) > 1e-3 && s1 * s2 < 0 && s2 * s3 < 0;
}

/** Number formatting for the widget: no NaN, no infinity, short. */
export function fx(v: number): string {
  if (!Number.isFinite(v)) return 'huge';
  const a = Math.abs(v);
  if (a >= 1e5 || (a > 0 && a < 1e-3)) return v.toExponential(1).replace(/-/g, '−').replace('e+', 'e');
  return String(+v.toPrecision(4)).replace('-', '−');
}
export function fe(v: number): string {
  if (!Number.isFinite(v)) return 'huge';
  if (v === 0) return '0';
  if (v < ERR_FLOOR) return '<1e−16';
  if (v >= 1 && v < 1000) return String(+v.toPrecision(2));
  return v.toExponential(1).replace(/-/g, '−').replace('e+', 'e');
}
