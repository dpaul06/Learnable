// P4.23: a made-up validation-accuracy map over two hyperparameters (both scaled to 0..1), and three ways to search it.
// tests/data/P4.23-reference.py is the NumPy version of everything in this file.
import { mulberry32 } from '../probability/dice';

export type MapKind = 'one' | 'both';
export type Pt = { u: number; v: number; round?: 1 | 2 };

/** The peak of the map: u is the (scaled log) learning rate, v the (scaled log) weight decay. */
export const US = 0.43;
export const VS = 0.65;
export const BUDGETS = [4, 9, 16, 25, 36, 49, 64];
export const REPS = 200;
export const HALF = 0.15; // half-width of the zoom box in coarse-to-fine search
export const ACC_LO = 0.5;
export const ACC_HI = 0.92;

/** Validation accuracy at (u, v). 'one': a narrow peak in u and a weak effect of v. 'both': a round peak. */
export function objective(kind: MapKind, u: number, v: number): number {
  if (kind === 'one') return 0.5 + 0.42 * Math.exp(-((u - US) ** 2) / (2 * 0.09 ** 2)) * (1 - 0.3 * (v - VS) ** 2);
  return 0.5 + 0.42 * Math.exp(-((u - US) ** 2 + (v - VS) ** 2) / (2 * 0.2 ** 2));
}

/** k by k grid with k = sqrt(n), at the centres of k equal cells along each axis. */
export function gridPoints(n: number): Pt[] {
  const k = Math.round(Math.sqrt(n));
  const out: Pt[] = [];
  for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) out.push({ u: (i + 0.5) / k, v: (j + 0.5) / k });
  return out;
}

/** n points drawn uniformly from the square (u first, then v), seeded. */
export function randomPoints(n: number, seed: number): Pt[] {
  const r = mulberry32(seed);
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) { const u = r(); const v = r(); out.push({ u, v }); }
  return out;
}

export function bestOf(kind: MapKind, pts: Pt[]): { value: number; index: number } {
  let index = 0, value = -Infinity;
  pts.forEach((p, i) => { const a = objective(kind, p.u, p.v); if (a > value) { value = a; index = i; } });
  return { value, index };
}

/** Coarse-to-fine: half the budget (rounded up) at random over the square, then the rest at random in a box
 *  of half-width HALF around the best point so far (clipped to the square). */
export function coarseFinePoints(kind: MapKind, n: number, seed: number): Pt[] {
  const r = mulberry32(seed);
  const n1 = Math.ceil(n / 2);
  const pts: Pt[] = [];
  for (let i = 0; i < n1; i++) { const u = r(); const v = r(); pts.push({ u, v, round: 1 }); }
  const b = pts[bestOf(kind, pts).index];
  const ulo = Math.max(0, b.u - HALF), uhi = Math.min(1, b.u + HALF);
  const vlo = Math.max(0, b.v - HALF), vhi = Math.min(1, b.v + HALF);
  for (let i = 0; i < n - n1; i++) { const u = ulo + (uhi - ulo) * r(); const v = vlo + (vhi - vlo) * r(); pts.push({ u, v, round: 2 }); }
  return pts;
}

export type Stats = { grid: number; random: number; cf: number; randBeatsGrid: number; cfBeatsGrid: number };

/** The same search repeated with seeds 1..REPS: mean best accuracy of random and coarse-to-fine search. */
export function repeatStats(kind: MapKind, n: number, reps = REPS): Stats {
  const grid = bestOf(kind, gridPoints(n)).value;
  let sr = 0, sc = 0, br = 0, bc = 0;
  for (let s = 1; s <= reps; s++) {
    const r = bestOf(kind, randomPoints(n, s)).value;
    const c = bestOf(kind, coarseFinePoints(kind, n, s)).value;
    sr += r; sc += c; if (r > grid) br++; if (c > grid) bc++;
  }
  return { grid, random: sr / reps, cf: sc / reps, randBeatsGrid: br / reps, cfBeatsGrid: bc / reps };
}

/** Number of distinct values of u (or v) among the points. */
export function distinct(pts: Pt[], axis: 'u' | 'v'): number {
  return new Set(pts.map((p) => p[axis].toFixed(9))).size;
}

/** Axis values: u maps to a learning rate 1e-4 .. 1e-1, v to a weight decay 1e-6 .. 1e-2 (both log scale). */
export const lrOf = (u: number) => 10 ** (-4 + 3 * u);
export const wdOf = (v: number) => 10 ** (-6 + 4 * v);
