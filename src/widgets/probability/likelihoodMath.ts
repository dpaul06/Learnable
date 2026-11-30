// P1.D10: pure helpers for the likelihood widgets (no random numbers).
import { fmt } from '../kit/math';

const LN_2PI = Math.log(2 * Math.PI);

export type GaussPreset = {
  key: string;
  name: string;
  desc: string;
  data: number[];
  xr: [number, number]; // range of the data axis (and of the mu slider)
  sigMax: number; // top of the sigma slider
  mu0: number; // starting values
  sigma0: number;
};

export const SIGMA_MIN = 0.05;

export const GAUSS_PRESETS: GaussPreset[] = [
  { key: 'six', name: 'Six points', desc: 'Six values: 2, 3, 3.5, 4.5, 5, 6.', data: [2, 3, 3.5, 4.5, 5, 6], xr: [0, 8], sigMax: 5, mu0: 2.5, sigma0: 1 },
  { key: 'outlier', name: 'With an outlier', desc: 'The same data with the 6 replaced by 12: 2, 3, 3.5, 4.5, 5, 12.', data: [2, 3, 3.5, 4.5, 5, 12], xr: [0, 14], sigMax: 6, mu0: 4, sigma0: 1.5 },
  { key: 'clusters', name: 'Two clusters', desc: 'Two groups: 1, 1.5, 2 and 6, 6.5, 7. A single Gaussian is a poor model here.', data: [1, 1.5, 2, 6, 6.5, 7], xr: [0, 8], sigMax: 5, mu0: 2, sigma0: 1 },
  { key: 'equal', name: 'All equal', desc: 'Six identical values: 4, 4, 4, 4, 4, 4. An edge case with no best σ.', data: [4, 4, 4, 4, 4, 4], xr: [0, 8], sigMax: 3, mu0: 3, sigma0: 1 },
];

/** Gaussian density. */
export const dens = (x: number, mu: number, s: number) => Math.exp(-((x - mu) ** 2) / (2 * s * s)) / (s * Math.sqrt(2 * Math.PI));
/** Log of the Gaussian density (stable for tiny densities). */
export const lnDens = (x: number, mu: number, s: number) => -((x - mu) ** 2) / (2 * s * s) - Math.log(s) - LN_2PI / 2;

export const sumSq = (data: number[], mu: number) => data.reduce((a, x) => a + (x - mu) ** 2, 0);
export const mean = (data: number[]) => data.reduce((a, x) => a + x, 0) / data.length;
/** Log-likelihood of the whole data set (sum of log densities). */
export const logLik = (data: number[], mu: number, s: number) => -data.length * (Math.log(s) + LN_2PI / 2) - sumSq(data, mu) / (2 * s * s);
/** The maximum-likelihood sigma for a given mu: sqrt(sum of squares / N). With mu = mean it is the 1/N standard deviation. */
export const bestSigma = (data: number[], mu: number) => Math.sqrt(sumSq(data, mu) / data.length);

/** A positive number in scientific notation with a real minus sign, e.g. 3.7e−5. Works for any log10 value, so nothing underflows. */
export function sciFromLn(lnv: number, digits = 2): string {
  if (lnv === -Infinity) return '0';
  const l10 = lnv / Math.LN10;
  let e = Math.floor(l10);
  let m = 10 ** (l10 - e);
  if (+m.toFixed(digits) >= 10) {
    m /= 10;
    e += 1;
  }
  if (e >= -2 && e <= 4) return fmt(Math.exp(lnv), 4);
  return `${m.toFixed(digits)}e${e < 0 ? '−' : '+'}${Math.abs(e)}`;
}

/** x ln y with the convention 0 ln anything = 0. */
const xlny = (x: number, y: number) => (x === 0 ? 0 : x * Math.log(y));
/** ln of the coin likelihood theta^k (1 - theta)^(N - k). */
export const coinLn = (k: number, N: number, th: number) => xlny(k, th) + xlny(N - k, 1 - th);
export const lnFact = (n: number) => {
  let s = 0;
  for (let i = 2; i <= n; i++) s += Math.log(i);
  return s;
};
/** ln of the area under theta^k (1 - theta)^(N - k) over [0, 1]: k! (N - k)! / (N + 1)!, which is 1 / ((N + 1) C(N, k)). */
export const coinAreaLn = (k: number, N: number) => lnFact(k) + lnFact(N - k) - lnFact(N + 1);
