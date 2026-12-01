// P1.E4: numerical KL divergence between a two-peak target p and a single Gaussian q, in both directions.
// All logs are natural (nats). Densities are handled as log-densities so that nothing underflows into NaN.

export type Target = { d: number; w: number; c: number }; // peak separation, weight of the left peak, spread of each peak
export const NGRID = 6000; // intervals; the trapezoid rule uses NGRID + 1 points
export const MU_MIN = -8;
export const MU_MAX = 8;
export const SIGMA_MIN = 0.3;
export const SIGMA_MAX = 8;
export const VIEW: [number, number] = [-14, 14];
const LN_SQRT_2PI = 0.5 * Math.log(2 * Math.PI);

export const PRESETS = [
  { key: 'two', name: 'Two peaks', t: { d: 6, w: 0.6, c: 1 } },
  { key: 'equal', name: 'Equal peaks', t: { d: 6, w: 0.5, c: 1 } },
  { key: 'far', name: 'Far apart', t: { d: 9, w: 0.5, c: 1 } },
  { key: 'near', name: 'Overlapping', t: { d: 2, w: 0.5, c: 1 } },
  { key: 'dom', name: 'One small peak', t: { d: 6, w: 0.9, c: 1 } },
] as const;
export type PresetKey = (typeof PRESETS)[number]['key'];

/** log N(x; mu, s^2) */
export const logNormal = (x: number, mu: number, s: number) => -0.5 * ((x - mu) / s) ** 2 - Math.log(s) - LN_SQRT_2PI;

/** log p(x) for the two-peak target, by log-sum-exp (finite for every finite x). */
export function logP(t: Target, x: number): number {
  const a = Math.log(t.w) + logNormal(x, -t.d / 2, t.c);
  const b = Math.log(1 - t.w) + logNormal(x, t.d / 2, t.c);
  const m = Math.max(a, b);
  return m + Math.log(Math.exp(a - m) + Math.exp(b - m));
}

/** Mean and standard deviation of p (for a mixture: the mixture's own mean and variance). */
export function momentsOf(t: Target): { mean: number; sd: number } {
  const m1 = -t.d / 2;
  const m2 = t.d / 2;
  const mean = t.w * m1 + (1 - t.w) * m2;
  const variance = t.c * t.c + t.w * (1 - t.w) * t.d * t.d;
  return { mean, sd: Math.sqrt(variance) };
}

const clampQ = (mu: number, s: number) => ({
  mu: Math.min(30, Math.max(-30, mu)),
  s: Math.min(30, Math.max(0.05, s)),
});

/** Integration interval: at least 8 standard deviations beyond both curves. */
export function intervalFor(t: Target, mu: number, s: number): [number, number] {
  return [Math.min(-t.d / 2 - 8 * t.c, mu - 8 * s), Math.max(t.d / 2 + 8 * t.c, mu + 8 * s)];
}

export type KLResult = { fwd: number; rev: number; pOver: number; qOver: number };
const LOW = 0.05; // "q is much smaller than p" means q < LOW * p, and the other way round

/**
 * KL(p||q) and KL(q||p) by the trapezoid rule on NGRID + 1 evenly spaced points.
 * Also returns the share of p's mass where q < 0.05 p (pOver) and the share of q's mass where p < 0.05 q (qOver).
 */
export function klBoth(t: Target, muIn: number, sIn: number, n = NGRID): KLResult {
  const { mu, s } = clampQ(muIn, sIn);
  const [lo, hi] = intervalFor(t, mu, s);
  const h = (hi - lo) / n;
  let fwd = 0, rev = 0, pOver = 0, qOver = 0;
  for (let i = 0; i <= n; i++) {
    const x = lo + i * h;
    const wt = i === 0 || i === n ? 0.5 : 1;
    const lp = logP(t, x);
    const lq = logNormal(x, mu, s);
    const diff = lp - lq;
    const pd = Math.exp(lp);
    const qd = Math.exp(lq);
    if (pd > 0) fwd += wt * pd * diff;
    if (qd > 0) rev -= wt * qd * diff;
    if (diff > -Math.log(LOW) + 0) pOver += wt * pd; // q < LOW * p
    if (-diff > -Math.log(LOW)) qOver += wt * qd; // p < LOW * q
  }
  const fin = (v: number) => (Number.isFinite(v) ? Math.max(0, v * h) : 0);
  return { fwd: fin(fwd), rev: fin(rev), pOver: Math.min(1, pOver * h), qOver: Math.min(1, qOver * h) };
}

/** Best Gaussian for the forward direction: the mean and standard deviation of p (moment matching). */
export const forwardBest = (t: Target) => {
  const m = momentsOf(t);
  return { mu: m.mean, sigma: m.sd };
};

export type Optimum = { mu: number; sigma: number; rev: number; fwd: number };

