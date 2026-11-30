// P1.C5: functions of two inputs with their exact gradients, and contour lines (marching squares).
import { lossP02, lossW, lossB } from './surfaces';

export type Map2 = {
  key: string;
  name: string;                 // button label
  label: string;                // f(x, y) = ...
  gradText: string;             // the gradient as a formula
  vx: string;                   // input names
  vy: string;
  vf: string;                   // output name (f or the loss)
  f: (x: number, y: number) => number;
  grad: (x: number, y: number) => [number, number];
  xr: [number, number];         // the region shown
  yr: [number, number];
  levels: number[];             // evenly spaced contour levels
  levelsText: string;
  x0: number;                   // starting point
  y0: number;
  gref: number;                 // typical gradient length (sets the drawn arrow length)
  eta: number;                  // starting learning rate for the descent step
  flat?: [number, number];      // a point where the gradient is zero
  flatKind?: string;
};

const range = (a: number, b: number, s: number) => {
  const out: number[] = [];
  for (let v = a; v <= b + 1e-9; v += s) out.push(+v.toFixed(6));
  return out;
};

export const MAPS: Map2[] = [
  {
    key: 'bowl', name: 'round bowl', label: 'f(x, y) = x² + y²', gradText: '∇f = (2x, 2y)', vx: 'x', vy: 'y', vf: 'f',
    f: (x, y) => x * x + y * y, grad: (x, y) => [2 * x, 2 * y],
    xr: [-3, 3], yr: [-3, 3], levels: range(1, 9, 1), levelsText: 'f = 1, 2, 3, …, 9',
    x0: 1.5, y0: 1, gref: Math.hypot(3, 2), eta: 0.25, flat: [0, 0], flatKind: 'the bottom of the bowl',
  },
  {
    key: 'stretched', name: 'stretched bowl', label: 'f(x, y) = x² + 10y²', gradText: '∇f = (2x, 20y)', vx: 'x', vy: 'y', vf: 'f',
    f: (x, y) => x * x + 10 * y * y, grad: (x, y) => [2 * x, 20 * y],
    xr: [-3.5, 3.5], yr: [-2, 2], levels: range(4, 40, 4), levelsText: 'f = 4, 8, 12, …, 40',
    x0: 1, y0: 1, gref: Math.hypot(2, 20), eta: 0.095, flat: [0, 0], flatKind: 'the bottom of the bowl',
  },
  {
    key: 'saddle', name: 'saddle', label: 'f(x, y) = x² − y²', gradText: '∇f = (2x, −2y)', vx: 'x', vy: 'y', vf: 'f',
    f: (x, y) => x * x - y * y, grad: (x, y) => [2 * x, -2 * y],
    xr: [-3, 3], yr: [-3, 3], levels: range(-8, 8, 2), levelsText: 'f = −8, −6, …, 6, 8',
    x0: 1, y0: 1, gref: Math.hypot(2, 2), eta: 0.1, flat: [0, 0], flatKind: 'the saddle point',
  },
  {
    key: 'plane', name: 'tilted plane', label: 'f(x, y) = x − y/2', gradText: '∇f = (1, −1/2)', vx: 'x', vy: 'y', vf: 'f',
    f: (x, y) => x - y / 2, grad: () => [1, -0.5],
    xr: [-3, 3], yr: [-3, 3], levels: range(-4, 4, 1), levelsText: 'f = −4, −3, …, 3, 4',
    x0: 0.5, y0: 0.5, gref: Math.hypot(1, 0.5), eta: 0.5,
  },
  {
    key: 'loss', name: 'loss ℒ(w, b)', label: 'ℒ(w, b) = mean squared error of ŷ = w·x + b (P0.2)', gradText: '∇ℒ = ((28w + 12b − 58)/3, (12w + 6b − 24)/3)', vx: 'w', vy: 'b', vf: 'ℒ',
    f: lossP02, grad: (w, b) => [lossW(w, b), lossB(w, b)],
    xr: [0, 4], yr: [-2, 2], levels: range(2, 38, 4), levelsText: 'ℒ = 2, 6, 10, …, 38',
    x0: 1, y0: 0, gref: Math.hypot(10, 4), eta: 0.05, flat: [2.5, -1], flatKind: 'the best line of P0.2',
  },
];

// ------------------------------------------------------------------ contour lines
export type Seg = [number, number, number, number];
export type Grid = { nx: number; ny: number; x0: number; y0: number; dx: number; dy: number; v: Float64Array };

/** Samples f on a grid of square cells that covers [xr] x [yr] (a little beyond it). The grid is shifted by a tiny
 *  amount so that level sets that run exactly through grid points (such as the cross of the saddle) are not degenerate. */
export function makeGrid(f: (x: number, y: number) => number, xr: [number, number], yr: [number, number], nx = 150): Grid {
  const dx = (xr[1] - xr[0]) / nx;
  const dy = dx;
  const ny = Math.ceil((yr[1] - yr[0]) / dy) + 2;
  const gx0 = xr[0] - dx + 0.0137 * dx;
  const gy0 = yr[0] - dy + 0.0291 * dy;
  const mx = nx + 3;
  const v = new Float64Array(mx * (ny + 1));
  for (let j = 0; j <= ny; j++) for (let i = 0; i < mx; i++) v[j * mx + i] = f(gx0 + i * dx, gy0 + j * dy);
  return { nx: mx - 1, ny, x0: gx0, y0: gy0, dx, dy, v };
}

