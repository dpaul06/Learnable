// P4.1: pure helpers for the perceptron widgets (no DOM), so the numbers can be checked in tests.

/** The four corners of the unit square, in the order used by every gate in the lesson. */
export const CORNERS: [number, number][] = [
  [0, 0],
  [0, 1],
  [1, 0],
  [1, 1],
];

export type Task = { id: 'and' | 'or' | 'not' | 'xor'; name: string; targets: (0 | 1)[]; w: [number, number]; b: number; note: string };

export const TASKS: Task[] = [
  { id: 'and', name: 'AND', targets: [0, 0, 0, 1], w: [1, 1], b: -1.5, note: 'Fire only when both inputs are 1.' },
  { id: 'or', name: 'OR', targets: [0, 1, 1, 1], w: [1, 1], b: -0.5, note: 'Fire when at least one input is 1.' },
  { id: 'not', name: 'NOT x₁', targets: [1, 1, 0, 0], w: [-1, 0], b: 0.5, note: 'Fire when the first input is 0 (the second input is ignored).' },
  { id: 'xor', name: 'XOR (impossible)', targets: [0, 1, 1, 0], w: [1, 1], b: -0.5, note: 'Fire when exactly one input is 1.' },
];

/** The step activation used by the perceptron: 1 at or above 0, otherwise 0. */
export const step = (z: number): 0 | 1 => (z >= 0 ? 1 : 0);

/** Weighted sum plus bias. Rounded to 12 decimals so that 0.1 + 0.2 style noise cannot flip a tie at z = 0. */
export const score = (w: number[], x: number[], b: number): number => +(w.reduce((s, wi, i) => s + wi * x[i], 0) + b).toFixed(12);

export const norm = (w: number[]): number => Math.hypot(...w);

/** Distance from point x to the line w·x + b = 0 (null when w = 0, where there is no line). */
export function distance(w: [number, number], x: [number, number], b: number): number | null {
  const n = norm(w);
  return n < 1e-9 ? null : Math.abs(score(w, x, b)) / n;
}

/** How many of the four corners get the target output. */
export function countCorrect(w: [number, number], b: number, targets: (0 | 1)[]): number {
  return CORNERS.reduce((c, p, i) => c + (step(score(w, p, b)) === targets[i] ? 1 : 0), 0);
}

type P = [number, number];

/** Clip the rectangle [x0,x1,y0,y1] to the half-plane w·x + b >= 0 ('fire') or <= 0 ('silent'). Returns a polygon. */
export function clipRect(rect: [number, number, number, number], w: [number, number], b: number, keep: 'fire' | 'silent'): P[] {
  const [x0, x1, y0, y1] = rect;
  const sgn = keep === 'fire' ? 1 : -1;
  const f = (p: P) => sgn * (w[0] * p[0] + w[1] * p[1] + b);
  const poly: P[] = [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
  const out: P[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const c = poly[(i + 1) % poly.length];
    const fa = f(a);
    const fc = f(c);
    if (fa >= 0) out.push(a);
    if (fa >= 0 !== fc >= 0) {
      const t = fa / (fa - fc);
      out.push([a[0] + t * (c[0] - a[0]), a[1] + t * (c[1] - a[1])]);
    }
  }
  return out;
}

/** The part of the line w·x + b = 0 that lies inside the rectangle, as two end points (null if there is none or w = 0). */
export function lineInRect(rect: [number, number, number, number], w: [number, number], b: number): [P, P] | null {
  if (norm(w) < 1e-9) return null;
  const [x0, x1, y0, y1] = rect;
  const pts: P[] = [];
  const add = (p: P) => {
    if (p[0] >= x0 - 1e-9 && p[0] <= x1 + 1e-9 && p[1] >= y0 - 1e-9 && p[1] <= y1 + 1e-9 && !pts.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-9)) pts.push(p);
  };
  if (Math.abs(w[1]) > 1e-9) {
    add([x0, -(b + w[0] * x0) / w[1]]);
    add([x1, -(b + w[0] * x1) / w[1]]);
  }
  if (Math.abs(w[0]) > 1e-9) {
    add([-(b + w[1] * y0) / w[0], y0]);
    add([-(b + w[1] * y1) / w[0], y1]);
  }
  return pts.length >= 2 ? [pts[0], pts[1]] : null;
}

/** Foot of the perpendicular from p onto the line w·x + b = 0 (null when w = 0). */
export function foot(w: [number, number], b: number, p: P): P | null {
  const n2 = w[0] * w[0] + w[1] * w[1];
  if (n2 < 1e-12) return null;
  const k = (w[0] * p[0] + w[1] * p[1] + b) / n2;
  return [p[0] - k * w[0], p[1] - k * w[1]];
}
