// P1.D11: pure functions for the coin with a Beta(a, b) prior (used by PriorPosteriorCoin.svelte and by tests).
// Data: k heads in N flips. Likelihood theta^k (1-theta)^(N-k). Prior density proportional to theta^(a-1) (1-theta)^(b-1).
// Posterior Beta(a + k, b + N - k). The widget uses a, b >= 1, so no density is infinite at an end.
import { fmt } from '../kit/math';

/** ln Gamma(x) for x > 0 (Lanczos approximation, about 15 digits). */
export function lgamma(x: number): number {
  const g = 7;
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x);
  x -= 1;
  let s = c[0];
  const t = x + g + 0.5;
  for (let i = 1; i < g + 2; i++) s += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(s);
}

export const lbeta = (a: number, b: number) => lgamma(a) + lgamma(b) - lgamma(a + b);

/** The Beta(a, b) density at theta in [0, 1] (a, b >= 1). */
export function betaPdf(theta: number, a: number, b: number): number {
  const part = (base: number, e: number) => (e === 0 ? 0 : base <= 0 ? -Infinity : e * Math.log(base));
  return Math.exp(part(theta, a - 1) + part(1 - theta, b - 1) - lbeta(a, b));
}

export const betaMean = (a: number, b: number) => a / (a + b);
export const betaSd = (a: number, b: number) => Math.sqrt((a * b) / ((a + b) ** 2 * (a + b + 1)));

/** The mode of Beta(a, b) for a, b >= 1: (a - 1) / (a + b - 2). It is null only for Beta(1, 1), which is flat. */
export function betaMode(a: number, b: number): number | null {
  return a + b === 2 ? null : (a - 1) / (a + b - 2);
}

/** The posterior after k heads in N flips. */
export const posterior = (a: number, b: number, k: number, N: number) => ({ A: a + k, B: b + N - k });

/** MAP estimate of the heads probability; null only when the prior is Beta(1, 1) and there is no data. */
export const mapEstimate = (a: number, b: number, k: number, N: number) => betaMode(a + k, b + N - k);
/** Posterior mean (a + k) / (a + b + N). */
export const posteriorMean = (a: number, b: number, k: number, N: number) => (a + k) / (a + b + N);

/** The likelihood scaled to have area 1 over [0, 1]: it is the Beta(k + 1, N - k + 1) density. */
export const scaledLikelihood = (theta: number, k: number, N: number) => betaPdf(theta, k + 1, N - k + 1);

export type Verdict = { kind: 'good' | 'warn' | 'bad' | ''; text: string };

/** The sentence under the widget: which of prior and data dominates, and the edge cases. */
export function verdict(a: number, b: number, k: number, N: number): Verdict {
  const mp = mapEstimate(a, b, k, N);
  const mean = posteriorMean(a, b, k, N);
  if (a === 1 && b === 1 && N === 0)
    return { kind: 'warn', text: 'Flat prior and no data: every bias is equally plausible, so the posterior is flat and has no single highest point. The MAP estimate is undefined here.' };
  if (N === 0) {
    return { kind: '', text: `No data yet, so the posterior is the prior. Its highest point (the MAP) is ${fmt(mp!, 4)} and its mean is ${fmt(mean, 4)}.` };
  }
  const mle = k / N;
  if (a === 1 && b === 1) {
    const edge = k === 0 || k === N ? ` At the edge, so this MAP still says ${k === N ? 'tails' : 'heads'} is impossible. The posterior mean ${fmt(mean, 4)} does not.` : ` The posterior mean (k + 1)/(N + 2) = ${fmt(mean, 4)} is a little different.`;
    return { kind: k === 0 || k === N ? 'bad' : '', text: `Flat prior: the posterior has the same shape as the likelihood, so the MAP equals the MLE k/N = ${fmt(mle, 4)}.${edge}` };
  }
  const m = a + b - 2;
  const share = m / (m + N);
  const pm = betaMode(a, b)!;
  const weights = `The prior counts as ${m} imagined flips (${a - 1} heads, ${b - 1} tails) against ${N} real ones, so it has ${fmt(100 * share, 0)}% of the weight: MAP = (${N} × ${fmt(mle, 4)} + ${m} × ${fmt(pm, 4)}) / ${N + m} = ${fmt(mp!, 4)}.`;
  if (mp === 0 || mp === 1)
    return { kind: 'bad', text: `${weights} The MAP is at the edge (${mp}): this prior adds no imagined ${mp === 0 ? 'heads' : 'tails'}, so after ${mp === 0 ? 'no heads' : 'only heads'} it still calls the other side impossible. Use a and b of at least 2 to avoid that.` };
  const who = share > 0.6 ? 'The prior dominates.' : share < 0.15 ? 'The data dominate.' : 'A compromise: both count.';
  return { kind: share > 0.6 ? 'warn' : 'good', text: `${who} ${weights}` };
}
