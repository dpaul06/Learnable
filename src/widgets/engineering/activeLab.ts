// P12.2: recorded active-learning runs on a made-up 2-D pool, written by scripts/p12-2-active-learning.py.
// Nothing is trained in the browser: the widget replays the stored picks, boundaries and test counts.
import DATA from './activeLabData.json';

export type Kind = 'clean' | 'patch';
export type Strategy = 'random' | 'unc' | 'spread';
export type Marker = 'circle' | 'triangle' | 'square';

export const STRATEGIES: { id: Strategy; label: string; short: string; marker: Marker; dash: string; color: string }[] = [
  { id: 'random', label: 'Random', short: 'random', marker: 'circle', dash: '2 3', color: 'var(--c-neutral)' },
  { id: 'unc', label: 'Most uncertain', short: 'uncertain', marker: 'triangle', dash: '', color: 'var(--text)' },
  { id: 'spread', label: 'Uncertain and spread out', short: 'spread out', marker: 'square', dash: '6 3', color: 'color-mix(in srgb, var(--c-value) 50%, var(--c-second) 50%)' },
];

export const RUNS: number = DATA.meta.runs; // 20
export const N_TEST: number = DATA.meta.n_test; // 2000
export const INIT: number = DATA.meta.init; // 6
export const BUDGET: number = DATA.meta.budget; // 66
export const LINE_CORRECT: number = DATA.meta.line_correct; // test points the true boundary x = 0 gets right
export const SPREAD_D: number = DATA.meta.spread_d;

const ACC = DATA.acc as unknown as Record<string, number[][]>;
const RUN0 = DATA.run0 as unknown as Record<string, { init: number[]; picks: number[]; w: number[][] }>;
const POOL = DATA.pool as unknown as Record<Kind, { x: number[][]; y: number[]; patch: number[] }>;
const PATCH_PICKS = DATA.patch_picks as unknown as Record<string, number[]>;
const FIRST_SPREAD = DATA.first_spread as unknown as Record<string, number>;

export const key = (kind: Kind, batch: number, s: Strategy) => `${kind}|${batch}|${s}`;
export const has = (kind: Kind, batch: number, s: Strategy) => key(kind, batch, s) in ACC;
export const rounds = (batch: number) => (BUDGET - INIT) / batch; // 60 or 6
export const labelsAt = (batch: number, r: number) => INIT + batch * r;
export const pool = (kind: Kind) => POOL[kind];

/** Number of the 2,000 test points classified correctly, one entry per run, after round r. */
export const correct = (kind: Kind, batch: number, s: Strategy, r: number): number[] => ACC[key(kind, batch, s)].map((row) => row[r]);
export const meanAcc = (kind: Kind, batch: number, s: Strategy, r: number) => {
  const c = correct(kind, batch, s, r);
  return c.reduce((a, b) => a + b, 0) / (c.length * N_TEST);
};
export const curve = (kind: Kind, batch: number, s: Strategy) => Array.from({ length: rounds(batch) + 1 }, (_, r) => meanAcc(kind, batch, s, r));

/** Run 0 of a setting: the starting labels, the order of the picks, and the fitted (w1, w2, b) after each round. */
export const run0 = (kind: Kind, batch: number, s: Strategy) => RUN0[key(kind, batch, s)];
/** Indices (into the pool) of the labelled points after round r, and of the batch added in round r. */
export function labelled(kind: Kind, batch: number, s: Strategy, r: number): { all: number[]; last: number[] } {
  const d = run0(kind, batch, s);
  const picks = d.picks.slice(0, r * batch);
  return { all: [...d.init, ...picks], last: r === 0 ? [] : picks.slice((r - 1) * batch) };
}
/** How many of the first r rounds' picks of run 0 fall in the noisy patch. */
export const patchPicksRun0 = (kind: Kind, batch: number, s: Strategy, r: number) => {
  if (kind !== 'patch') return 0;
  const d = run0(kind, batch, s);
  return d.picks.slice(0, r * batch).filter((i) => POOL[kind].patch[i] === 1).length;
};
/** Mean over the runs of the number of all 60 picks that fall in the patch. */
export const patchPicksMean = (kind: Kind, batch: number, s: Strategy) => {
  const a = PATCH_PICKS[key(kind, batch, s)];
  return a.reduce((x, y) => x + y, 0) / a.length;
};
/** Mean distance between the points of the first batch, averaged over the runs. */
export const firstSpread = (kind: Kind, batch: number, s: Strategy) => FIRST_SPREAD[key(kind, batch, s)];
/** First number of labels at which the mean accuracy reaches the target, or null. */
export function labelsToReach(kind: Kind, batch: number, s: Strategy, target: number): number | null {
  const c = curve(kind, batch, s);
  const r = c.findIndex((v) => v >= target);
  return r < 0 ? null : labelsAt(batch, r);
}
/** Runs (of 20) in which strategy a has more test points right than strategy b after round r. */
export const wins = (kind: Kind, batch: number, a: Strategy, b: Strategy, r: number) => {
  const ca = correct(kind, batch, a, r), cb = correct(kind, batch, b, r);
  return ca.filter((v, i) => v > cb[i]).length;
};

export const X_RANGE: [number, number] = [-3.1, 3.1];
export const Y_RANGE: [number, number] = [-2, 3.2];

/** The two ends of the line w1 x + w2 y + b = c inside the plot box (null if the line misses it). */
export function lineEnds(w: number[], c: number): [number, number][] {
  const [w1, w2, b] = w;
  const [x0, x1] = X_RANGE, [y0, y1] = Y_RANGE;
  if (Math.abs(w1) >= Math.abs(w2)) return [y0, y1].map((y) => [(c - w2 * y - b) / w1, y] as [number, number]);
  return [x0, x1].map((x) => [x, (c - w1 * x - b) / w2] as [number, number]);
}
export const LOGIT_75 = Math.log(3); // p = 0.75
