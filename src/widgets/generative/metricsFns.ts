// P8.15: the metric explainer. Real data is a fixed mixture of three 2-D Gaussian clusters. A "generator" makes 300 points
// from shipped standard-normal draws (so every setting gives the same points in every browser). Each metric below is
// computed in plain TypeScript and the test compares it with NumPy (scripts/p8-15-metrics.py made metricsData.ts).
import data from './metricsData';

export type Pt = [number, number];
export const MUS = data.mus as Pt[];
export const COVS = data.covs as [[number, number], [number, number]][];
export const TRAIN = data.train as Pt[];
export const TEST = data.test as Pt[];
export const Z = data.z as Pt[];
export const K_NEIGHBOURS = 3;
export const BANDWIDTH = 0.35;
const LN2 = Math.log(2);

type Mat = [[number, number], [number, number]];
const chol = (c: Mat): [[number, number], [number, number]] => {
  const l11 = Math.sqrt(c[0][0]);
  const l21 = c[1][0] / l11;
  return [[l11, 0], [l21, Math.sqrt(c[1][1] - l21 * l21)]];
};
const LS = COVS.map(chol);

export type Setting = { modes: number; spread: number; shift: number; copy: boolean };
export const HONEST: Setting = { modes: 3, spread: 1, shift: 0, copy: false };

export function generate(s: Setting): Pt[] {
  if (s.copy) return TRAIN.map((p) => [p[0], p[1]] as Pt);
  return Z.map((z, i) => {
    const k = i % s.modes;
    const L = LS[k];
    return [MUS[k][0] + s.spread * (L[0][0] * z[0]) + s.shift, MUS[k][1] + s.spread * (L[1][0] * z[0] + L[1][1] * z[1])] as Pt;
  });
}

export function meanCov(p: Pt[]) {
  const n = p.length;
  let mx = 0, my = 0;
  for (const q of p) { mx += q[0]; my += q[1]; }
  mx /= n; my /= n;
  let sxx = 0, sxy = 0, syy = 0;
  for (const q of p) { const a = q[0] - mx, b = q[1] - my; sxx += a * a; sxy += a * b; syy += b * b; }
  const d = n - 1; // like np.cov
  return { m: [mx, my] as Pt, c: [[sxx / d, sxy / d], [sxy / d, syy / d]] as Mat };
}

const det = (c: Mat) => c[0][0] * c[1][1] - c[0][1] * c[1][0];
const trProd = (a: Mat, b: Mat) => a[0][0] * b[0][0] + a[0][1] * b[1][0] + a[1][0] * b[0][1] + a[1][1] * b[1][1];

/** Frechet distance between two 2-D Gaussians. For 2x2 matrices Tr (A B)^(1/2) = sqrt(Tr(AB) + 2 sqrt(det A det B)). */
export function frechet(m1: Pt, c1: Mat, m2: Pt, c2: Mat): number {
  const dm = (m1[0] - m2[0]) ** 2 + (m1[1] - m2[1]) ** 2;
  const t = trProd(c1, c2) + 2 * Math.sqrt(Math.max(0, det(c1) * det(c2)));
  return dm + c1[0][0] + c1[1][1] + c2[0][0] + c2[1][1] - 2 * Math.sqrt(Math.max(0, t));
}

function kthRadius(p: Pt[], k: number): Float64Array {
  const n = p.length;
  const r = new Float64Array(n);
  const row = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) row[j] = Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1]);
    row.sort();
    r[i] = row[k];
  }
  return r;
}
function coveredShare(points: Pt[], ref: Pt[], radius: Float64Array): number {
  let inside = 0;
  for (const q of points) {
    for (let j = 0; j < ref.length; j++) {
      if (Math.hypot(q[0] - ref[j][0], q[1] - ref[j][1]) <= radius[j]) { inside++; break; }
    }
  }
  return inside / points.length;
}
/** Kynkaanniemi et al. 2019: precision = share of generated points inside the real k-NN balls; recall the reverse. */
export function precisionRecall(real: Pt[], gen: Pt[], k = K_NEIGHBOURS) {
  return { precision: coveredShare(gen, real, kthRadius(real, k)), recall: coveredShare(real, gen, kthRadius(gen, k)) };
}

