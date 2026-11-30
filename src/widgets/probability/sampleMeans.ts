// P1.D8: populations and sample means for the sample-mean histogram widget (pure functions, no DOM).
import { mulberry32 } from './dice';

/** How many sample means the widget draws each time. */
export const M = 2000;
export const SIZES = [1, 2, 5, 10, 30, 100];

export type PopKey = 'uniform' | 'exponential' | 'coin' | 'rare' | 'bimodal' | 'cauchy';
export type Pop = {
  key: PopKey;
  name: string;
  /** one-line description for the status text */
  what: string;
  /** mean, standard deviation and skewness of one draw; null when they do not exist */
  mu: number | null;
  sigma: number | null;
  skew: number | null;
  /** only the values k/n can occur for a mean of n draws */
  lattice: boolean;
  /** horizontal range of the fixed axis */
  fixed: [number, number];
  draw: (u: () => number) => number;
  /** probability density of one draw (only used for the Cauchy comparison curve) */
  density?: (x: number) => number;
};

const normal = (u: () => number) => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());

export const POPS: Record<PopKey, Pop> = {
  uniform: {
    key: 'uniform', name: 'Uniform', what: 'a uniform number between 0 and 1',
    mu: 0.5, sigma: Math.sqrt(1 / 12), skew: 0, lattice: false, fixed: [0, 1],
    draw: (u) => u(),
  },
  exponential: {
    key: 'exponential', name: 'Exponential', what: 'an exponential waiting time with mean 1',
    mu: 1, sigma: 1, skew: 2, lattice: false, fixed: [0, 4],
    draw: (u) => -Math.log(1 - u()),
  },
  coin: {
    key: 'coin', name: 'Fair coin', what: 'a fair coin (1 for heads, 0 for tails)',
    mu: 0.5, sigma: 0.5, skew: 0, lattice: true, fixed: [0, 1],
    draw: (u) => (u() < 0.5 ? 1 : 0),
  },
  rare: {
    key: 'rare', name: 'Rare event', what: 'a coin with heads probability 0.1 (1 for heads, 0 for tails)',
    mu: 0.1, sigma: 0.3, skew: (1 - 0.2) / 0.3, lattice: true, fixed: [0, 1],
    draw: (u) => (u() < 0.1 ? 1 : 0),
  },
  bimodal: {
    key: 'bimodal', name: 'Two humps', what: 'a number from one of two bumps, around −2 and around 2',
    mu: 0, sigma: Math.sqrt(4.25), skew: 0, lattice: false, fixed: [-4, 4],
    draw: (u) => (u() < 0.5 ? -2 : 2) + 0.5 * normal(u),
  },
  cauchy: {
    key: 'cauchy', name: 'Cauchy', what: 'a standard Cauchy number (no mean, no standard deviation)',
    mu: null, sigma: null, skew: null, lattice: false, fixed: [-5, 5],
    draw: (u) => Math.tan(Math.PI * (u() - 0.5)),
    density: (x) => 1 / (Math.PI * (1 + x * x)),
  },
};

/** M means of n draws each, from one seed. */
export function sampleMeans(pop: Pop, n: number, seed: number): Float64Array {
  const u = mulberry32(seed);
  const out = new Float64Array(M);
  for (let i = 0; i < M; i++) {
    let s = 0;
    for (let j = 0; j < n; j++) s += pop.draw(u);
    out[i] = s / n;
  }
  return out;
}

export function moments(xs: ArrayLike<number>) {
  const m = xs.length;
  let mean = 0;
  for (let i = 0; i < m; i++) mean += xs[i];
  mean /= m;
  let v = 0;
  let c = 0;
  for (let i = 0; i < m; i++) {
    const d = xs[i] - mean;
    v += d * d;
    c += d * d * d;
  }
  const sd = Math.sqrt(v / m);
  return { mean, sd, skew: sd > 0 ? c / m / sd ** 3 : 0 };
}

/** Quantile by linear interpolation between order statistics. */
export function quantile(sorted: ArrayLike<number>, q: number): number {
  const pos = q * (sorted.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/** The Gaussian density N(mu, sd^2). */
export const normalPdf = (x: number, mu: number, sd: number) => Math.exp(-0.5 * ((x - mu) / sd) ** 2) / (sd * Math.sqrt(2 * Math.PI));

export type Bars = { centers: number[]; width: number; density: number[]; outside: number };

/**
 * Histogram of the means on the window [lo, hi] as a density (area of all bars = share of the means inside the window).
 * Lattice populations get one bar per possible value k/n; the others get `bins` equal bins.
 */
export function bars(means: ArrayLike<number>, n: number, lattice: boolean, lo: number, hi: number, bins = 40): Bars {
  const m = means.length;
  if (lattice) {
    const kLo = Math.max(0, Math.ceil(lo * n - 0.5));
    const kHi = Math.min(n, Math.floor(hi * n + 0.5));
    const counts = new Array(Math.max(0, kHi - kLo + 1)).fill(0);
    let inside = 0;
    for (let i = 0; i < m; i++) {
      const k = Math.round(means[i] * n);
      if (k >= kLo && k <= kHi) {
        counts[k - kLo]++;
        inside++;
      }
    }
    const width = 1 / n;
    return { centers: counts.map((_, i) => (kLo + i) / n), width, density: counts.map((c) => c / m / width), outside: m - inside };
  }
  const width = (hi - lo) / bins;
  const counts = new Array(bins).fill(0);
  let inside = 0;
  for (let i = 0; i < m; i++) {
    const b = Math.floor((means[i] - lo) / width);
    if (b >= 0 && b < bins) {
      counts[b]++;
      inside++;
    }
  }
  return { centers: counts.map((_, i) => lo + (i + 0.5) * width), width, density: counts.map((c) => c / m / width), outside: m - inside };
}
