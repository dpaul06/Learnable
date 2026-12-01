// P1.F2: the curves, the gradient-descent runs and the basin maps behind the ValleyRoller widget.
// Everything here is plain TypeScript so that the numbers in the lesson can be checked without a browser.
import { TWO_LEFT, TWO_RIGHT, TWO_HILL } from './landscapes';

export type CritKind = 'min' | 'max' | 'inflection' | 'saddle';
export type Crit = { x: number; y?: number; kind: CritKind; global?: boolean };
export type Fn1 = {
  key: string;
  name: string;
  label: string;          // the formula
  origin: string;         // honest labelling of where the function comes from
  f: (x: number) => number;
  df: (x: number) => number;
  d2f: (x: number) => number;
  xr: [number, number];
  yr: [number, number];
  crit: Crit[];
  eta0: number;
  start0: number;
  chord0: [number, number];
  convex: boolean;
  flatNames: string[];    // names of the "start on a flat point" buttons, one per entry of crit that is not a minimum
};

export const FNS1: Fn1[] = [
  {
    key: 'bowl', name: 'Bowl',
    label: 'f(x) = x²', origin: 'the simplest convex curve',
    f: (x) => x * x, df: (x) => 2 * x, d2f: () => 2,
    xr: [-2.5, 2.5], yr: [-1, 6.5],
    crit: [{ x: 0, kind: 'min', global: true }],
    eta0: 0.1, start0: 2, chord0: [-1.5, 2], convex: true, flatNames: [],
  },
  {
    key: 'well', name: 'Double well (made up)',
    label: 'f(x) = (x² − 1)²', origin: 'a made-up symmetric curve with two equally low valleys',
    f: (x) => (x * x - 1) ** 2, df: (x) => 4 * x * (x * x - 1), d2f: (x) => 12 * x * x - 4,
    xr: [-1.7, 1.7], yr: [-1, 4.3],
    crit: [{ x: -1, kind: 'min', global: true }, { x: 1, kind: 'min', global: true }, { x: 0, kind: 'max' }],
    eta0: 0.05, start0: 1.5, chord0: [-1, 1], convex: false, flatNames: ['hilltop'],
  },
  {
    key: 'tilted', name: 'Two valleys, slice of P1.F1',
    label: 'f(x) = (x² − 1)² + 0.3x', origin: 'the Two valleys landscape of P1.F1 along y = 0',
    f: (x) => (x * x - 1) ** 2 + 0.3 * x, df: (x) => 4 * x * (x * x - 1) + 0.3, d2f: (x) => 12 * x * x - 4,
    xr: [-1.7, 1.7], yr: [-1, 4.4],
    crit: [{ x: TWO_LEFT, kind: 'min', global: true }, { x: TWO_RIGHT, kind: 'min', global: false }, { x: TWO_HILL, kind: 'max' }],
    eta0: 0.05, start0: 1.4, chord0: [-1.2, 1.2], convex: false, flatNames: ['hilltop'],
  },
  {
    key: 'plateau', name: 'Plateau and flat bend (made up)',
    label: 'f(x) = x⁴/4 − 2x³/3 + x²/2', origin: 'a made-up curve with one minimum and one flat bend',
    f: (x) => x ** 4 / 4 - (2 * x ** 3) / 3 + x * x / 2, df: (x) => x * (x - 1) ** 2, d2f: (x) => 3 * x * x - 4 * x + 1,
    xr: [-1, 2], yr: [-0.4, 1.6],
    crit: [{ x: 0, kind: 'min', global: true }, { x: 1, kind: 'inflection' }],
    eta0: 0.1, start0: 1.5, chord0: [0.4, 1], convex: false, flatNames: ['flat bend'],
  },
];

// ---------------------------------------------------------------- one-dimensional runs
export type Outcome = 'stayed' | 'settled' | 'crawling' | 'unfinished' | 'wandering' | 'diverged';
export type Run1 = { path: number[]; steps: number; end: number; outcome: Outcome; crit?: Crit };
export const MAX_STEPS = 3000;
export const SLOPE_TOL = 1e-6;     // stop when the slope is smaller than this
export const CLOSE = 0.1;          // "close to" a flat point that is not a minimum (for the creeping test)
export const NEAR = 0.02;          // "at" a flat point means within this distance