/** Nelder-Mead in (mu, ln sigma) on the reverse KL. */
function nelderMead(f: (a: number, b: number) => number, x0: [number, number], step: [number, number], iters = 160): [number, number] {
  let pts: [number, number][] = [x0, [x0[0] + step[0], x0[1]], [x0[0], x0[1] + step[1]]];
  let vals = pts.map((p) => f(p[0], p[1]));
  for (let it = 0; it < iters; it++) {
    const order = [0, 1, 2].sort((i, j) => vals[i] - vals[j]);
    pts = order.map((i) => pts[i]);
    vals = order.map((i) => vals[i]);
    if (Math.abs(vals[2] - vals[0]) < 1e-11 && Math.hypot(pts[2][0] - pts[0][0], pts[2][1] - pts[0][1]) < 1e-6) break;
    const cx = (pts[0][0] + pts[1][0]) / 2;
    const cy = (pts[0][1] + pts[1][1]) / 2;
    const refl: [number, number] = [cx + (cx - pts[2][0]), cy + (cy - pts[2][1])];
    const fr = f(refl[0], refl[1]);
    if (fr < vals[0]) {
      const ex: [number, number] = [cx + 2 * (cx - pts[2][0]), cy + 2 * (cy - pts[2][1])];
      const fe = f(ex[0], ex[1]);
      if (fe < fr) { pts[2] = ex; vals[2] = fe; } else { pts[2] = refl; vals[2] = fr; }
    } else if (fr < vals[1]) {
      pts[2] = refl; vals[2] = fr;
    } else {
      const con: [number, number] = fr < vals[2]
        ? [cx + 0.5 * (refl[0] - cx), cy + 0.5 * (refl[1] - cy)]
        : [cx + 0.5 * (pts[2][0] - cx), cy + 0.5 * (pts[2][1] - cy)];
      const fc = f(con[0], con[1]);
      if (fc < Math.min(fr, vals[2])) { pts[2] = con; vals[2] = fc; }
      else {
        for (let i = 1; i < 3; i++) {
          pts[i] = [pts[0][0] + 0.5 * (pts[i][0] - pts[0][0]), pts[0][1] + 0.5 * (pts[i][1] - pts[0][1])];
          vals[i] = f(pts[i][0], pts[i][1]);
        }
      }
    }
  }
  const best = vals.indexOf(Math.min(...vals));
  return pts[best];
}

/**
 * Local optima of the reverse KL over (mu, sigma), found by Nelder-Mead from three starts
 * (each peak, and the forward optimum). Each result is checked to be a local minimum on a small
 * ring of neighbours; duplicates are merged. The list is sorted by reverse KL, so the first one is the best found.
 */
export function reverseOptima(t: Target): Optimum[] {
  const mom = momentsOf(t);
  const f = (a: number, b: number) => klBoth(t, a, Math.exp(b), 2400).rev;
  const starts: [number, number][] = [
    [-t.d / 2, Math.log(t.c)],
    [t.d / 2, Math.log(t.c)],
    [mom.mean, Math.log(mom.sd)],
  ];
  const found: Optimum[] = [];
  for (const st of starts) {
    const [a, b] = nelderMead(f, st, [0.4, 0.15]);
    const mu = Math.min(MU_MAX, Math.max(MU_MIN, a));
    const sigma = Math.min(SIGMA_MAX, Math.max(SIGMA_MIN, Math.exp(b)));
    const v = f(mu, Math.log(sigma));
    // a local minimum: no neighbour on a ring is lower
    let isMin = true;
    for (let k = 0; k < 8 && isMin; k++) {
      const ang = (k * Math.PI) / 4;
      if (f(mu + 0.05 * Math.cos(ang), Math.log(sigma) + 0.03 * Math.sin(ang)) < v - 1e-9) isMin = false;
    }
    if (!isMin) continue;
    if (found.some((o) => Math.abs(o.mu - mu) < 0.08 && Math.abs(Math.log(o.sigma / sigma)) < 0.06)) continue;
    const full = klBoth(t, mu, sigma);
    found.push({ mu, sigma, rev: full.rev, fwd: full.fwd });
  }
  return found.sort((x, y) => x.rev - y.rev);
}

/** Closed form KL(N(m1, s1^2) || N(m2, s2^2)) in nats. */
export const klGaussians = (m1: number, s1: number, m2: number, s2: number) =>
  Math.log(s2 / s1) + (s1 * s1 + (m1 - m2) ** 2) / (2 * s2 * s2) - 0.5;

/** Points for the plots: x, p, q, forward integrand p ln(p/q), reverse integrand q ln(q/p). */
export function curves(t: Target, mu: number, s: number, lo: number, hi: number, n = 280) {
  const x: number[] = [], p: number[] = [], q: number[] = [], fw: number[] = [], rv: number[] = [];
  for (let i = 0; i <= n; i++) {
    const xx = lo + ((hi - lo) * i) / n;
    const lp = logP(t, xx);
    const lq = logNormal(xx, mu, s);
    const pd = Math.exp(lp), qd = Math.exp(lq);
    x.push(xx); p.push(pd); q.push(qd);
    const a = pd > 0 ? pd * (lp - lq) : 0;
    const b = qd > 0 ? qd * (lq - lp) : 0;
    fw.push(Number.isFinite(a) ? a : 0);
    rv.push(Number.isFinite(b) ? b : 0);
  }
  return { x, p, q, fw, rv };
}

/** Number to show: no NaN, readable when huge. */
export function showNat(x: number): string {
  if (!Number.isFinite(x)) return 'very large';
  if (x >= 1e5) return 'over 100000';
  if (x >= 100) return String(Math.round(x));
  if (x >= 10) return x.toFixed(1);
  if (x === 0) return '0';
  return String(+x.toPrecision(3));
}
