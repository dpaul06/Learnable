// P12.7: logic of the threshold lab. Data: scripts/p12-7-fairness-data.py (seeded, made-up, two abstract groups).
// A person is "selected" when the score (a whole percent, 0 to 100) is at least the group's threshold.
import D from './fairnessData.json' with { type: 'json' };

export type G = 'A' | 'B';
export const GROUPS: G[] = ['A', 'B'];
export type Kind = 'dp' | 'eo' | 'odds' | 'pp' | 'cost';
export type CM = { tp: number; fp: number; fn: number; tn: number };
export type Rates = { n: number; sel: number; tpr: number; fpr: number; ppv: number | null };

export const SEED: number = D.seed;
export const PER_GROUP: number = D.n;
/** Two criteria "hold" in the lab when their gap is at most this many percentage points. */
export const TOL = 0.01;
/** Predictive parity is only searched where at least this many people of the moved group are selected. */
export const MIN_SELECTED = 30;
export const RATIOS = [1, 2, 4] as const;

const raw = D.groups as Record<G, { neg: number[]; pos: number[] }>;
const suffix = (a: number[]) => {
  const out = new Array<number>(a.length + 1).fill(0);
  for (let i = a.length - 1; i >= 0; i--) out[i] = out[i + 1] + a[i];
  return out;
};
const GE = { A: { neg: suffix(raw.A.neg), pos: suffix(raw.A.pos) }, B: { neg: suffix(raw.B.neg), pos: suffix(raw.B.pos) } };
export const POSITIVES: Record<G, number> = { A: GE.A.pos[0], B: GE.B.pos[0] };
export const NEGATIVES: Record<G, number> = { A: GE.A.neg[0], B: GE.B.neg[0] };
export const BASE_RATE: Record<G, number> = { A: POSITIVES.A / PER_GROUP, B: POSITIVES.B / PER_GROUP };

/** Confusion counts of group g when everybody with a score of at least t (whole percent) is selected. */
export function cm(g: G, t: number): CM {
  const tp = GE[g].pos[t], fp = GE[g].neg[t];
  return { tp, fp, fn: POSITIVES[g] - tp, tn: NEGATIVES[g] - fp };
}

export function rates(c: CM): Rates {
  const n = c.tp + c.fp + c.fn + c.tn;
  const sel = c.tp + c.fp;
  return { n, sel: sel / n, tpr: c.tp / (c.tp + c.fn), fpr: c.fp / (c.fp + c.tn), ppv: sel > 0 ? c.tp / sel : null };
}

export type Summary = {
  ta: number; tb: number; A: CM; B: CM; ra: Rates; rb: Rates;
  gaps: { dp: number; eo: number; fpr: number; odds: number; pp: number | null };
  errors: number; cost: number;
};

export function summary(ta: number, tb: number, r = 1): Summary {
  const A = cm('A', ta), B = cm('B', tb);
  const ra = rates(A), rb = rates(B);
  const gaps = {
    dp: Math.abs(ra.sel - rb.sel),
    eo: Math.abs(ra.tpr - rb.tpr),
    fpr: Math.abs(ra.fpr - rb.fpr),
    odds: Math.max(Math.abs(ra.tpr - rb.tpr), Math.abs(ra.fpr - rb.fpr)),
    pp: ra.ppv === null || rb.ppv === null ? null : Math.abs(ra.ppv - rb.ppv),
  };
  return { ta, tb, A, B, ra, rb, gaps, errors: A.fp + A.fn + B.fp + B.fn, cost: A.fp + B.fp + r * (A.fn + B.fn) };
}

const costAt = (g: G, t: number, r: number) => { const c = cm(g, t); return c.fp + r * c.fn; };
const round12 = (x: number) => Math.round(x * 1e12) / 1e12;
const lex = (a: number[], b: number[]) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };

/** Group A's threshold stays at ta; B's is moved to the value (0 to 100) that best meets the criterion. 'cost' moves both. */
export function snap(kind: Kind, ta: number, r = 1): [number, number] {
  const ts = Array.from({ length: 101 }, (_, t) => t);
  if (kind === 'cost') {
    const best = (g: G) => ts.map((t) => [costAt(g, t, r), Math.abs(t - 50), t]).sort(lex)[0][2];
    return [best('A'), best('B')];
  }
  const ra = rates(cm('A', ta));
  const cand: number[][] = [];
  for (const t of ts) {
    const c = cm('B', t), rb = rates(c);
    let gap: number;
    if (kind === 'dp') gap = Math.abs(rb.sel - ra.sel);
    else if (kind === 'eo') gap = Math.abs(rb.tpr - ra.tpr);
    else if (kind === 'odds') gap = Math.max(Math.abs(rb.tpr - ra.tpr), Math.abs(rb.fpr - ra.fpr));
    else { if (c.tp + c.fp < MIN_SELECTED || ra.ppv === null || rb.ppv === null) continue; gap = Math.abs(rb.ppv - ra.ppv); }
    cand.push([round12(gap), Math.abs(t - ta), t]);
  }
  return [ta, cand.length ? cand.sort(lex)[0][2] : ta];
}

export const holds = (gap: number | null) => gap !== null && gap <= TOL + 1e-9;

/** Twenty bins of five scores each for the histograms; the last bin also holds a score of 100. */
export const BINS = 20;
export function histogram(g: G): { neg: number[]; pos: number[] } {
  const f = (a: number[]) => Array.from({ length: BINS }, (_, i) => (i < BINS - 1 ? a.slice(i * 5, i * 5 + 5) : a.slice(95)).reduce((s, v) => s + v, 0));
  return { neg: f(raw[g].neg), pos: f(raw[g].pos) };
}

export const pct = (x: number | null, d = 1) => (x === null ? '–' : (100 * x).toFixed(d));
