// Jensen–Shannon divergence and Wasserstein-1 distance between two 1-D Gaussians
// N(0, sigma^2) and N(theta, sigma^2), computed on a fixed grid (the same grid and the
// same rules as the NumPy cell on the lesson page, so the numbers agree).

export const GRID_LO = -14;
export const GRID_HI = 14;
export const GRID_N = 2801;

const xs: number[] = Array.from({ length: GRID_N }, (_, i) => GRID_LO + ((GRID_HI - GRID_LO) * i) / (GRID_N - 1));
const dx = xs[1] - xs[0];

function gauss(x: number, m: number, s: number): number {
  const z = (x - m) / s;
  return Math.exp(-0.5 * z * z) / (s * Math.sqrt(2 * Math.PI));
}

function trapz(f: number[]): number {
  let t = 0;
  for (let i = 0; i < f.length - 1; i++) t += 0.5 * (f[i] + f[i + 1]);
  return t * dx;
}

export type Dists = { js: number; w1: number };

/** JS (in nats) and W1 for N(0, s^2) and N(theta, s^2). */
export function distances(theta: number, sigma: number): Dists {
  const n = xs.length;
  const a = new Array<number>(n);
  const b = new Array<number>(n);
  const klPart = new Array<number>(n);
  const cdfGap = new Array<number>(n);
  let Fa = 0;
  let Fb = 0;
  for (let i = 0; i < n; i++) {
    const p = gauss(xs[i], 0, sigma);
    const q = gauss(xs[i], theta, sigma);
    a[i] = p;
    b[i] = q;
    const m = 0.5 * (p + q);
    const tp = p > 0 ? p * Math.log(Math.max(p, 1e-300) / Math.max(m, 1e-300)) : 0;
    const tq = q > 0 ? q * Math.log(Math.max(q, 1e-300) / Math.max(m, 1e-300)) : 0;
    klPart[i] = 0.5 * tp + 0.5 * tq;
    Fa += p * dx;
    Fb += q * dx;
    cdfGap[i] = Math.abs(Fa - Fb);
  }
  return { js: trapz(klPart), w1: trapz(cdfGap) };
}

/** Numerical slope of JS with respect to theta (central difference, h = 0.01). */
export function jsSlope(theta: number, sigma: number, h = 0.01): number {
  return (distances(theta + h, sigma).js - distances(theta - h, sigma).js) / (2 * h);
}

export const LN2 = Math.LN2;
