// P3.A3: pure helpers for the polynomial-degree widget. No Svelte here so tests and scripts can import them.
// Data: a made-up set. The true curve is sin(2πx) on [0, 1]; every target gets Gaussian noise with spread SIGMA.
// Fitting: least squares with the columns 1, t, t², … where t = 2x − 1 (x is centred and scaled to [−1, 1]),
// solved by Householder QR (never by the normal equations, which square the condition number).

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SIGMA = 0.3;
export const N_POOL = 40; // training pool; the "few points" setting uses the first N_FEW of them
export const N_FEW = 10;
export const N_TEST = 30;
export const trueCurve = (x: number) => Math.sin(2 * Math.PI * x);

export type Pt = [number, number];
export type Dataset = { seed: number; train: Pt[]; test: Pt[] };

export function makeDataset(seed: number): Dataset {
  const rnd = mulberry32(seed);
  const gauss = () => {
    const u = 1 - rnd();
    const v = rnd();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  // The first N_FEW points are spread out (one per tenth of the x-range, jittered); the rest are uniform at random.
  const xs = Array.from({ length: N_POOL }, (_, i) => (i < N_FEW ? (i + rnd()) / N_FEW : rnd()));
  const train: Pt[] = xs.map((x) => [x, trueCurve(x) + SIGMA * gauss()]);
  const xt = Array.from({ length: N_TEST }, () => rnd());
  const test: Pt[] = xt.map((x) => [x, trueCurve(x) + SIGMA * gauss()]);
  return { seed, train, test };
}

export const toT = (x: number) => 2 * x - 1;

/** Least squares for the columns 1, t, …, t^d by Householder QR. Needs at least d + 1 points (and distinct t). */
export function polyfit(pts: Pt[], d: number): number[] {
  const n = pts.length;
  const m = d + 1;
  if (n < m) throw new Error('need at least degree + 1 points');
  const A = pts.map(([x]) => {
    const t = toT(x);
    return Array.from({ length: m }, (_, j) => t ** j);
  });
  const b = pts.map(([, y]) => y);
  for (let k = 0; k < m; k++) {
    let norm = 0;
    for (let i = k; i < n; i++) norm += A[i][k] * A[i][k];
    norm = Math.sqrt(norm);
    if (norm === 0) continue;
    const alpha = A[k][k] > 0 ? -norm : norm;
    const v = new Array(n).fill(0);
    for (let i = k; i < n; i++) v[i] = A[i][k];
    v[k] -= alpha;
    let vv = 0;
    for (let i = k; i < n; i++) vv += v[i] * v[i];
    if (vv === 0) continue;
    for (let j = k; j < m; j++) {
      let s = 0;
      for (let i = k; i < n; i++) s += v[i] * A[i][j];
      const f = (2 * s) / vv;
      for (let i = k; i < n; i++) A[i][j] -= f * v[i];
    }
    let s = 0;
    for (let i = k; i < n; i++) s += v[i] * b[i];
    const f = (2 * s) / vv;
    for (let i = k; i < n; i++) b[i] -= f * v[i];
  }
  const w = new Array(m).fill(0);
  for (let k = m - 1; k >= 0; k--) {
    let s = b[k];
    for (let j = k + 1; j < m; j++) s -= A[k][j] * w[j];
    w[k] = s / A[k][k];
  }
  return w;
}

export function predict(w: number[], x: number): number {
  const t = toT(x);
  let s = 0;
  for (let j = w.length - 1; j >= 0; j--) s = s * t + w[j]; // Horner
  return s;
}

export const mse = (w: number[], pts: Pt[]) => pts.reduce((a, [x, y]) => a + (predict(w, x) - y) ** 2, 0) / pts.length;

/** Split a curve sampled at (xs, ys) into pieces that lie inside [lo, hi], cutting exactly at the edges. */
export function clipCurve(xs: number[], ys: number[], lo: number, hi: number): Pt[][] {
  const pieces: Pt[][] = [];
  let cur: Pt[] = [];
  const inside = (y: number) => y >= lo && y <= hi;
  const edge = (x0: number, y0: number, x1: number, y1: number, e: number): Pt => [x0 + ((e - y0) / (y1 - y0)) * (x1 - x0), e];
  for (let i = 0; i < xs.length; i++) {
    const p: Pt = [xs[i], ys[i]];
    if (i === 0) { if (inside(p[1])) cur.push(p); continue; }
    const q: Pt = [xs[i - 1], ys[i - 1]];
    const pin = inside(p[1]);
    const qin = inside(q[1]);
    if (pin && qin) cur.push(p);
    else if (qin && !pin) {
      cur.push(edge(q[0], q[1], p[0], p[1], p[1] > hi ? hi : lo));
      pieces.push(cur); cur = [];
    } else if (!qin && pin) {
      cur = [edge(q[0], q[1], p[0], p[1], q[1] > hi ? hi : lo), p];
    } else if ((q[1] > hi && p[1] < lo) || (q[1] < lo && p[1] > hi)) {
      const a = edge(q[0], q[1], p[0], p[1], q[1] > hi ? hi : lo);
      const b = edge(q[0], q[1], p[0], p[1], q[1] > hi ? lo : hi);
      pieces.push([a, b]);
    }
  }
  if (cur.length > 1) pieces.push(cur);
  return pieces.filter((c) => c.length > 1);
}
