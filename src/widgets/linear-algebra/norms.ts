// P1.B4: p-norms for 2-D vectors, and the outline of the unit ball.
export type V = { x: number; y: number };

/** The p-"norm" of (x, y). p = Infinity gives the max norm. For p below 1 it is not a true norm. */
export function pnorm(v: V, p: number): number {
  const ax = Math.abs(v.x), ay = Math.abs(v.y);
  if (p === Infinity) return Math.max(ax, ay);
  if (p === 1) return ax + ay;
  if (p === 2) return Math.hypot(ax, ay);
  // Factor out the larger entry so a huge p cannot overflow.
  const m = Math.max(ax, ay);
  if (m === 0) return 0;
  return m * ((ax / m) ** p + (ay / m) ** p) ** (1 / p);
}

/** Points on the curve {v : pnorm(v, p) = r}, as a closed polygon. */
export function ballPoints(p: number, r = 1): V[] {
  if (p === 1) return [{ x: r, y: 0 }, { x: 0, y: r }, { x: -r, y: 0 }, { x: 0, y: -r }];
  if (p === Infinity) return [{ x: r, y: r }, { x: -r, y: r }, { x: -r, y: -r }, { x: r, y: -r }];
  const out: V[] = [];
  const N = 360;
  for (let i = 0; i < N; i++) {
    const t = (i / N) * 2 * Math.PI;
    const d = { x: Math.cos(t), y: Math.sin(t) };
    const k = r / pnorm(d, p);
    out.push({ x: d.x * k, y: d.y * k });
  }
  return out;
}
