// P1.D13: models for the "how often are you fooled" widget and the confidence-interval coverage widget,
// kept apart from the Svelte files so tests can check them.
import { mulberry32 } from './dice';

export const BASE = 0.8; // true accuracy of model A
export const M = 1000; // studies per run
export const K_MAX = 20; // comparisons per study, at most
export const N_STEPS = [100, 200, 500, 1000, 2000, 5000, 10000];
export const K_CHOICES = [1, 5, 20];
export const DELTA_STEPS = 11; // slider index 0..10, delta = index * 0.005
export const deltaOf = (i: number) => Math.round(i * 5) / 1000;
export const Z95 = 1.959964; // the usual 1.96 (the decision rule uses 1.96 exactly)
export const ZCUT = 1.96;

// ---------- Gaussian helpers ----------
/** Standard normal CDF (Abramowitz and Stegun 7.1.26 through erf; error below 1.5e-7). */
export function Phi(x: number): number {
  const s = x < 0 ? -1 : 1;
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
  const poly = ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t;
  const erf = 1 - poly * Math.exp(-(x * x) / 2);
  return 0.5 * (1 + s * erf);
}
export const normalPdf = (x: number, mu: number, sd: number) => Math.exp(-0.5 * ((x - mu) / sd) ** 2) / (sd * Math.sqrt(2 * Math.PI));

// ---------- exact binomial draws by inversion ----------
let LF: Float64Array | null = null;
function lnFactorials(n: number): Float64Array {
  if (!LF || LF.length <= n) {
    const size = Math.max(n + 1, 10001);
    const a = new Float64Array(size);
    for (let i = 2; i < size; i++) a[i] = a[i - 1] + Math.log(i);
    LF = a;
  }
  return LF;
}

/** The smallest k with P(Binomial(n, p) <= k) >= u. The mass below mean - 9 sd (under 1e-18) is ignored. */
export function binomQuantile(n: number, p: number, u: number): number {
  if (p <= 0) return 0;
  if (p >= 1) return n;
  const lf = lnFactorials(n);
  let k = Math.max(0, Math.floor(n * p - 9 * Math.sqrt(n * p * (1 - p))));
  let pmf = Math.exp(lf[n] - lf[k] - lf[n - k] + k * Math.log(p) + (n - k) * Math.log(1 - p));
  let cdf = pmf;
  const r = p / (1 - p);
  while (cdf < u && k < n) {
    pmf *= ((n - k) / (k + 1)) * r;
    k++;
    cdf += pmf;
  }
  return k;
}

/** Exact binomial pmf as an array over 0..n. */
export function binomPmf(n: number, p: number): Float64Array {
  const lf = lnFactorials(n);
  const out = new Float64Array(n + 1);
  for (let k = 0; k <= n; k++) {
    if (p <= 0) out[k] = k === 0 ? 1 : 0;
    else if (p >= 1) out[k] = k === n ? 1 : 0;
    else out[k] = Math.exp(lf[n] - lf[k] - lf[n - k] + k * Math.log(p) + (n - k) * Math.log(1 - p));
  }
  return out;
}

// ---------- two-model comparison ----------
/** Standard error of (accuracy of B) - (accuracy of A) on two independent test sets of n examples, true accuracies pa, pb. */
export const seDiff = (n: number, pa: number, pb: number) => Math.sqrt((pa * (1 - pa)) / n + (pb * (1 - pb)) / n);
/** Standard error of the gap under "no difference", using the pooled accuracy pbar (the one the test uses). */
export const seNull = (n: number, pbar: number) => Math.sqrt((2 * pbar * (1 - pbar)) / n);

/** Gaussian-approximation chance that one comparison looks significant (|z| > 1.96): the size at delta = 0, the power otherwise. */
export function theoryReject(n: number, delta: number): number {
  const pa = BASE;
  const pb = BASE + delta;
  const se1 = seDiff(n, pa, pb);
  const se0 = seNull(n, (pa + pb) / 2);
  return Phi((delta - ZCUT * se0) / se1) + Phi((-delta - ZCUT * se0) / se1);
}

/** Chance of at least one significant result among k independent comparisons. */
export const theoryAny = (theta: number, k: number) => 1 - Math.pow(1 - theta, k);

/** Smallest n per model (independent test sets, Gaussian approximation) for a two-sided test at 5% to have the given power. */
export function nForPower(pa: number, pb: number, zBeta: number): number {
  const d = pb - pa;
  return ((ZCUT + zBeta) ** 2 * (pa * (1 - pa) + pb * (1 - pb))) / (d * d);
}

let uCacheSeed = -1;
let uCache: Float64Array = new Float64Array(0);
function uniforms(seed: number): Float64Array {
  if (uCacheSeed !== seed) {
    const rng = mulberry32(Math.imul(seed + 1, 2654435761) >>> 0);
    const a = new Float64Array(M * K_MAX * 2);
    for (let i = 0; i < a.length; i++) a[i] = rng();
    uCache = a;
    uCacheSeed = seed;
  }
  return uCache;
}

