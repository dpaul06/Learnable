// P11.8: the recorded pruning runs of the lesson's widgets, written by scripts/p11-8-pruning.py (see its header).
// Nothing is trained in the browser. Accuracies are stored as the number of the 270 test digits classified correctly,
// for 20 seeds (a seed = the starting weights) and 22 sparsity stops (stop k keeps 0.8^k of the weights).
import DATA from './pruneData.json';

export type MethodId = 'oneshot' | 'oneshot_ft' | 'iter_ft' | 'imp' | 'reinit' | 'random';
export type Marker = 'circle' | 'square' | 'triangle' | 'diamond' | 'cross' | 'plus';

export const METHODS: { id: MethodId; label: string; short: string; marker: Marker; dash: string; color: string }[] = [
  { id: 'oneshot', label: 'No retraining', short: 'no retrain', marker: 'circle', dash: '2 3', color: 'var(--c-neutral)' },
  { id: 'oneshot_ft', label: 'Retrain once', short: 'retrain once', marker: 'square', dash: '', color: 'var(--c-value)' },
  { id: 'iter_ft', label: 'Retrain in rounds', short: 'in rounds', marker: 'plus', dash: '6 3', color: 'color-mix(in srgb, var(--c-value) 55%, var(--text))' },
  { id: 'imp', label: 'Lottery ticket', short: 'ticket', marker: 'triangle', dash: '', color: 'color-mix(in srgb, var(--c-value) 45%, var(--c-second) 55%)' },
  { id: 'reinit', label: 'New random start', short: 'new start', marker: 'diamond', dash: '6 3', color: 'var(--c-second)' },
  { id: 'random', label: 'Random mask', short: 'random mask', marker: 'cross', dash: '2 3', color: 'var(--text)' },
];

export const K_MAX = DATA.alive.length - 1; // 21
export const N_WEIGHTS: number = DATA.n_weights; // 6,464 (weights only, no biases)
export const N_TEST: number = DATA.n_test; // 270
export const N_SEEDS: number = DATA.n_seeds; // 20
export const ALIVE: number[] = DATA.alive;
export const LAYER_SIZES: number[] = DATA.layer_sizes; // 4096, 2048, 320
export const SETTINGS = DATA.settings;

export const kept = (k: number) => ALIVE[k];
export const keptPct = (k: number) => (100 * ALIVE[k]) / N_WEIGHTS;
export const sparsityPct = (k: number) => 100 - keptPct(k);

const ACC = DATA.acc as unknown as Record<string, number[][]>;
export const correct = (m: MethodId, k: number): number[] => ACC[m].map((row) => row[k]);
const pct = (n: number) => (100 * n) / N_TEST;
/** Mean test accuracy over the seeds, in percent. */
export const meanPct = (m: MethodId, k: number) => {
  const c = correct(m, k);
  return (100 * c.reduce((a, b) => a + b, 0)) / (c.length * N_TEST);
};
export const minPct = (m: MethodId, k: number) => pct(Math.min(...correct(m, k)));
export const maxPct = (m: MethodId, k: number) => pct(Math.max(...correct(m, k)));
export const DENSE_TEST: number[] = DATA.dense.test;
export const DENSE_PCT = (100 * DENSE_TEST.reduce((a, b) => a + b, 0)) / (DENSE_TEST.length * N_TEST);

const S0 = DATA.seed0 as unknown as {
  thr: number[]; layer_oneshot: number[][]; layer_imp: number[][];
  px_oneshot: number[][]; px_imp: number[][]; px_random: number[][]; dense_w1: number[][];
};
export type MapKind = 'oneshot' | 'imp' | 'random';
/** Seed 0: how many of its 64 first-layer connections each of the 64 pixels (row-major 8x8) keeps. */
export const pixelMap = (kind: MapKind, k: number): number[] => S0[`px_${kind}`][k];
/** Seed 0, dense network: the global magnitude threshold at stop k (weights with |w| at or below it are cut). */
export const threshold = (k: number) => S0.thr[k];
/** Seed 0: weights kept in each of the three layers at stop k, by one-shot global magnitude pruning or by the ticket's mask. */
export const layerKept = (kind: 'oneshot' | 'imp', k: number): number[] => (kind === 'oneshot' ? S0.layer_oneshot[k] : S0.layer_imp[k]);
/** Seed 0 dense network: first-layer weights, 64 hidden units (rows) by 64 pixels (columns). */
export const W1: number[][] = S0.dense_w1;
/** Histogram of log10|w| of the dense seed-0 network (all 6,464 weights): bin edges and counts. */
export const HIST_EDGES: number[] = DATA.hist_log10_edges;
export const HIST: number[] = DATA.hist;

/** Chart x position (0 to 1): stops are even steps, which is a log scale of the weights kept. */
export const xOf = (k: number) => k / K_MAX;
