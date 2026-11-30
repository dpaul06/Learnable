// Helpers shared by the P1.A1 widgets.

/** SVG path for y = f(x) sampled over [x0, x1]. Undefined points (NaN, ±∞) break the line. Huge values are clamped so the path stays valid. */
export function curvePath(
  f: (x: number) => number,
  x0: number,
  x1: number,
  sx: (x: number) => number,
  sy: (y: number) => number,
  n = 300,
  limit = 1e4,
): string {
  let d = '';
  let pen = false;
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const y = f(x);
    if (!Number.isFinite(y)) { pen = false; continue; }
    const yy = Math.max(-limit, Math.min(limit, y));
    d += `${pen ? 'L' : 'M'}${sx(x).toFixed(1)},${sy(yy).toFixed(1)}`;
    pen = true;
  }
  return d;
}

/** Wrap negative numbers in parentheses, so "3 × (−2)" reads correctly. */
export const paren = (s: string) => (s.startsWith('−') ? `(${s})` : s);

/** " + 3" or " − 3" for a signed term in a formula. */
export const signed = (s: string) => (s.startsWith('−') ? ` − ${s.slice(1)}` : ` + ${s}`);
