// P3.A6: exact solutions of  minimise L(w) = ½ (w − c)ᵀ A (w − c)  subject to ‖w‖₂ ≤ t  (ridge) or ‖w‖₁ ≤ t  (lasso).
// c is the unconstrained minimum; A is a symmetric positive definite 2×2 matrix (the loss's curvature).

export type V2 = [number, number];
export interface Shape { key: string; name: string; a1: number; a2: number; deg: number; text: string }

// A = R diag(a1, a2) Rᵀ with R a rotation by `deg` degrees. a1 acts along the direction (cos, sin).
export const SHAPES: Shape[] = [
  { key: 'round', name: 'Round', a1: 1, a2: 1, deg: 0, text: 'A = I (round contours)' },
  { key: 'tall', name: 'Stretched', a1: 4, a2: 0.6, deg: 20, text: 'curvatures 4 and 0.6, turned by 20°' },
  { key: 'tilt', name: 'Narrow and tilted', a1: 8, a2: 0.5, deg: 135, text: 'curvatures 8 and 0.5, turned by 135°' },
];

export type M2 = [number, number, number, number]; // a, b, b, d as [a, b, c, d] row-major of a 2×2: [[a, b], [c, d]]

export function matrixOf(s: Shape): M2 {
  const r = (s.deg * Math.PI) / 180, c = Math.cos(r), n = Math.sin(r);
  // R diag(a1,a2) Rᵀ
  const a = c * c * s.a1 + n * n * s.a2;
  const b = c * n * (s.a1 - s.a2);
  const d = n * n * s.a1 + c * c * s.a2;
  return [a, b, b, d];
}

export const mulA = (A: M2, v: V2): V2 => [A[0] * v[0] + A[1] * v[1], A[2] * v[0] + A[3] * v[1]];
export function loss(A: M2, c: V2, w: V2): number {
  const u: V2 = [w[0] - c[0], w[1] - c[1]];
  const Au = mulA(A, u);
  return 0.5 * (u[0] * Au[0] + u[1] * Au[1]);
}

export interface Sol { w: V2; lambda: number; active: boolean }

/** Ridge: the point of the disc ‖w‖ ≤ t with the lowest loss, and the matching penalty μ in L + (μ/2)‖w‖². */
export function solveL2(A: M2, c: V2, t: number): Sol {
  const nc = Math.hypot(c[0], c[1]);
  if (nc <= t || nc === 0) return { w: [c[0], c[1]], lambda: 0, active: false };
  // w(μ) = (A + μI)⁻¹ A c; its length falls from ‖c‖ (μ = 0) to 0 (μ → ∞)
  const w = (mu: number): V2 => {
    const m: M2 = [A[0] + mu, A[1], A[2], A[3] + mu];
    const det = m[0] * m[3] - m[1] * m[2];
    const r = mulA(A, c);
    return [(m[3] * r[0] - m[1] * r[1]) / det, (-m[2] * r[0] + m[0] * r[1]) / det];
  };
  let lo = 0, hi = 1;
  while (Math.hypot(...w(hi)) > t) hi *= 2;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (Math.hypot(...w(mid)) > t) lo = mid; else hi = mid;
  }
  const mu = (lo + hi) / 2;
  return { w: w(mu), lambda: mu, active: true };
}

/** Lasso: the point of the diamond ‖w‖₁ ≤ t with the lowest loss, and the matching λ in L + λ‖w‖₁. */
export function solveL1(A: M2, c: V2, t: number): Sol {
  if (Math.abs(c[0]) + Math.abs(c[1]) <= t) return { w: [c[0], c[1]], lambda: 0, active: false };
  let best: V2 = [0, 0], bl = Infinity;
  for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) {
    // the edge from (0, s2 t) to (s1 t, 0): w = p + a q with a in [0, t]
    const p: V2 = [0, s2 * t], q: V2 = [s1, -s2];
    const Aq = mulA(A, q);
    const den = q[0] * Aq[0] + q[1] * Aq[1];
    const Ap = mulA(A, [p[0] - c[0], p[1] - c[1]]);
    let a = -(q[0] * Ap[0] + q[1] * Ap[1]) / den;
    a = Math.min(t, Math.max(0, a));
    const w: V2 = [p[0] + a * q[0], p[1] + a * q[1]];
    const l = loss(A, c, w);
    if (l < bl) { bl = l; best = w; }
  }
  const g = mulA(A, [best[0] - c[0], best[1] - c[1]]);
  return { w: best, lambda: Math.max(Math.abs(g[0]), Math.abs(g[1])), active: true };
}

/** Points of the contour L(w) = level (an ellipse centred at c). */
export function contourPoints(A: M2, c: V2, level: number, n = 90): V2[] {
  // eigen-decomposition of the symmetric A
  const tr = A[0] + A[3], det = A[0] * A[3] - A[1] * A[2];
  const disc = Math.sqrt(Math.max(0, (tr * tr) / 4 - det));
  const l1 = tr / 2 + disc, l2 = tr / 2 - disc;
  const ang = 0.5 * Math.atan2(2 * A[1], A[0] - A[3]);
  const e1: V2 = [Math.cos(ang), Math.sin(ang)], e2: V2 = [-Math.sin(ang), Math.cos(ang)];
  const r1 = Math.sqrt((2 * level) / l1), r2 = Math.sqrt((2 * level) / l2);
  const out: V2[] = [];
  for (let i = 0; i <= n; i++) {
    const th = (2 * Math.PI * i) / n;
    const u = r1 * Math.cos(th), v = r2 * Math.sin(th);
    out.push([c[0] + u * e1[0] + v * e2[0], c[1] + u * e1[1] + v * e2[1]]);
  }
  return out;
}
