// Eigenvalues and eigen-directions of a real 2x2 matrix [[a, b], [c, d]], for the P1.B12 widgets.
// The classification uses a scale-aware tolerance: the discriminant (a - d)^2 + 4bc is compared with
// 1e-9 times the size of the matrix, so values that are exactly 0 on paper are treated as 0 despite
// rounding, while sliders on a 0.01 grid (smallest real discriminant about 1e-4) are never confused.

export type V = { x: number; y: number };
export type Dir = { lam: number; u: V };
export type Eig = {
  /** two distinct real eigenvalues, one repeated real eigenvalue (one direction), a scalar matrix (every direction), or a complex pair */
  kind: 'two' | 'repeated' | 'scalar' | 'complex';
  tr: number;
  det: number;
  s2: number;
  /** real eigenvalues, larger first; for a complex pair both hold the real part */
  lam1: number;
  lam2: number;
  /** imaginary part (positive) of a complex pair, else 0 */
  im: number;
  /** unit eigenvectors (with a fixed sign convention): two, one, or none */
  dirs: Dir[];
};

function nullDir(a: number, b: number, c: number, d: number, lam: number): V | null {
  // (A - lam I) v = 0: the vector (b, lam - a) is perpendicular to row 1, (lam - d, c) to row 2.
  const c1 = { x: b, y: lam - a };
  const c2 = { x: lam - d, y: c };
  const n1 = Math.hypot(c1.x, c1.y);
  const n2 = Math.hypot(c2.x, c2.y);
  const n = Math.max(n1, n2);
  if (n < 1e-12) return null;
  const best = n1 >= n2 ? c1 : c2;
  let u = { x: best.x / n, y: best.y / n };
  if (u.x < -1e-12 || (Math.abs(u.x) <= 1e-12 && u.y < 0)) u = { x: -u.x, y: -u.y };
  return u;
}

export function eigen2(a: number, b: number, c: number, d: number): Eig {
  const tr = a + d;
  const det = a * d - b * c;
  const s2 = a * a + b * b + c * c + d * d;
  const disc = (a - d) * (a - d) + 4 * b * c;
  const tol = 1e-9 * s2;
  if (disc < -tol) {
    return { kind: 'complex', tr, det, s2, lam1: tr / 2, lam2: tr / 2, im: Math.sqrt(-disc) / 2, dirs: [] };
  }
  if (disc <= tol) {
    const lam = tr / 2;
    if (Math.abs(b) <= 1e-9 && Math.abs(c) <= 1e-9 && Math.abs(a - d) <= 1e-9) {
      return { kind: 'scalar', tr, det, s2, lam1: lam, lam2: lam, im: 0, dirs: [] };
    }
    const u = nullDir(a, b, c, d, lam);
    return { kind: 'repeated', tr, det, s2, lam1: lam, lam2: lam, im: 0, dirs: u ? [{ lam, u }] : [] };
  }
  // two distinct real eigenvalues; the small one is found as det / big, which avoids cancellation
  const sq = Math.sqrt(disc);
  const big = (tr + (tr >= 0 ? sq : -sq)) / 2;
  const small = big === 0 ? 0 : det / big;
  const lam1 = Math.max(big, small);
  const lam2 = Math.min(big, small);
  const dirs: Dir[] = [];
  for (const lam of [lam1, lam2]) {
    const u = nullDir(a, b, c, d, lam);
    if (u) dirs.push({ lam, u });
  }
  return { kind: 'two', tr, det, s2, lam1, lam2, im: 0, dirs };
}

/** the eigenvector scaled so that its largest entry has size 1, e.g. (1, 1), (1, -1), (1, 0.5) */
export function pretty(u: V): V {
  const m = Math.max(Math.abs(u.x), Math.abs(u.y));
  return { x: u.x / m, y: u.y / m };
}

/** a number with up to 4 significant digits and a real minus sign */
export const g = (v: number) => (Math.abs(v) < 1e-12 ? '0' : String(+v.toPrecision(4)).replace('-', '−'));

/** the sine of the angle between v and the line along u (u is a unit vector); 0 when v is on the line */
export const sinTo = (v: V, u: V) => {
  const l = Math.hypot(v.x, v.y);
  return l < 1e-12 ? 0 : Math.abs(v.x * u.y - v.y * u.x) / l;
};

/** 3 significant digits, for labels inside plots */
export const g3 = (v: number) => (Math.abs(v) < 1e-12 ? '0' : String(+v.toPrecision(3)).replace('-', '−'));
