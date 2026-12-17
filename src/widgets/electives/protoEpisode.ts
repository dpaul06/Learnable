// P11.6: prototypical-network arithmetic for the "Prototypes in embedding space" widget.
// Everything here is plain TypeScript; tests/P11.6.spec.ts compares it with the NumPy reference (tests/data/P11.6-reference.json).
import { EPISODES, type Episode } from './protoEpisodeData';

export { EPISODES };
export type { Episode };
export type Pt = [number, number];

export const WAY = 3;
export const SHOTS = 5; // support points stored per class (K = 1 uses the first, K = 5 uses all)
export const NQ = 5; // query points per class
export const BOX = 6; // the plot shows [-6, 6] in both directions
export const CLASS_NAMES = ['A', 'B', 'C'];

/** Prototype of every class: the mean of its first k support points (Snell et al., Equation 1). */
export function prototypes(support: number[][][], k: number): Pt[] {
  return support.map((cls) => {
    let x = 0, y = 0;
    for (let i = 0; i < k; i++) { x += cls[i][0]; y += cls[i][1]; }
    return [x / k, y / k] as Pt;
  });
}

export const sqDist = (a: ArrayLike<number>, b: ArrayLike<number>) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;

/** Squared Euclidean distance from a query to every prototype. */
export const distances = (q: ArrayLike<number>, protos: Pt[]) => protos.map((p) => sqDist(q, p));

/** Nearest prototype (the first one wins a tie). */
export function classify(q: ArrayLike<number>, protos: Pt[]): number {
  const d = distances(q, protos);
  let best = 0;
  for (let i = 1; i < d.length; i++) if (d[i] < d[best]) best = i;
  return best;
}

/** Softmax over negative squared distances (Snell et al., Equation 2), computed stably. */
export function classProbs(q: ArrayLike<number>, protos: Pt[]): number[] {
  const d = distances(q, protos);
  const m = Math.min(...d);
  const e = d.map((v) => Math.exp(-(v - m)));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / s);
}

/** Correct and total queries when every query is sent to its nearest prototype. */
export function accuracy(support: number[][][], query: number[][][], k: number) {
  const P = prototypes(support, k);
  let correct = 0, total = 0;
  query.forEach((cls, c) => cls.forEach((q) => { total++; if (classify(q, P) === c) correct++; }));
  return { correct, total };
}

/** Clip a convex polygon to the half-plane a·x + b·y <= c (Sutherland–Hodgman, one edge). */
function clip(poly: Pt[], a: number, b: number, c: number): Pt[] {
  const out: Pt[] = [];
  const inside = (p: Pt) => a * p[0] + b * p[1] <= c + 1e-12;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const ip = inside(p), iq = inside(q);
    if (ip) out.push(p);
    if (ip !== iq) {
      const fp = a * p[0] + b * p[1] - c, fq = a * q[0] + b * q[1] - c;
      const t = fp / (fp - fq);
      out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
    }
  }
  return out;
}

/** Decision regions: the set of points whose nearest prototype is i, as a polygon inside [-box, box]^2. */
export function regions(protos: Pt[], box = BOX): Pt[][] {
  return protos.map((p, i) => {
    let poly: Pt[] = [[-box, -box], [box, -box], [box, box], [-box, box]];
    protos.forEach((r, j) => {
      if (j === i || poly.length === 0) return;
      const a = 2 * (r[0] - p[0]), b = 2 * (r[1] - p[1]);
      if (a === 0 && b === 0) { if (j < i) poly = []; return; } // identical prototypes: the lower index wins every tie
      poly = clip(poly, a, b, r[0] ** 2 + r[1] ** 2 - p[0] ** 2 - p[1] ** 2);
    });
    return poly;
  });
}

/** The same rule written as a linear model: score_k = w_k·x + b_k with w_k = 2 c_k and b_k = -|c_k|^2 (Equation 8). */
export function linearScores(q: ArrayLike<number>, protos: Pt[]): number[] {
  return protos.map((c) => 2 * (c[0] * q[0] + c[1] * q[1]) - (c[0] ** 2 + c[1] ** 2));
}

export const deepCopy = (s: number[][][]) => s.map((cls) => cls.map((p) => [p[0], p[1]]));
