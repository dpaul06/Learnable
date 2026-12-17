// P12.6: logic for the SHAP waterfall widget. A made-up loan toy: five features, a hand-written model (no training),
// a background of 200 made-up applicants. Exact Shapley values are computed here by enumerating every subset of
// features. Data and LIME-style fits come from shapLabData.json, written by scripts/p12-6-shap-lab.py.
import data from './shapLabData.json' with { type: 'json' };

export const FEATURES: string[] = data.features;
export const MU: number[] = data.mu;
export const SD: number[] = data.sd;
export const BG: number[][] = data.bg;
export const EXAMPLES: { name: string; x: number[] }[] = data.examples;
export const TYPICAL: number[] = data.typical;
export const WIDTHS: number[] = data.widths;
export const DRAWS: number = data.draws;
export const N_LIME: number = data.n_lime_samples;

export type BgKind = 'all' | 'low' | 'typical';
export const BG_KINDS: BgKind[] = ['all', 'low', 'typical'];

export const fmt = (x: number, d = 3) => x.toFixed(d).replace(/^-/, '\u2212');
export const signed = (x: number, d = 3) => (x >= 0 ? '+' : '\u2212') + Math.abs(x).toFixed(d);

/** The toy model: the chance (0 to 1) that a loan is repaid. x = income, debt, history, savings, late[, monthly income]. */
export function model(x: number[], copy: boolean): number {
  let ic = (x[0] - 52) / 15;
  if (copy) ic = 0.5 * ic + (0.5 * (x[5] - 52 / 12)) / (15 / 12);
  const dz = (x[1] - 30) / 10;
  const z = 1 + 0.9 * ic - 0.8 * dz + (0.5 * (x[2] - 8)) / 4 + (0.3 * (x[3] - 18)) / 9 - 0.7 * x[4] - 0.4 * dz * x[4];
  return 1 / (1 + Math.exp(-z));
}

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function background(kind: BgKind): number[][] {
  if (kind === 'all') return BG;
  if (kind === 'typical') return [TYPICAL];
  const med = median(BG.map((r) => r[0]));
  return BG.filter((r) => r[0] < med);
}

export const withCopy = (x: number[]) => [...x, x[0] / 12];

export type Shap = { base: number; fx: number; phi: number[]; evals: number; subsets: number; rows: number };

/** Exact Shapley values: v(S) = mean over background rows of f(features in S from x, the rest from the background row);
 *  phi_j = sum over S without j of |S|!(m-|S|-1)!/m! (v(S + j) - v(S)). */
export function shapley(x: number[], kind: BgKind, copy: boolean): Shap {
  const B = background(kind).map((r) => (copy ? withCopy(r) : r));
  const xm = copy ? withCopy(x) : x;
  const m = xm.length;
  const subsets = 1 << m;
  const v = new Float64Array(subsets);
  for (let mask = 0; mask < subsets; mask++) {
    let tot = 0;
    for (const row of B) {
      const z = row.slice();
      for (let j = 0; j < m; j++) if (mask & (1 << j)) z[j] = xm[j];
      tot += model(z, copy);
    }
    v[mask] = tot / B.length;
  }
  const fact = [1];
  for (let i = 1; i <= m; i++) fact.push(fact[i - 1] * i);
  const phi: number[] = [];
  for (let j = 0; j < m; j++) {
    let s = 0;
    for (let mask = 0; mask < subsets; mask++) {
      if (mask & (1 << j)) continue;
      let size = 0;
      for (let b = 0; b < m; b++) if (mask & (1 << b)) size++;
      s += ((fact[size] * fact[m - size - 1]) / fact[m]) * (v[mask | (1 << j)] - v[mask]);
    }
    phi.push(s);
  }
  return { base: v[0], fx: v[subsets - 1], phi, evals: subsets * B.length, subsets, rows: B.length };
}

export type LimeFit = { coef: number[]; r2: number; ess: number };
export function limeFit(copy: boolean, ex: number, wi: number, draw: number): LimeFit {
  return (data.lime as Record<string, LimeFit>)[`${copy ? 1 : 0}|${ex}|${wi}|${draw}`];
}

export const LABELS = ['income', 'debt', 'history', 'savings', 'late payments', 'income per month'];
export function valueText(j: number, x: number[]): string {
  const v = x[j];
  switch (j) {
    case 0: return `${v}k`;
    case 1: return `${v}%`;
    case 2: return `${v} y`;
    case 3: return `${v}k`;
    case 4: return `${v}`;
    default: return `${(v).toFixed(1)}k`;
  }
}