export function nearest1(fn: Fn1, x: number): Crit | undefined {
  let best: Crit | undefined, bd = Infinity;
  for (const c of fn.crit) { const d = Math.abs(c.x - x); if (d < bd) { bd = d; best = c; } }
  return bd <= NEAR ? best : undefined;
}

export function run1(fn: Fn1, x0: number, eta: number): Run1 {
  const path = [x0];
  let x = x0;
  if (Math.abs(fn.df(x0)) < 1e-9) return { path, steps: 0, end: x0, outcome: 'stayed', crit: nearest1(fn, x0) };
  for (let n = 0; n < MAX_STEPS; n++) {
    const d = fn.df(x);
    if (Math.abs(d) < SLOPE_TOL) return { path, steps: n, end: x, outcome: 'settled', crit: nearest1(fn, x) };
    x = x - eta * d;
    path.push(x);
    if (!Number.isFinite(x) || Math.abs(x) > 1e3) return { path, steps: n + 1, end: x, outcome: 'diverged' };
  }
  const c = nearest1(fn, x);
  const flat = fn.crit.find((q) => q.kind !== 'min' && Math.abs(q.x - x) <= CLOSE);
  const then = path[path.length - 101];
  const outcome = afterCap(flat, flat ? Math.abs(x - flat.x) : 0, flat ? Math.abs(then - flat.x) : 0, Math.abs(x - path[path.length - 2]));
  return { path, steps: MAX_STEPS, end: x, outcome, crit: outcome === 'crawling' ? flat : c };
}

/**
 * What a run that used up all its steps is doing:
 * 'crawling' = approaching a flat point that is not a minimum (it will not get past), 'unfinished' = still moving, but only in tiny steps
 * (a small step size, so more steps would get it there), 'wandering' = taking big steps without settling.
 */
function afterCap(flat: Crit | undefined, dNow: number, dThen: number, lastStep: number): Outcome {
  if (flat && dNow <= dThen) return 'crawling';
  if (lastStep < 1e-3) return 'unfinished';
  return 'wandering';
}

/** What a run ends at: the global minimum, a worse (local) minimum, or neither. */
export type Basin = 'global' | 'local' | 'none' | 'slow';
export function basinOf(c: Crit | undefined, outcome: Outcome): Basin {
  if (outcome === 'unfinished') return 'slow';
  if (!c || c.kind !== 'min' || outcome === 'diverged' || outcome === 'wandering' || outcome === 'crawling') return 'none';
  return c.global ? 'global' : 'local';
}

export const BASIN_CELLS = 170;
export function basinStrip1(fn: Fn1, eta: number, n = BASIN_CELLS): Basin[] {
  const out: Basin[] = [];
  for (let i = 0; i < n; i++) {
    const x0 = fn.xr[0] + ((i + 0.5) * (fn.xr[1] - fn.xr[0])) / n;
    const r = run1(fn, x0, eta);
    out.push(basinOf(r.crit, r.outcome));
  }
  return out;
}

// ---------------------------------------------------------------- the chord test
export type ChordResult = { ok: boolean; worstX: number; gap: number };
/** Largest amount by which the curve rises above the chord from a to b (gap > 0 means the curve is above the chord somewhere). */
export function chordTest(fn: Fn1, a: number, b: number): ChordResult {
  const lo = Math.min(a, b), hi = Math.max(a, b);
  const fa = fn.f(lo), fb = fn.f(hi);
  let worst = -Infinity, wx = lo;
  const n = 400;
  for (let i = 0; i <= n; i++) {
    const x = lo + ((hi - lo) * i) / n;
    const chord = fa + ((fb - fa) * (x - lo)) / (hi - lo || 1);
    const g = fn.f(x) - chord;
    if (g > worst) { worst = g; wx = x; }
  }
  return { ok: worst <= 1e-9, worstX: wx, gap: worst };
}
/** Look for the pair of points whose chord is crossed by the curve the most. */
export function worstPair(fn: Fn1): { a: number; b: number; gap: number } | null {
  const n = 60; // a grid of 61 points; every pair at least 4 steps apart is tried (1653 pairs)
  let best: { a: number; b: number; gap: number } | null = null;
  for (let i = 0; i <= n; i++) for (let j = i + 4; j <= n; j++) {
    const a = fn.xr[0] + ((fn.xr[1] - fn.xr[0]) * i) / n;
    const b = fn.xr[0] + ((fn.xr[1] - fn.xr[0]) * j) / n;
    const r = chordTest(fn, a, b);
    if (r.gap > 1e-9 && (!best || r.gap > best.gap)) best = { a, b, gap: r.gap };
  }
  return best;
}

