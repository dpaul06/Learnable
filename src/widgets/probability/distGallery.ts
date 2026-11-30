// P1.D3: the maths behind the distribution gallery (pure functions, no DOM), so tests and the widget share one source.

const logFactCache: number[] = [0, 0];
/** ln(n!) for whole n >= 0, by summing logarithms (exact enough for n up to a few hundred). */
export function logFact(n: number): number {
  for (let i = logFactCache.length; i <= n; i++) logFactCache[i] = logFactCache[i - 1] + Math.log(i);
  return logFactCache[n];
}

/** The error function. Series for small |x|, a continued fraction for the tail, accurate to about 1e-12 on [-6, 6]. */
export function erf(x: number): number {
  const s = x < 0 ? -1 : 1;
  const a = Math.abs(x);
  if (a >= 6) return s;
  if (a <= 3) {
    let term = a;
    let sum = a;
    for (let n = 1; n < 120; n++) {
      term *= (-a * a) / n;
      const add = term / (2 * n + 1);
      sum += add;
      if (Math.abs(add) < 1e-17) break;
    }
    return (s * 2 * sum) / Math.sqrt(Math.PI);
  }
  // erfc(a) = exp(-a^2)/sqrt(pi) * 1/(a + (1/2)/(a + 1/(a + (3/2)/(a + ...))))
  let f = a;
  for (let k = 80; k >= 1; k--) f = a + k / 2 / f;
  return s * (1 - Math.exp(-a * a) / Math.sqrt(Math.PI) / f);
}

/** CDF of the standard Gaussian. */
export const Phi = (z: number) => 0.5 * (1 + erf(z / Math.SQRT2));

export function binomPmf(n: number, p: number, k: number): number {
  if (k < 0 || k > n || !Number.isInteger(k)) return 0;
  if (p <= 0) return k === 0 ? 1 : 0;
  if (p >= 1) return k === n ? 1 : 0;
  return Math.exp(logFact(n) - logFact(k) - logFact(n - k) + k * Math.log(p) + (n - k) * Math.log(1 - p));
}

export function poissonPmf(lambda: number, k: number): number {
  if (k < 0 || !Number.isInteger(k)) return 0;
  if (lambda <= 0) return k === 0 ? 1 : 0;
  return Math.exp(k * Math.log(lambda) - lambda - logFact(k));
}

export const gaussPdf = (x: number, mu: number, sigma: number) =>
  Math.exp(-((x - mu) ** 2) / (2 * sigma * sigma)) / (sigma * Math.sqrt(2 * Math.PI));
export const gaussCdf = (x: number, mu: number, sigma: number) => Phi((x - mu) / sigma);

/** Probabilities from logits (softmax), stable. */
export function softmax(z: number[]): number[] {
  const m = Math.max(...z);
  const e = z.map((v) => Math.exp(v - m));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / s);
}

export type DistKey = 'bernoulli' | 'binomial' | 'categorical' | 'uniform-d' | 'uniform-c' | 'gaussian' | 'poisson';

export type Discrete = {
  kind: 'discrete';
  ks: number[]; // values shown, in order
  ps: number[]; // probability of each
  mean: number;
  variance: number;
  hidden: number; // probability beyond the right end of the plot
  xlo: number;
  xhi: number;
};
export type Categorical = { kind: 'categorical'; ps: number[]; sum: number };
export type Continuous = {
  kind: 'continuous';
  pdf: (x: number) => number;
  cdf: (x: number) => number;
  mean: number;
  variance: number;
  peak: number;
  xlo: number;
  xhi: number;
};
export type Dist = Discrete | Categorical | Continuous;

/** Cut a discrete distribution on 0, 1, 2, ... at the smallest k whose right tail is below `eps` (but at least k = minHi). */
export function trimRight(pmf: (k: number) => number, maxK: number, eps = 5e-4, minHi = 3) {
  const ps: number[] = [];
  let acc = 0;
  let k = 0;
  for (; k <= maxK; k++) {
    ps.push(pmf(k));
    acc += ps[k];
    if (k >= minHi && 1 - acc < eps) break;
  }
  const hi = Math.min(k, maxK);
  return { ks: Array.from({ length: hi + 1 }, (_, i) => i), ps: ps.slice(0, hi + 1), hidden: Math.max(0, 1 - acc) };
}

export const meanVar = (ks: number[], ps: number[]) => {
  const mean = ks.reduce((s, k, i) => s + k * ps[i], 0);
  const variance = ks.reduce((s, k, i) => s + (k - mean) ** 2 * ps[i], 0);
  return { mean, variance };
};

export function bernoulli(p: number): Discrete {
  const ks = [0, 1];
  const ps = [1 - p, p];
  return { kind: 'discrete', ks, ps, mean: p, variance: p * (1 - p), hidden: 0, xlo: -0.5, xhi: 1.5 };
}

export function binomial(n: number, p: number): Discrete {
  const t = trimRight((k) => binomPmf(n, p, k), n, 5e-4, Math.min(n, 3));
  return { kind: 'discrete', ks: t.ks, ps: t.ps, mean: n * p, variance: n * p * (1 - p), hidden: t.hidden, xlo: -0.5, xhi: t.ks[t.ks.length - 1] + 0.5 };
}

export function poisson(lambda: number): Discrete {
  const t = trimRight((k) => poissonPmf(lambda, k), 400, 5e-4, 4);
  return { kind: 'discrete', ks: t.ks, ps: t.ps, mean: lambda, variance: lambda, hidden: t.hidden, xlo: -0.5, xhi: t.ks[t.ks.length - 1] + 0.5 };
}

/** Whole numbers a, a+1, ..., b, each with probability 1/(b - a + 1). */
export function discreteUniform(a: number, b: number): Discrete {
  const m = b - a + 1;
  const ks = Array.from({ length: m }, (_, i) => a + i);
  return { kind: 'discrete', ks, ps: ks.map(() => 1 / m), mean: (a + b) / 2, variance: (m * m - 1) / 12, hidden: 0, xlo: -0.5, xhi: 10.5 };
}

export function categorical(logits: number[]): Categorical {
  const ps = softmax(logits);
  return { kind: 'categorical', ps, sum: ps.reduce((s, v) => s + v, 0) };
}

export function continuousUniform(a: number, b: number): Continuous {
  const w = b - a;
  return {
    kind: 'continuous',
    pdf: (x) => (x >= a && x <= b ? 1 / w : 0),
    cdf: (x) => Math.min(1, Math.max(0, (x - a) / w)),
    mean: (a + b) / 2,
    variance: (w * w) / 12,
    peak: 1 / w,
    xlo: -4,
    xhi: 4,
  };
}

export function gaussian(mu: number, sigma: number): Continuous {
  return {
    kind: 'continuous',
    pdf: (x) => gaussPdf(x, mu, sigma),
    cdf: (x) => gaussCdf(x, mu, sigma),
    mean: mu,
    variance: sigma * sigma,
    peak: gaussPdf(mu, mu, sigma),
    xlo: mu - 4 * sigma,
    xhi: mu + 4 * sigma,
  };
}

/** P(X <= k) for a discrete distribution on the listed values. */
export const discreteCdf = (d: Discrete, k: number) => d.ks.reduce((s, v, i) => s + (v <= k ? d.ps[i] : 0), 0);
