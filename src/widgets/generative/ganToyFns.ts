// P8.4: a tiny 1-D GAN that trains in the browser. The generator G maps a noise number z to a sample x; the discriminator D
// maps x to the probability "real". Both are 1 -> H -> 1 networks with tanh hidden units, trained with Adam (beta1 = 0.5).
// Everything is seeded, so the same settings give the same run. The page widget (GanToyTrainer.svelte) only draws it.

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Math.exp, Math.log and Math.tanh are allowed to differ in the last digit between browsers, and a GAN run is chaotic, so those
// differences can grow into different runs. The training code therefore uses the three functions below, which only add, multiply,
// divide and round (all exactly specified for doubles): the same settings then give the same run in every browser.
const LN2 = 0.6931471805599453;
export function dexp(x: number): number {
  if (x < -700) return 0;
  if (x > 700) x = 700;
  const k = Math.round(x / LN2);
  const r = x - k * LN2;
  let term = 1, sum = 1;
  for (let n = 1; n <= 14; n++) { term *= r / n; sum += term; }
  let p = 1, base = k < 0 ? 0.5 : 2;
  for (let e = Math.abs(k); e > 0; e = Math.floor(e / 2)) { if (e % 2 === 1) p *= base; base *= base; }
  return sum * p;
}
export function dlog(x: number): number {
  let e = 0;
  while (x >= 1.4142135623730951) { x *= 0.5; e++; }
  while (x < 0.7071067811865476) { x *= 2; e--; }
  const s = (x - 1) / (x + 1), s2 = s * s;
  let term = s, sum = 0;
  for (let n = 1; n <= 29; n += 2) { sum += term / n; term *= s2; }
  return 2 * sum + e * LN2;
}
export function dtanh(x: number): number {
  if (x > 20) return 1;
  if (x < -20) return -1;
  const e = dexp(2 * x);
  return (e - 1) / (e + 1);
}
export function gauss(u: () => number): number {
  return normQuantile(Math.min(1 - 1e-12, Math.max(1e-12, u())));
}

/** The real data: an equal mixture of two Gaussians. */
export const MU = [-1.5, 1.5];
export const SD = 0.4;
export const X_LO = -5.5;
export const X_HI = 5.5;
export const HID = 12;
export const BATCH = 64;
export const KDE_N = 600; // fixed noise values used to draw the generated density
export const KDE_BW = 0.13;
export const GRID = 161;

export function realPdf(x: number): number {
  let s = 0;
  for (const m of MU) s += Math.exp(-0.5 * ((x - m) / SD) ** 2) / (SD * Math.sqrt(2 * Math.PI));
  return s / MU.length;
}
export function sampleReal(u: () => number): number {
  return MU[u() < 0.5 ? 0 : 1] + SD * gauss(u);
}

const sigmoid = (a: number) => { const e = dexp(-Math.abs(a)); return a >= 0 ? 1 / (1 + e) : e / (1 + e); };

class Mlp {
  n: number;
  p: Float64Array; // [W1 (n), b1 (n), W2 (n), b2]
  g: Float64Array;
  m: Float64Array;
  v: Float64Array;
  t = 0;
  b1t = 1;
  b2t = 1;
  constructor(n: number, init: (i: number) => number) {
    this.n = n;
    const size = 3 * n + 1;
    this.p = new Float64Array(size);
    this.g = new Float64Array(size);
    this.m = new Float64Array(size);
    this.v = new Float64Array(size);
    for (let i = 0; i < size; i++) this.p[i] = init(i);
  }
  forward(x: number, h: Float64Array): number {
    const n = this.n, p = this.p;
    let out = p[3 * n];
    for (let j = 0; j < n; j++) {
      const hj = dtanh(p[j] * x + p[n + j]);
      h[j] = hj;
      out += p[2 * n + j] * hj;
    }
    return out;
  }
  /** Add the gradient of the loss for one example; returns d loss / d x. */
  backward(x: number, h: Float64Array, dout: number): number {
    const n = this.n, p = this.p, g = this.g;
    g[3 * n] += dout;
    let dx = 0;
    for (let j = 0; j < n; j++) {
      g[2 * n + j] += dout * h[j];
      const da = dout * p[2 * n + j] * (1 - h[j] * h[j]);
      g[n + j] += da;
      g[j] += da * x;
      dx += da * p[j];
    }
    return dx;
  }
  zero() { this.g.fill(0); }
  adam(lr: number) {
    const b1 = 0.5, b2 = 0.999, eps = 1e-8;
    this.t++;
    this.b1t *= b1;
    this.b2t *= b2;
    const c1 = 1 - this.b1t, c2 = 1 - this.b2t;
    for (let i = 0; i < this.p.length; i++) {
      const gi = this.g[i];
      this.m[i] = b1 * this.m[i] + (1 - b1) * gi;
      this.v[i] = b2 * this.v[i] + (1 - b2) * gi * gi;
      this.p[i] -= (lr * (this.m[i] / c1)) / (Math.sqrt(this.v[i] / c2) + eps);
    }
  }
}

export type Settings = { lrD: number; lrG: number; k: number; saturating: boolean; seed: number };
export type Snapshot = {
  step: number;
  dLoss: number;
  gLoss: number;
};

