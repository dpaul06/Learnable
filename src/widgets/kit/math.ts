// Small shared helpers for widgets.

/** "Nice" tick values (1, 2, 5 × 10^k steps) covering [min, max]. */
export function niceTicks(min: number, max: number, target = 6): number[] {
  const span = max - min;
  if (!(span > 0)) return [min];
  const raw = span / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => span / s <= target) ?? 10 * mag;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) out.push(+v.toFixed(10));
  return out;
}

/** Format a number for students: few decimals, no trailing zeros, real minus sign. */
export function fmt(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return n > 0 ? '∞' : n < 0 ? '−∞' : '—';
  const r = Math.abs(n) >= 1e5 ? n.toExponential(1) : String(+n.toFixed(digits));
  return (r === '-0' ? '0' : r).replace('-', '−');
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const snap = (v: number, step: number) => Math.round(v / step) * step;

/** Arrow from (x0,y0) to (x1,y1) in pixels: shortened shaft + triangular head. */
export function arrowGeometry(x0: number, y0: number, x1: number, y1: number, head = 12) {
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return { shaft: { x1: x0, y1: y0, x2: x0, y2: y0 }, head: '' };
  const ux = dx / len, uy = dy / len;
  const h = Math.min(head, len * 0.6);
  const bx = x1 - ux * h, by = y1 - uy * h;
  const w = h * 0.5;
  const headPts = `${x1},${y1} ${bx - uy * w},${by + ux * w} ${bx + uy * w},${by - ux * w}`;
  return { shaft: { x1: x0, y1: y0, x2: bx + ux * 1, y2: by + uy * 1 }, head: headPts };
}
