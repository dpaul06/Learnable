// P3.C3: the maths behind the PCA widget (centre, optionally standardize, project on a line through the origin).
import { PCA_DATA } from './pcaData';

export type PcaPreset = { label: string; xName: string; yName: string; xUnit: string; yUnit: string; note: string };
export const PCA_PRESETS: Record<string, PcaPreset> = {
  elongated: { label: 'Elongated cloud', xName: 'feature 1', yName: 'feature 2', xUnit: '', yUnit: '', note: 'One direction is much longer than the other.' },
  round: { label: 'Round cloud', xName: 'feature 1', yName: 'feature 2', xUnit: '', yUnit: '', note: 'The two spreads are almost equal, so every direction is almost tied.' },
  units: { label: 'Unequal units', xName: 'height', yName: 'weight', xUnit: 'cm', yUnit: 'kg', note: 'Two features in different units.' },
};

export type Pt = [number, number];
export const mean2 = (p: Pt[]): Pt => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];

/** The data of a preset, centred; with standardize each column is also divided by its sample standard deviation (N − 1). */
export function prepare(key: string, standardize: boolean): Pt[] {
  const raw = PCA_DATA[key];
  const m = mean2(raw);
  let c: Pt[] = raw.map((q) => [q[0] - m[0], q[1] - m[1]]);
  if (standardize) {
    const n1 = c.length - 1;
    const sx = Math.sqrt(c.reduce((s, q) => s + q[0] * q[0], 0) / n1);
    const sy = Math.sqrt(c.reduce((s, q) => s + q[1] * q[1], 0) / n1);
    c = c.map((q) => [q[0] / sx, q[1] / sy]);
  }
  return c;
}

/** Sample covariance matrix entries of centred points (divide by N − 1). */
export function cov(c: Pt[]) {
  const n1 = c.length - 1;
  return {
    sxx: c.reduce((s, q) => s + q[0] * q[0], 0) / n1,
    sxy: c.reduce((s, q) => s + q[0] * q[1], 0) / n1,
    syy: c.reduce((s, q) => s + q[1] * q[1], 0) / n1,
  };
}

/** Eigenvalues (l1 ≥ l2) and the angle of the first eigenvector in degrees, in [0, 180). */
export function pcaOf(c: Pt[]) {
  const { sxx, sxy, syy } = cov(c);
  const tr = sxx + syy;
  const half = Math.hypot((sxx - syy) / 2, sxy);
  const l1 = tr / 2 + half;
  const l2 = Math.max(0, tr / 2 - half);
  let ang = (0.5 * Math.atan2(2 * sxy, sxx - syy) * 180) / Math.PI;
  ang = ((ang % 180) + 180) % 180;
  return { l1, l2, total: tr, angle: ang, tie: half < 1e-9 * Math.max(1, tr) };
}

/** Variance of the projections onto the line at angle θ (degrees) and the mean squared perpendicular distance (both ÷ (N − 1)). */
export function projStats(c: Pt[], thetaDeg: number) {
  const t = (thetaDeg * Math.PI) / 180;
  const ux = Math.cos(t), uy = Math.sin(t);
  const n1 = c.length - 1;
  let vp = 0, vt = 0;
  for (const q of c) {
    const s = q[0] * ux + q[1] * uy;
    vp += s * s;
    vt += q[0] * q[0] + q[1] * q[1];
  }
  const proj = vp / n1;
  return { proj, perp: Math.max(0, vt / n1 - proj), total: vt / n1 };
}

/** A tidy half-width for a square plot that holds every point. */
export function halfRange(c: Pt[], standardize: boolean): number {
  const m = Math.max(...c.map((q) => Math.max(Math.abs(q[0]), Math.abs(q[1]))));
  const step = standardize ? 0.5 : m > 12 ? 5 : 1;
  return Math.ceil((m * 1.18) / step) * step;
}