export class ToyGan {
  s: Settings;
  G!: Mlp;
  D!: Mlp;
  rnd!: () => number;
  step = 0;
  hist: Snapshot[] = [];
  zFixed: Float64Array;
  hG = new Float64Array(HID);
  hD = new Float64Array(HID);
  last!: Snapshot;
  constructor(s: Settings) {
    this.s = { ...s };
    this.zFixed = new Float64Array(KDE_N);
    for (let i = 0; i < KDE_N; i++) this.zFixed[i] = normQuantile((i + 0.5) / KDE_N);
    this.reset();
  }
  reset() {
    this.rnd = rng(this.s.seed * 7919 + 17);
    const r = this.rnd;
    const n = HID;
    // G: hidden weights N(0,1), output weights small, so G starts as one narrow blob
    this.G = new Mlp(n, (i) => (i < n ? gauss(r) : i < 2 * n ? 0.5 * gauss(r) : i < 3 * n ? 0.3 * gauss(r) : 0));
    this.D = new Mlp(n, (i) => (i < n ? gauss(r) : i < 2 * n ? 0.5 * gauss(r) : i < 3 * n ? 0.5 * gauss(r) : 0));
    this.step = 0;
    this.hist = [];
    this.last = { step: 0, dLoss: 2 * Math.LN2, gLoss: Math.LN2 };
    this.hist.push(this.last);
  }
  /** One training iteration: k discriminator updates, then one generator update. */
  iterate() {
    const { k, lrD, lrG, saturating } = this.s;
    const m = BATCH, r = this.rnd;
    let dLoss = 0;
    for (let i = 0; i < k; i++) {
      this.D.zero();
      dLoss = 0;
      for (let b = 0; b < m; b++) {
        const xr = sampleReal(r);
        const pr = sigmoid(this.D.forward(xr, this.hD));
        dLoss -= dlog(Math.max(pr, 1e-12));
        this.D.backward(xr, this.hD, -(1 - pr) / m);
        const xf = this.G.forward(gauss(r), this.hG);
        const pf = sigmoid(this.D.forward(xf, this.hD));
        dLoss -= dlog(Math.max(1 - pf, 1e-12));
        this.D.backward(xf, this.hD, pf / m);
      }
      this.D.adam(lrD);
      dLoss /= m;
    }
    this.G.zero();
    let gLoss = 0;
    const hGcopy = new Float64Array(HID);
    for (let b = 0; b < m; b++) {
      const z = gauss(r);
      const xf = this.G.forward(z, this.hG);
      hGcopy.set(this.hG);
      const pf = sigmoid(this.D.forward(xf, this.hD));
      // non-saturating: minimise -log D ; saturating: minimise log(1 - D)
      let dl: number;
      if (saturating) { gLoss += dlog(Math.max(1 - pf, 1e-12)); dl = -pf / m; }
      else { gLoss -= dlog(Math.max(pf, 1e-12)); dl = -(1 - pf) / m; }
      this.D.zero(); // only the input gradient of D is needed here
      const dx = this.D.backward(xf, this.hD, dl);
      this.G.backward(z, hGcopy, dx);
    }
    this.G.adam(lrG);
    gLoss /= m;
    this.step++;
    this.last = { step: this.step, dLoss, gLoss };
    this.hist.push(this.last);
  }
  /** Mean D(x) on fixed real samples and mean D(G(z)) on fixed noise values: a readout that does not depend on the training noise. */
  means(): { dReal: number; dFake: number } {
    let dr = 0, df = 0;
    const n = 100;
    for (let i = 0; i < n; i++) {
      const q = (i + 0.5) / n;
      const xr = MU[i % 2] + SD * normQuantile(q);
      dr += sigmoid(this.D.forward(xr, this.hD));
      df += sigmoid(this.D.forward(this.G.forward(normQuantile(q), this.hG), this.hD));
    }
    return { dReal: dr / n, dFake: df / n };
  }
  /** Samples G(z) for the fixed noise values. */
  samples(): Float64Array {
    const out = new Float64Array(KDE_N);
    for (let i = 0; i < KDE_N; i++) out[i] = this.G.forward(this.zFixed[i], this.hG);
    return out;
  }
  /** Real density, generated density (kernel estimate), D(x) and the optimal D* on the grid. */
  curves(): { x: Float64Array; real: Float64Array; gen: Float64Array; d: Float64Array; best: Float64Array } {
    const xs = new Float64Array(GRID), real = new Float64Array(GRID), gen = new Float64Array(GRID), d = new Float64Array(GRID), best = new Float64Array(GRID);
    const s = this.samples();
    const c = 1 / (KDE_N * KDE_BW * Math.sqrt(2 * Math.PI));
    for (let i = 0; i < GRID; i++) {
      const x = X_LO + ((X_HI - X_LO) * i) / (GRID - 1);
      xs[i] = x;
      real[i] = realPdf(x);
      let a = 0;
      for (let j = 0; j < KDE_N; j++) { const u = (x - s[j]) / KDE_BW; a += Math.exp(-0.5 * u * u); }
      gen[i] = a * c;
      d[i] = sigmoid(this.D.forward(x, this.hD));
      best[i] = real[i] + gen[i] > 1e-9 ? real[i] / (real[i] + gen[i]) : NaN;
    }
    return { x: xs, real, gen, d, best };
  }
  /** Share of generated samples on the left of zero (the left peak is at -1.5). */
  leftShare(): number {
    const s = this.samples();
    let c = 0;
    for (let i = 0; i < s.length; i++) if (s[i] < 0) c++;
    return c / s.length;
  }
}

/** Inverse normal CDF (Acklam's approximation); used for fixed, evenly spread noise values. */
export function normQuantile(p: number): number {
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  if (p < pl) { const q = Math.sqrt(-2 * dlog(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - pl) { const q = Math.sqrt(-2 * dlog(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  const q = p - 0.5, r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