export type Sim = {
  n: number;
  k: number;
  delta: number;
  /** observed gap (B minus A) of the first comparison of every study */
  diffs: Float64Array;
  /** 1 when the comparison looks significant: index study * K_MAX + comparison */
  sig: Uint8Array;
  perComparison: number; // share of the M*k comparisons that look significant
  anyStudy: number; // share of the M studies with at least one significant comparison
  meanCount: number; // mean number of significant comparisons per study
};

/**
 * Run M studies of k comparisons. In each comparison, model A (true accuracy 0.80) and model B (0.80 + delta) are tested on two
 * independent test sets of n examples (exact binomial counts), and the pooled two-proportion z-test is applied with the cut 1.96.
 * The uniform random numbers depend only on the seed, so changing n, k or delta moves the same underlying draws.
 */
export function simulate(seed: number, n: number, k: number, delta: number): Sim {
  const u = uniforms(seed);
  const pa = BASE;
  const pb = BASE + delta;
  const diffs = new Float64Array(M);
  const sig = new Uint8Array(M * K_MAX);
  let total = 0;
  let any = 0;
  for (let s = 0; s < M; s++) {
    let hit = 0;
    for (let c = 0; c < k; c++) {
      const base = (s * K_MAX + c) * 2;
      const a = binomQuantile(n, pa, u[base]);
      const b = binomQuantile(n, pb, u[base + 1]);
      const d = (b - a) / n;
      if (c === 0) diffs[s] = d;
      const pbar = (a + b) / (2 * n);
      const se = seNull(n, pbar);
      const z = se > 0 ? d / se : 0;
      if (Math.abs(z) > ZCUT) {
        sig[s * K_MAX + c] = 1;
        hit++;
      }
    }
    total += hit;
    if (hit > 0) any++;
  }
  return { n, k, delta, diffs, sig, perComparison: total / (M * k), anyStudy: any / M, meanCount: total / M };
}

export type Hist = { width: number; centers: number[]; plain: number[]; flagged: number[]; half: number; outside: number };

/**
 * Histogram of the observed gaps of the first comparison in each study, split into the ones that look significant ("flagged")
 * and the rest ("plain"). Bin width is an odd multiple of 1/n, so no gap sits on a bin edge.
 */
export function gapHistogram(sim: Sim, half: number): Hist {
  const n = sim.n;
  const target = ((2 * half) / 36) * n;
  const m = Math.max(1, 2 * Math.floor(target / 2) + 1);
  const width = m / n;
  const nb = Math.ceil(half / width);
  const plain = new Array(2 * nb + 1).fill(0);
  const flagged = new Array(2 * nb + 1).fill(0);
  const centers = plain.map((_, i) => (i - nb) * width);
  let outside = 0;
  for (let s = 0; s < M; s++) {
    const i = Math.round(sim.diffs[s] / width) + nb;
    if (i < 0 || i >= plain.length) outside++;
    else if (sim.sig[s * K_MAX]) flagged[i]++;
    else plain[i]++;
  }
  return { width, centers, plain, flagged, half: nb * width + width / 2, outside };
}

/** Half-width of the picture: room for the true gap plus about 4.2 standard errors, and for the band. */
export function plotHalf(n: number, delta: number): number {
  const se1 = seDiff(n, BASE, BASE + delta);
  const se0 = seNull(n, BASE + delta / 2);
  return Math.max(delta + 4.2 * se1, 2.6 * se0);
}

// ---------- confidence-interval coverage ----------
export const CI_ROWS = 100;
export type Interval = { k: number; phat: number; lo: number; hi: number; covers: boolean };

export function waldInterval(k: number, n: number): [number, number] {
  const p = k / n;
  const h = ZCUT * Math.sqrt((p * (1 - p)) / n);
  return [p - h, p + h];
}

/** 100 intervals p-hat +- 1.96 sqrt(p-hat (1 - p-hat) / n) from 100 independent test sets of n examples with true accuracy p. */
export function drawIntervals(seed: number, p: number, n: number): Interval[] {
  const rng = mulberry32(Math.imul(seed + 101, 2246822519) >>> 0);
  const out: Interval[] = [];
  for (let i = 0; i < CI_ROWS; i++) {
    const k = binomQuantile(n, p, rng());
    const [lo, hi] = waldInterval(k, n);
    out.push({ k, phat: k / n, lo, hi, covers: lo <= p && p <= hi });
  }
  return out;
}

/** Exact long-run share of test sets whose interval covers p (sum of binomial probabilities over the covering counts). */
export function coverageExact(p: number, n: number): number {
  const pmf = binomPmf(n, p);
  let s = 0;
  for (let k = 0; k <= n; k++) {
    const [lo, hi] = waldInterval(k, n);
    if (lo <= p && p <= hi) s += pmf[k];
  }
  return s;
}
