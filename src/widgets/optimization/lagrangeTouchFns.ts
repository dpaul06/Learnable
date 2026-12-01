// P1.F7: objectives f(x, y), constraint curves g(x, y) = c, and the numbers that go with them (Lagrange points,
// the best value V(c), the multiplier, the inequality case). Pure functions, so the page text can be checked
// against them under node.
import { makeGrid, type Grid } from '../calculus/gradientFns';

export const XR: [number, number] = [-4.5, 4.5];
export const YR: [number, number] = [-3.5, 3.5];
export type V2 = [number, number];

const range = (a: number, b: number, s: number) => {
  const out: number[] = [];
  for (let v = a; v <= b + 1e-9; v += s) out.push(+v.toFixed(6));
  return out;
};

export type Obj = {
  key: string; name: string; label: string; gradText: string;
  f: (x: number, y: number) => number;
  grad: (x: number, y: number) => V2;
  umin: V2 | null;          // the unconstrained minimum, when there is one
  uKind: string;            // what the point where the gradient is zero is
  levels: number[]; levelsText: string;
};

export const OBJS: Obj[] = [
  { key: 'bowl', name: 'bowl', label: 'f = x² + y²', gradText: '∇f = (2x, 2y)', f: (x, y) => x * x + y * y, grad: (x, y) => [2 * x, 2 * y],
    umin: [0, 0], uKind: 'bottom of the bowl', levels: range(1, 25, 2), levelsText: 'f = 1, 3, 5, …' },
  { key: 'off', name: 'off-centre bowl', label: 'f = (x − 2)² + (y − 1)²', gradText: '∇f = (2x − 4, 2y − 2)', f: (x, y) => (x - 2) ** 2 + (y - 1) ** 2, grad: (x, y) => [2 * x - 4, 2 * y - 2],
    umin: [2, 1], uKind: 'bottom of the bowl', levels: range(1, 25, 2), levelsText: 'f = 1, 3, 5, …' },
  { key: 'tilt', name: 'tilted bowl', label: 'f = 2x² + 2xy + 2y²', gradText: '∇f = (4x + 2y, 2x + 4y)', f: (x, y) => 2 * x * x + 2 * x * y + 2 * y * y, grad: (x, y) => [4 * x + 2 * y, 2 * x + 4 * y],
    umin: [0, 0], uKind: 'bottom of the bowl', levels: range(1, 41, 2), levelsText: 'f = 1, 3, 5, …' },
  { key: 'lin', name: 'slope', label: 'f = x + 2y', gradText: '∇f = (1, 2)', f: (x, y) => x + 2 * y, grad: () => [1, 2],
    umin: null, uKind: '', levels: range(-11, 11, 2), levelsText: 'f = −11, −9, …, 11' },
  { key: 'xy', name: 'saddle xy', label: 'f = xy', gradText: '∇f = (y, x)', f: (x, y) => x * y, grad: (x, y) => [y, x],
    umin: null, uKind: 'saddle', levels: range(-12, 12, 2), levelsText: 'f = −12, −10, …, 12' },
];

export type Con = {
  key: string; name: string; label: string; closed: boolean;
  cMin: number; cMax: number; cStep: number; c0: number; s0: number;
  g: (x: number, y: number) => number;
  grad: (x: number, y: number) => V2;
  point: (s: number, c: number) => V2;
  dpds: (s: number, c: number) => V2;       // derivative of the point with respect to s (any speed)
  sRange: (c: number) => [number, number];
  project: (x: number, y: number, c: number) => number;
};

const R2 = Math.SQRT2;
const MARGIN = 0.3;
const round1 = (v: number, up: boolean) => (up ? Math.ceil(v * 10) / 10 : Math.floor(v * 10) / 10);

export const CONS: Con[] = [
  { key: 'line', name: 'line', label: 'x + y = c', closed: false, cMin: -2, cMax: 6, cStep: 0.1, c0: 2, s0: -1.5,
    g: (x, y) => x + y, grad: () => [1, 1],
    point: (s, c) => [c / 2 + s / R2, c / 2 - s / R2], dpds: () => [1 / R2, -1 / R2],
    sRange: (c) => {
      const lo = Math.max(XR[0] + MARGIN - c / 2, c / 2 - (YR[1] - MARGIN));
      const hi = Math.min(XR[1] - MARGIN - c / 2, c / 2 - (YR[0] + MARGIN));
      return [round1(lo * R2, true), round1(hi * R2, false)];
    },
    project: (x, y) => (x - y) / R2 },
  { key: 'circle', name: 'circle', label: 'x² + y² = c', closed: true, cMin: 0.25, cMax: 9, cStep: 0.05, c0: 5, s0: 20,
    g: (x, y) => x * x + y * y, grad: (x, y) => [2 * x, 2 * y],
    point: (s, c) => { const r = Math.sqrt(c), a = (s * Math.PI) / 180; return [r * Math.cos(a), r * Math.sin(a)]; },
    dpds: (s, c) => { const r = Math.sqrt(c), a = (s * Math.PI) / 180; return [-r * Math.sin(a), r * Math.cos(a)]; },
    sRange: () => [0, 360],
    project: (x, y) => ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360 },
  { key: 'ellipse', name: 'ellipse', label: 'x²/4 + y² = c', closed: true, cMin: 0.25, cMax: 4, cStep: 0.05, c0: 2, s0: 20,
    g: (x, y) => x * x / 4 + y * y, grad: (x, y) => [x / 2, 2 * y],
    point: (s, c) => { const r = Math.sqrt(c), a = (s * Math.PI) / 180; return [2 * r * Math.cos(a), r * Math.sin(a)]; },
    dpds: (s, c) => { const r = Math.sqrt(c), a = (s * Math.PI) / 180; return [-2 * r * Math.sin(a), r * Math.cos(a)]; },
    sRange: () => [0, 360],
    project: (x, y) => ((Math.atan2(y, x / 2) * 180) / Math.PI + 360) % 360 },
];