/** Marching squares: the segments of the level set f = level. Corners with f >= level count as "inside". */
export function contour(g: Grid, level: number): Seg[] {
  const out: Seg[] = [];
  const mx = g.nx + 1;
  for (let j = 0; j < g.ny; j++) {
    for (let i = 0; i < g.nx; i++) {
      const a = g.v[j * mx + i], b = g.v[j * mx + i + 1], c = g.v[(j + 1) * mx + i + 1], d = g.v[(j + 1) * mx + i];
      const ia = a >= level, ib = b >= level, ic = c >= level, id = d >= level;
      if (ia === ib && ib === ic && ic === id) continue;
      const X = g.x0 + i * g.dx, Y = g.y0 + j * g.dy;
      const t = (p: number, q: number) => (level - p) / (q - p);
      // the four edges: 0 bottom (a-b), 1 right (b-c), 2 top (d-c), 3 left (a-d)
      const pts: ([number, number] | null)[] = [
        ia !== ib ? [X + t(a, b) * g.dx, Y] : null,
        ib !== ic ? [X + g.dx, Y + t(b, c) * g.dy] : null,
        id !== ic ? [X + t(d, c) * g.dx, Y + g.dy] : null,
        ia !== id ? [X, Y + t(a, d) * g.dy] : null,
      ];
      const have = pts.map((p, e) => (p ? e : -1)).filter((e) => e >= 0);
      const push = (e1: number, e2: number) => out.push([pts[e1]![0], pts[e1]![1], pts[e2]![0], pts[e2]![1]]);
      if (have.length === 2) push(have[0], have[1]);
      else if (have.length === 4) {
        const centerIn = (a + b + c + d) / 4 >= level;
        const acIn = ia && ic;
        if (acIn === centerIn) { push(0, 1); push(2, 3); } else { push(0, 3); push(1, 2); }
      }
    }
  }
  return out;
}

/** SVG path data (in data coordinates) for a list of segments. */
export function segPath(segs: Seg[]): string {
  const r = (v: number) => (Math.round(v * 1000) / 1000).toString();
  return segs.map((s) => `M${r(s[0])} ${r(s[1])}L${r(s[2])} ${r(s[3])}`).join('');
}

const gridCache = new Map<string, Grid>();
export function gridFor(m: Map2): Grid {
  let g = gridCache.get(m.key);
  if (!g) { g = makeGrid(m.f, m.xr, m.yr); gridCache.set(m.key, g); }
  return g;
}

/** The angle (in degrees, between 0 and 90) between the vector (gx, gy) and the contour line of f through (px, py),
 *  measured on a fine local picture of that line. Returns null when no line is found nearby or the vector is zero. */
export function contourAngle(f: (x: number, y: number) => number, px: number, py: number, gx: number, gy: number, span: number): number | null {
  const gn = Math.hypot(gx, gy);
  if (gn < 1e-12) return null;
  const grid = makeGrid(f, [px - span, px + span], [py - span, py + span], 60);
  const segs = contour(grid, f(px, py));
  let best: Seg | null = null;
  let bd = Infinity;
  for (const s of segs) {
    const vx = s[2] - s[0], vy = s[3] - s[1];
    const l2 = vx * vx + vy * vy;
    if (l2 < 1e-24) continue;
    const t = Math.max(0, Math.min(1, ((px - s[0]) * vx + (py - s[1]) * vy) / l2));
    const d = Math.hypot(s[0] + t * vx - px, s[1] + t * vy - py);
    if (d < bd) { bd = d; best = s; }
  }
  if (!best || bd > span * 0.3) return null;
  const vx = best[2] - best[0], vy = best[3] - best[1];
  const c = Math.min(1, Math.abs(gx * vx + gy * vy) / (gn * Math.hypot(vx, vy)));
  return (Math.acos(c) * 180) / Math.PI;
}

/** Central-difference estimate of the gradient (2 evaluations per input). */
export function numGrad(f: (x: number, y: number) => number, x: number, y: number, h = 1e-5): [number, number] {
  return [(f(x + h, y) - f(x - h, y)) / (2 * h), (f(x, y + h) - f(x, y - h)) / (2 * h)];
}

/** Below this fraction of the typical gradient length the widget does not measure an angle (at or extremely close to a flat spot). */
export const NEAR_FLAT = 0.001;

/** The angle between the gradient and the contour line, measured on a very short piece of the line. The window shrinks
 *  with ‖∇f‖ / (how fast the gradient changes), so the line cannot bend inside it. Null at (near) flat points. */
export function measureAngle(m: Map2, x: number, y: number): number | null {
  const [gx, gy] = m.grad(x, y);
  const gn = Math.hypot(gx, gy);
  if (gn < NEAR_FLAT * m.gref) return null;
  const range = m.xr[1] - m.xr[0];
  const d = 1e-4 * range;
  const [ax, ay] = m.grad(x + d, y), [bx, by] = m.grad(x, y + d);
  const kappa = Math.max(Math.hypot(ax - gx, ay - gy), Math.hypot(bx - gx, by - gy)) / d; // size of the second derivatives
  const span = kappa > 1e-9 ? Math.min(0.06 * range, Math.max(1e-6 * range, (0.003 * gn) / kappa)) : 0.06 * range;
  return contourAngle(m.f, x, y, gx, gy, span);
}