// ---------------------------------------------------------------- the two-dimensional map: the Two valleys landscape of P1.F1
export const F2 = (x: number, y: number) => (x * x - 1) ** 2 + 0.3 * x + y * y;
export const G2 = (x: number, y: number): [number, number] => [4 * x * (x * x - 1) + 0.3, 2 * y];
export const XR2: [number, number] = [-1.8, 1.8];
export const YR2: [number, number] = [-1.5, 1.5];
export const LEVELS2 = [0, 0.5, 1, 2, 3, 4, 5, 6, 7];
export const CRIT2: Crit[] = [
  { x: TWO_LEFT, y: 0, kind: 'min', global: true },
  { x: TWO_RIGHT, y: 0, kind: 'min', global: false },
  { x: TWO_HILL, y: 0, kind: 'saddle' },
];
export type Run2 = { path: [number, number][]; steps: number; end: [number, number]; outcome: Outcome; crit?: Crit };
export function nearest2(x: number, y: number): Crit | undefined {
  for (const c of CRIT2) if (Math.hypot(c.x - x, (c.y ?? 0) - y) <= NEAR) return c;
  return undefined;
}
export function run2(x0: number, y0: number, eta: number, cap = MAX_STEPS, keepPath = true): Run2 {
  const path: [number, number][] = [[x0, y0]];
  let x = x0, y = y0;
  const g0 = G2(x, y);
  if (Math.hypot(g0[0], g0[1]) < 1e-9) return { path, steps: 0, end: [x, y], outcome: 'stayed', crit: nearest2(x, y) };
  for (let n = 0; n < cap; n++) {
    const g = G2(x, y);
    if (Math.hypot(g[0], g[1]) < SLOPE_TOL) return { path, steps: n, end: [x, y], outcome: 'settled', crit: nearest2(x, y) };
    x -= eta * g[0]; y -= eta * g[1];
    if (keepPath) path.push([x, y]);
    if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 1e3 || Math.abs(y) > 1e3) return { path, steps: n + 1, end: [x, y], outcome: 'diverged' };
  }
  const c = nearest2(x, y);
  const flat = CRIT2.find((q) => q.kind !== 'min' && Math.hypot(q.x - x, (q.y ?? 0) - y) <= CLOSE);
  const prev = path.length > 101 ? path[path.length - 101] : [x0, y0];
  const last = path.length > 1 ? path[path.length - 2] : [x0, y0];
  const dist = (p: number[]) => (flat ? Math.hypot(p[0] - flat.x, p[1] - (flat.y ?? 0)) : 0);
  const outcome = keepPath
    ? afterCap(flat, dist([x, y]), dist(prev), Math.hypot(x - last[0], y - last[1]))
    : afterCap(flat, 0, 1, Math.hypot(eta * G2(x, y)[0], eta * G2(x, y)[1]));
  return { path, steps: cap, end: [x, y], outcome, crit: outcome === 'crawling' ? flat : c };
}
export const MAP_NX = 36;
export const MAP_NY = 30;
export function basinMap2(eta: number): Basin[] {
  const out: Basin[] = [];
  const cw = (XR2[1] - XR2[0]) / MAP_NX, ch = (YR2[1] - YR2[0]) / MAP_NY;
  for (let j = 0; j < MAP_NY; j++) for (let i = 0; i < MAP_NX; i++) {
    const r = run2(XR2[0] + (i + 0.5) * cw, YR2[0] + (j + 0.5) * ch, eta, MAX_STEPS, false);
    // the pass counts as "none": it is a flat point, not a minimum
    out.push(basinOf(r.crit, r.outcome));
  }
  return out;
}