export type LPoint = { s: number; x: number; y: number; f: number; kind: 'min' | 'max' };
export type Sol = { pts: LPoint[]; flat: boolean; fmin: number; fmax: number };

/** The Lagrange points of f on the curve g = c: the places where the slope of f along the curve is zero. */
export function solve(o: Obj, k: Con, c: number): Sol {
  const [lo, hi] = k.sRange(c);
  const n = k.closed ? 720 : 600;
  const sAt = (i: number) => lo + ((hi - lo) * i) / n;
  const h = (s: number) => { const [x, y] = k.point(s, c); const [a, b] = o.grad(x, y); const [dx, dy] = k.dpds(s, c); return a * dx + b * dy; };
  const f = (s: number) => { const [x, y] = k.point(s, c); return o.f(x, y); };
  const hs: number[] = [];
  let fmin = Infinity, fmax = -Infinity, hmax = 0;
  for (let i = 0; i <= n; i++) {
    const s = sAt(i);
    hs.push(h(s));
    const v = f(s);
    if (v < fmin) fmin = v;
    if (v > fmax) fmax = v;
    hmax = Math.max(hmax, Math.abs(hs[i]));
  }
  const flat = hmax < 1e-9;
  const pts: LPoint[] = [];
  if (!flat) {
    for (let i = 0; i < n; i++) {
      const a = hs[i], b = hs[i + 1];
      let kind: 'min' | 'max' | null = null;
      if (a < 0 && b >= 0) kind = 'min';
      else if (a > 0 && b <= 0) kind = 'max';
      if (!kind) continue;
      let l = sAt(i), r = sAt(i + 1);
      for (let it = 0; it < 50; it++) { const m = (l + r) / 2; if ((h(m) < 0) === (a < 0)) l = m; else r = m; }
      const s = (l + r) / 2;
      const [x, y] = k.point(s, c);
      pts.push({ s: k.closed ? s % 360 : s, x, y, f: o.f(x, y), kind });
    }
  }
  return { pts, flat, fmin, fmax };
}

/** The best Lagrange point for the goal (null when there is none, or when every point ties). */
export function best(sol: Sol, goal: 'min' | 'max'): LPoint | null {
  const c = sol.pts.filter((p) => p.kind === goal);
  if (!c.length) return null;
  return c.reduce((a, b) => ((goal === 'min' ? b.f < a.f : b.f > a.f) ? b : a));
}

/** λ in ∇f = λ∇g (the least-squares ratio; exact when the two are parallel). Null when ∇g is zero. */
export function ratio(gf: V2, gg: V2): number | null {
  const d = gg[0] * gg[0] + gg[1] * gg[1];
  if (d < 1e-12) return null;
  return (gf[0] * gg[0] + gf[1] * gg[1]) / d;
}

/** Angle between two vectors in degrees (0 to 180), or null when either is (nearly) zero. */
export function angleBetween(a: V2, b: V2): number | null {
  const na = Math.hypot(a[0], a[1]), nb = Math.hypot(b[0], b[1]);
  if (na < 1e-9 || nb < 1e-9) return null;
  const c = Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1]) / (na * nb)));
  return (Math.acos(c) * 180) / Math.PI;
}

export type Ineq =
  | { kind: 'inactive'; x: number; y: number; V: number; mu: number }
  | { kind: 'active'; x: number; y: number; V: number; mu: number; s: number; tie: boolean }
  | { kind: 'unbounded' };

/** minimise f over the region g(x, y) <= c. */
export function solveIneq(o: Obj, k: Con, c: number): Ineq {
  if (o.umin && k.g(o.umin[0], o.umin[1]) <= c + 1e-12) return { kind: 'inactive', x: o.umin[0], y: o.umin[1], V: o.f(o.umin[0], o.umin[1]), mu: 0 };
  if (!k.closed && !o.umin) return { kind: 'unbounded' };
  const sol = solve(o, k, c);
  if (sol.flat) {
    const [x, y] = k.point(0, c);
    return { kind: 'active', x, y, V: o.f(x, y), mu: NaN, s: 0, tie: true };
  }
  const p = best(sol, 'min');
  if (!p) return { kind: 'unbounded' };
  const lam = ratio(o.grad(p.x, p.y), k.grad(p.x, p.y));
  return { kind: 'active', x: p.x, y: p.y, V: p.f, mu: lam === null ? NaN : -lam, s: p.s, tie: false };
}

const gridCache = new Map<string, Grid>();
export function gridOf(o: Obj): Grid {
  let g = gridCache.get(o.key);
  if (!g) { g = makeGrid(o.f, XR, YR); gridCache.set(o.key, g); }
  return g;
}