/** A fixed "classifier": the posterior over the three true clusters (equal priors). Toy Inception score. */
export function toyInception(x: Pt[]): number {
  const n = x.length;
  const inv = COVS.map((c) => { const d = det(c); return [[c[1][1] / d, -c[0][1] / d], [-c[1][0] / d, c[0][0] / d]]; });
  const logdet = COVS.map((c) => Math.log(det(c)));
  const P = x.map((q) => {
    const ll = [0, 1, 2].map((k) => {
      const a = q[0] - MUS[k][0], b = q[1] - MUS[k][1];
      return -0.5 * (a * (inv[k][0][0] * a + inv[k][0][1] * b) + b * (inv[k][1][0] * a + inv[k][1][1] * b)) - 0.5 * logdet[k];
    });
    const mx = Math.max(...ll);
    const e = ll.map((v) => Math.exp(v - mx));
    const s = e[0] + e[1] + e[2];
    return e.map((v) => v / s);
  });
  const py = [0, 1, 2].map((k) => P.reduce((a, p) => a + p[k], 0) / n);
  let kl = 0;
  for (const p of P) for (let k = 0; k < 3; k++) if (p[k] > 1e-300) kl += p[k] * Math.log(p[k] / py[k]);
  return Math.exp(kl / n);
}

/** Average log density (nats) of held-out points under a Gaussian kernel density estimate of the generated points. */
export function kdeLogLik(gen: Pt[], held: Pt[], h = BANDWIDTH): number {
  const lg = Math.log(gen.length);
  const c = Math.log(2 * Math.PI * h * h);
  let total = 0;
  const lp = new Float64Array(gen.length);
  for (const q of held) {
    let mx = -Infinity;
    for (let j = 0; j < gen.length; j++) {
      const a = q[0] - gen[j][0], b = q[1] - gen[j][1];
      lp[j] = -(a * a + b * b) / (2 * h * h) - c;
      if (lp[j] > mx) mx = lp[j];
    }
    let s = 0;
    for (let j = 0; j < gen.length; j++) s += Math.exp(lp[j] - mx);
    total += mx + Math.log(s) - lg;
  }
  return total / held.length;
}
export const bitsPerDim = (logLikNats: number, dims = 2) => -logLikNats / (dims * LN2);

export function medianNearest(a: Pt[], ref: Pt[]): number {
  const d = a.map((q) => { let m = Infinity; for (const r of ref) { const v = Math.hypot(q[0] - r[0], q[1] - r[1]); if (v < m) m = v; } return m; }).sort((x, y) => x - y);
  const n = d.length;
  return n % 2 ? d[(n - 1) / 2] : (d[n / 2 - 1] + d[n / 2]) / 2;
}

export type Metrics = { fd: number; precision: number; recall: number; is: number; bpd: number; nn: number };
export function evaluate(gen: Pt[]): Metrics {
  const r = meanCov(TEST), g = meanCov(gen);
  const pr = precisionRecall(TEST, gen);
  return {
    fd: frechet(r.m, r.c, g.m, g.c),
    precision: pr.precision,
    recall: pr.recall,
    is: toyInception(gen),
    bpd: bitsPerDim(kdeLogLik(gen, TEST)),
    nn: medianNearest(gen, TRAIN),
  };
}

let base: Metrics | null = null;
export const baseline = () => (base ??= evaluate(generate(HONEST)));
/** What fresh real data scores: the held-out points' own median distance to the training points. */
export const realNearest = () => medianNearest(TEST, TRAIN);

/** Ellipse (nsd standard deviations along each principal axis) as a list of points. */
export function ellipse(m: Pt, c: Mat, nsd = 2, steps = 48): Pt[] {
  const tr = c[0][0] + c[1][1];
  const dt = det(c);
  const disc = Math.sqrt(Math.max(0, (tr * tr) / 4 - dt));
  const l1 = tr / 2 + disc, l2 = Math.max(0, tr / 2 - disc);
  const th = 0.5 * Math.atan2(2 * c[0][1], c[0][0] - c[1][1]);
  const out: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (2 * Math.PI * i) / steps;
    const a = nsd * Math.sqrt(l1) * Math.cos(t), b = nsd * Math.sqrt(l2) * Math.sin(t);
    out.push([m[0] + a * Math.cos(th) - b * Math.sin(th), m[1] + a * Math.sin(th) + b * Math.cos(th)]);
  }
  return out;
}

export type Flag = { key: string; text: string; dir: 'up' | 'down' };
/** Which metrics have clearly left their honest-generator values. */
export function flags(m: Metrics): Flag[] {
  const b = baseline();
  const out: Flag[] = [];
  if (m.fd > 3 * b.fd + 0.3) out.push({ key: 'fd', text: 'Fréchet distance rose', dir: 'up' });
  if (m.precision < b.precision - 0.08) out.push({ key: 'precision', text: 'precision fell', dir: 'down' });
  if (m.recall < b.recall - 0.08) out.push({ key: 'recall', text: 'recall fell', dir: 'down' });
  if (m.is < b.is - 0.15) out.push({ key: 'is', text: 'toy Inception score fell', dir: 'down' });
  if (m.bpd > b.bpd + 0.4) out.push({ key: 'bpd', text: 'held-out bits per dimension rose', dir: 'up' });
  if (m.nn < 0.3 * realNearest()) out.push({ key: 'nn', text: 'samples sit on training points', dir: 'down' });
  return out;
}
